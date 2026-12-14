import { expect, test, vi } from "vitest";
import "../../../src/App.css";
import { paginateA4RenderedPage } from "../../../src/adapters/browser/browserA4Pagination";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { sampleMovieUrl } from "../../../src/adapters/browser/browserSampleMedia";
import {
  DEFAULT_PAGE_CHROME_CONFIG, DEFAULT_PAGE_NUMBER_CONFIG, DEFAULT_PAGE_STYLE,
  DEFAULT_PREVIEW_TEXT_STYLE, type RenderedPreviewPage,
} from "../../../src/domain/preview";
import { mountPreview } from "../support/mountPreview";

function page(html: string): RenderedPreviewPage {
  return {
    html, pageStyle: DEFAULT_PAGE_STYLE, textStyle: DEFAULT_PREVIEW_TEXT_STYLE,
    pageNumberConfig: DEFAULT_PAGE_NUMBER_CONFIG, pageChromeConfig: DEFAULT_PAGE_CHROME_CONFIG,
  };
}

const defaults = { defaultPageStyle: DEFAULT_PAGE_STYLE, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE };
const movie = (line: number, src = sampleMovieUrl) =>
  `<p><video controls muted loop data-source-line-start="${line}" data-kmark-video-source="${src}" src="${src}"></video></p>`;

test.each([50_000, 100_000])("paper yields to the UI and retains all %i sample characters", async length => {
  const result = await renderMarkdownPreview(`<!-- k dummy_text:${length}(lang:ja) -->`, null, "a4");
  if (result.mode !== "a4") throw new Error("Expected paper");
  const source = document.createElement("template");
  source.innerHTML = result.pages.map(part => part.html).join("");
  const expected = source.content.textContent;
  expect(Array.from(expected ?? "")).toHaveLength(length);
  const preview = mountPreview();
  let yielded = false;
  const observer = new MutationObserver(records => {
    for (const node of records.flatMap(record => Array.from(record.addedNodes))) {
      if (node instanceof HTMLElement && node.isConnected && node.style.visibility === "hidden"
        && node.querySelector(".preview-section__page-frame")) yielded = true;
    }
  });
  observer.observe(document.body, { childList: true });
  try {
    preview.render(result);
    await vi.waitFor(() => expect(
      preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]'),
    ).not.toBeNull(), { timeout: 15_000 });
    expect(yielded).toBe(true);
    const parts = Array.from(preview.host.querySelectorAll("main"), node => node.textContent);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.join("")).toBe(expected);
  } finally {
    observer.disconnect();
    preview.dispose();
  }
});

test("an edit superseding a long pagination job retires its measurement tree", async () => {
  const preview = mountPreview();
  const render = (text: string) => preview.render({ mode: "a4", pages: [page(`<p>${text}</p>`)], ...defaults });
  const measure = () => document.querySelector('body > [aria-hidden=true] > .preview-section__page-frame');
  try {
    render("古".repeat(100_000));
    await vi.waitFor(() => expect(measure()).not.toBeNull(), { interval: 5, timeout: 5000 });
    render("latest");
    expect(measure()).toBeNull();
    await vi.waitFor(() => expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull());
    expect(Array.from(preview.host.querySelectorAll("main"), node => node.textContent)).toEqual(["latest"]);
  } finally {
    preview.dispose();
  }
});

test("paper measures paragraphs and lists by page while keeping links and grapheme clusters", () => {
  const cluster = "か\u3099🧑‍💻";
  const text = cluster.repeat(1300);
  const measures = vi.spyOn(Element.prototype, "getBoundingClientRect");
  try {
    const parts = paginateA4RenderedPage(page(
      `<h2>heading</h2><p><strong id="once"><a href="#title">${text}</a></strong></p>`
      + `<ol start="7"><li><p>${text}</p></li><li>final</li></ol>`,
    ));
    const calls = measures.mock.calls.length;
    const html = document.createElement("template");
    html.innerHTML = parts.map(part => part.html).join("");
    expect(parts.length).toBeGreaterThan(2);
    expect(calls).toBeLessThan(100 * parts.length);
    const links = Array.from(html.content.querySelectorAll('strong > a[href="#title"]'), a => a.textContent);
    expect(links.join("")).toBe(text);
    expect(links.every(link => /^(?:か\u3099|🧑‍💻)+$/u.test(link!))).toBe(true);
    expect(html.content.querySelectorAll("#once")).toHaveLength(1);
    expect(Array.from(html.content.querySelectorAll("li p"), p => p.textContent).join("")).toBe(text);
    expect(html.content.querySelector("ol:last-child")?.getAttribute("start")).toMatch(/^[78]$/u);
  } finally {
    measures.mockRestore();
  }
});

test("continued ordered lists preserve explicit starts, direction and value overrides", () => {
  const items = Array.from({ length: 100 }, (_, i) =>
    `<li${i === 33 ? ' value="200"' : ""} style="height:80px">item-${i}</li>`).join("");
  for (const reversed of [false, true]) {
    const parts = paginateA4RenderedPage(page(`<ol ${reversed ? "reversed" : 'start="7"'}>${items}</ol>`));
    expect(parts.length).toBeGreaterThan(2);
    let next = reversed ? 100 : 7;
    let index = 0;
    for (const part of parts) {
      const template = document.createElement("template");
      template.innerHTML = part.html;
      const list = template.content.querySelector("ol")!;
      expect(list.start).toBe(next);
      for (const item of list.querySelectorAll("li")) {
        expect(item.textContent).toBe(`item-${index++}`);
        if (item.hasAttribute("value")) next = item.value;
        next += reversed ? -1 : 1;
      }
    }
    expect(index).toBe(100);
  }
});

test("editing, pagination and page moves preserve independent players without restarting loads", async () => {
  const preview = mountPreview();
  const loads: HTMLVideoElement[] = [];
  const recordLoad = (event: Event) => {
    if (event.target instanceof HTMLVideoElement) loads.push(event.target);
  };
  document.addEventListener("loadstart", recordLoad, true);
  const players = () => Array.from(preview.host.querySelectorAll("video"));
  const ready = () => vi.waitFor(() => expect(
    preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]'),
  ).not.toBeNull(), { timeout: 5000 });
  try {
    preview.render({ mode: "standard", html: movie(0) + movie(2), ...defaults });
    const [first, second] = players();
    await vi.waitFor(() => expect([first, second].every(video => video.readyState >= 2)).toBe(true));
    first.volume = 0.35;
    first.playbackRate = 0.75;
    first.currentTime = 0.4;
    second.volume = 0.55;
    second.muted = true;
    await second.play();
    loads.length = 0;
    preview.render({ mode: "standard", html: "<p>edited</p>" + movie(2) + movie(4), ...defaults });
    expect(players()[0]).toBe(first);
    expect(players()[1]).toBe(second);
    expect(first.dataset.sourceLineStart).toBe("2");
    preview.render({ mode: "a4", pages: [page(movie(2) + "<p>" + "行".repeat(3000) + "</p>" + movie(5))], ...defaults });
    await ready();
    expect(players()[0]).toBe(first);
    expect(players()[1]).toBe(second);
    expect(first.closest("main")).not.toBe(second.closest("main"));
    first.dispatchEvent(new Event("loadedmetadata"));
    expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="false"]')).not.toBeNull();
    await ready();
    preview.render({ mode: "a4", pages: [page("<p>new</p>"), page(movie(4) + movie(7))], ...defaults });
    await ready();
    expect(players()[0]).toBe(first);
    expect(players()[1]).toBe(second);
    expect(first.paused).toBe(true);
    expect(first.currentTime).toBeCloseTo(0.4, 1);
    expect(first.volume).toBe(0.35);
    expect(first.playbackRate).toBe(0.75);
    expect(second.volume).toBe(0.55);
    expect(second.paused).toBe(false);
    expect(loads).toHaveLength(0);
    preview.render({ mode: "standard", html: movie(0, sampleMovieUrl + "#changed") + movie(1), ...defaults });
    expect(players()[0]).not.toBe(first);
    expect(first.hasAttribute("src")).toBe(false);
    expect(players()[1]).toBe(second);
    expect(second.paused).toBe(false);
    preview.render({ mode: "standard", html: "<p>removed</p>", ...defaults });
    expect(second.paused).toBe(true);
    expect(second.hasAttribute("src")).toBe(false);
  } finally {
    document.removeEventListener("loadstart", recordLoad, true);
    preview.dispose();
  }
});
