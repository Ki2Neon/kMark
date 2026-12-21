import type { PresenterPage } from "../../domain/presenter";
import { loadKmarkWebModuleSync, parseJsonPayload } from "../../wasm/kmarkWeb";

const selector = "[data-source-line-start][data-source-line-end]";

/** Read source markers in an inert fragment without starting media playback.
 * Skip enclosing lists/tables which can span multiple unrelated pages. */
function sourceRanges(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const blocks: [number, number][] = [];
  for (const element of template.content.querySelectorAll<HTMLElement>(selector)) {
    if (element.querySelector(selector)) continue;
    const start = Number(element.dataset.sourceLineStart);
    const end = Number(element.dataset.sourceLineEnd);
    if (Number.isSafeInteger(start) && start >= 0 && Number.isSafeInteger(end) && end >= start) {
      blocks.push([start + 1, end + 1]);
    }
  }
  return blocks;
}

/** Cache only the current deck's block markers in its editor. A note-only
 * edit may leave every sheet identical, but always needs fresh note text. */
export function createPresenterComments() {
  let previous: { html: string; ranges: [number, number][] }[] = [];
  return (source: string, pages: readonly PresenterPage[]): string[][] => {
    if (!source.includes("<!--")) {
      previous = [];
      return pages.map(() => []);
    }
    previous = pages.map(({html}, i) =>
      previous[i]?.html === html ? previous[i] : {html, ranges: sourceRanges(html)});
    const ranges = previous.map(page => page.ranges);
    const json = loadKmarkWebModuleSync().presenter_comments_json(source, JSON.stringify(ranges));
    return parseJsonPayload<string[][]>(json);
  };
}
