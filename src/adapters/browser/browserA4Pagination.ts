/// <reference lib="es2022.intl" />
import type { RenderedPreviewPage } from "../../domain/preview";
import { prepareA4TocRows } from "./browserA4Toc";
import { syncA4PageLayout } from "./browserPageLayout";
import { BOUNDED_GRID, PAGE_COLUMN } from "./browserPageRatio";
import { fitPreviewTables } from "./browserTableLayout";
import { prepareVideoMeasurements } from "./browserPreviewVideo";

const OVERFLOW_TOLERANCE_PX = 1;
const INLINE_TAGS = new Set(["a", "abbr", "b", "cite", "del", "em", "i", "ins", "mark", "small", "span", "strong", "sub", "sup", "u"]);
const ATOMIC_INLINE_CLASSES = new Set(["kmark-model-viewer", "kmark-model-error"]);
const CJK_TEXT = /[\u3040-\u30ff\u3400-\u9fff]/u;
const HEADING = /^h[1-6]$/u;

type PageMeasure = {
  readonly root: HTMLElement;
  readonly frame: HTMLElement;
  readonly body: HTMLElement;
  /** Open source blocks, recreated on each continuation sheet. */
  readonly blocks: HTMLElement[];
  readonly height: number;
  readonly html: string[];
  readonly needsPageLayout: boolean;
};

function createMeasure(page: RenderedPreviewPage): PageMeasure {
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;z-index:-1;overflow:visible";
  const frame = document.createElement("div");
  frame.className = "preview-section__page-frame";
  frame.style.setProperty("--kmark-page-width", page.pageStyle.width);
  frame.style.setProperty("--kmark-page-height", page.pageStyle.height);
  frame.style.setProperty("--kmark-page-margin-top", page.pageStyle.marginTop);
  frame.style.setProperty("--kmark-page-margin-right", page.pageStyle.marginRight);
  frame.style.setProperty("--kmark-page-margin-bottom", page.pageStyle.marginBottom);
  frame.style.setProperty("--kmark-page-margin-left", page.pageStyle.marginLeft);
  frame.style.setProperty("--kmark-font-size", page.textStyle.fontSize);
  if (page.textStyle.fontFamily.trim()) {
    frame.style.setProperty("--kmark-font-family", page.textStyle.fontFamily);
  }
  if (page.textStyle.headingFontFamily.trim()) {
    frame.style.setProperty("--kmark-heading-font-family", page.textStyle.headingFontFamily);
  }
  const body = document.createElement("main");
  body.className = "preview-section__page kmark-page-body markdown-body markdown-body--a4";
  frame.append(body);
  root.append(frame);
  document.body.append(root);
  const style = getComputedStyle(frame);
  const height = frame.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const needsPageLayout = /data-kmark-page-fit|data-kmark-generated-svg-page-fit|data-page-valign|data-kmark-ratio="column"|data-kmark-ratio-height/u.test(page.html);
  return { root, frame, body, blocks: [], height, html: [], needsPageLayout };
}

function contentHeight(body: HTMLElement): number {
  const bodyTop = body.getBoundingClientRect().top;
  const last = body.lastChild;
  let bottom = bodyTop;
  if (last instanceof Element) {
    const style = getComputedStyle(last);
    bottom = last.getBoundingClientRect().bottom + (parseFloat(style.marginBottom) || 0);
  } else if (last?.textContent?.trim()) {
    const range = document.createRange();
    range.selectNode(last);
    bottom = range.getBoundingClientRect().bottom;
  }
  return Math.max(body.scrollHeight, bottom - bodyTop);
}

function overflowing(measure: PageMeasure): boolean {
  // Page-local sizing and alignment change geometry, so measure the settled layout.
  if (measure.needsPageLayout && syncA4PageLayout(measure.root)) {
    // A zero-size SVG or column does not increase the measured height. Retry it on a new page.
    return true;
  }
  return contentHeight(measure.body) > measure.height + OVERFLOW_TOLERANCE_PX;
}

function hasContent(element: Element): boolean {
  if (element.matches("pre,code") && Boolean(element.textContent?.length)) return true;
  return Array.from(element.childNodes).some((node) => (
    node.nodeType === Node.TEXT_NODE
      ? Boolean(node.textContent?.trim())
      : node instanceof Element && (node.matches("img,video,svg,br,hr,input,th,td") || hasContent(node))
  ));
}

/** Attach a shell lazily. Moving the first child to a fresh sheet must
 * leave neither an empty border nor an extra page in the output. */
function appendToPage(measure: PageMeasure, ...nodes: Node[]): void {
  let parent = measure.body;
  for (const block of measure.blocks) {
    if (block.parentNode !== parent) parent.append(block);
    parent = block;
  }
  parent.append(...nodes);
}

function commit(measure: PageMeasure): void {
  for (let i = measure.blocks.length - 1; i >= 0; i -= 1) {
    const block = measure.blocks[i];
    if (!block.parentNode) continue;
    if (!hasContent(block)) {
      block.remove();
      continue;
    }
    const next = block.cloneNode(false) as HTMLElement;
    next.removeAttribute("id");
    measure.blocks[i] = next;
  }
  if (!hasContent(measure.body)) {
    measure.body.replaceChildren();
    return;
  }
  // The live preview rebuilds these placement spacers for its own geometry.
  measure.body.querySelectorAll("[data-kmark-page-layout-spacer]").forEach((spacer) => spacer.remove());
  measure.html.push(measure.body.innerHTML);
  measure.body.replaceChildren();
}

function appendWhole(measure: PageMeasure, node: Node): boolean {
  const clone = node.cloneNode(true);
  appendToPage(measure, clone);
  if (!overflowing(measure)) {
    return true;
  }
  clone.parentNode?.removeChild(clone);
  measure.body.querySelectorAll("[data-kmark-page-layout-spacer]").forEach((spacer) => spacer.remove());
  return false;
}

// Keep potential breakpoints as offsets into the original tree. Only materialize
// the candidate fragment for a page, never a DOM node per character.
type InlinePoint = { readonly container: Node; readonly offset: number };
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function* inlineBreaks(element: Element): Generator<InlinePoint> {
  for (let index = 0; index < element.childNodes.length; index += 1) {
    const node = element.childNodes[index];
    if (node instanceof Text) {
      const text = node.data;
      for (const match of text.matchAll(/\s+|[^\s]+/gu)) {
        const token = match[0];
        if (CJK_TEXT.test(token) || token.length > 24) {
          for (const { index: start, segment } of graphemes.segment(token)) {
            yield { container: node, offset: match.index! + start + segment.length };
          }
        } else {
          yield { container: node, offset: match.index! + token.length };
        }
      }
    } else if (node instanceof Element && node.hasChildNodes()
      && (INLINE_TAGS.has(node.localName) || node.localName === "p")
      && !Array.from(ATOMIC_INLINE_CLASSES).some(name => node.classList.contains(name))) {
      yield* inlineBreaks(node);
    } else {
      yield { container: element, offset: index + 1 };
    }
  }
}

// Snap a terminal offset out of fully consumed wrappers. This avoids empty
// links, repeated anchors and phantom margins at the start of the next page.
function normalizePoint(root: Element, point: InlinePoint): InlinePoint {
  let { container, offset } = point;
  while (container !== root && offset === (container instanceof Text ? container.length : container.childNodes.length)) {
    const parent = container.parentNode!;
    offset = Array.prototype.indexOf.call(parent.childNodes, container) + 1;
    container = parent;
  }
  return { container, offset };
}

function inlineFragment(root: Element, start: InlinePoint, end: InlinePoint): DocumentFragment {
  const range = root.ownerDocument.createRange();
  range.setStart(start.container, start.offset);
  range.setEnd(end.container, end.offset);
  const fragment = range.cloneContents();
  // Range.cloneContents omits common ancestors. Reproduce their inline
  // styling, but the id of a partially consumed element belongs to its first page.
  let ancestor = range.commonAncestorContainer;
  if (ancestor instanceof Text) ancestor = ancestor.parentNode!;
  for (let node = start.container; node !== ancestor; node = node.parentNode!) {
    if (node instanceof Element && node.id) fragment.getElementById(node.id)?.removeAttribute("id");
  }
  while (ancestor !== root) {
    const wrapper = ancestor.cloneNode(false) as Element;
    wrapper.removeAttribute("id");
    wrapper.append(fragment);
    fragment.append(wrapper);
    ancestor = ancestor.parentNode!;
  }
  return fragment;
}

/** Exponential bracketing bounds work by the size of one sheet. The final
 * binary search finds the longest fitting prefix without measuring the tail. */
function* fittingEnd(start: number, limit: number, fits: (end: number) => boolean, step: number): Generator<void, number> {
  let low = start;
  let high = Math.min(limit, start + step);
  while (fits(high)) {
    if (high === limit) return limit;
    low = high;
    high = Math.min(limit, start + (high - start) * 2);
    yield;
  }
  while (high - low > 1) {
    yield;
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}

type Shell = { readonly root: HTMLElement; readonly slot: HTMLElement };

function appendUnits(
  measure: PageMeasure,
  units: readonly Node[],
  makeShell: (continuation: boolean) => Shell,
): void {
  let continuation = false;
  let shell: Shell | null = null;
  for (const unit of units) {
    if (shell === null) {
      shell = makeShell(continuation);
      appendToPage(measure, shell.root);
    }
    const clone = unit.cloneNode(true);
    shell.slot.append(clone);
    if (!overflowing(measure)) {
      continue;
    }
    clone.parentNode?.removeChild(clone);
    if (!hasContent(shell.slot)) {
      shell.root.remove();
    } else {
      // A first row pushed intact to a new sheet still needs its original title and header.
      continuation = true;
    }
    if (hasContent(measure.body)) {
      commit(measure);
    }
    shell = makeShell(continuation);
    appendToPage(measure, shell.root);
    shell.slot.append(clone);
    if (overflowing(measure)) {
      // An indivisible unit larger than a page must remain visible once.
      commit(measure);
      continuation = true;
      shell = null;
    }
  }
}

function* splitInline(
  measure: PageMeasure,
  element: HTMLElement,
  append: (continuation: boolean) => HTMLElement,
  breakPage: () => void,
): Generator<void> {
  const points: InlinePoint[] = [{ container: element, offset: 0 }];
  for (const point of inlineBreaks(element)) {
    points.push(point);
    if (points.length % 2048 === 0) yield;
  }
  const limit = points.length - 1;
  if (limit === 0) return;
  points[limit] = { container: element, offset: element.childNodes.length };
  let start = 0;
  while (start < limit) {
    const shell = append(start > 0);
    const render = (end: number) => {
      shell.replaceChildren(inlineFragment(element, points[start], normalizePoint(element, points[end])));
    };
    let end = yield* fittingEnd(start, limit, candidate => {
      render(candidate);
      return !overflowing(measure);
    }, 512);
    if (end === start) {
      shell.remove();
      if (hasContent(measure.body)) {
        breakPage();
        yield;
        continue;
      }
      // One atomic inline object exceeds the printable area. Keep it once.
      const oversized = append(start > 0);
      end += 1;
      oversized.append(inlineFragment(element, points[start], normalizePoint(element, points[end])));
    } else if (end < limit) {
      render(end);
      if (measure.needsPageLayout) syncA4PageLayout(measure.root);
    }
    if (end < limit) {
      points[end] = normalizePoint(element, points[end]);
      breakPage();
      yield;
    }
    start = end;
  }
}

function* splitParagraph(measure: PageMeasure, element: HTMLElement): Generator<void> {
  yield* splitInline(measure, element, continuation => {
    const root = element.cloneNode(false) as HTMLElement;
    if (continuation) root.removeAttribute("id");
    appendToPage(measure, root);
    return root;
  }, () => commit(measure));
}

function listItems(element: Element): HTMLElement[] {
  return Array.from(element.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.tagName === "LI");
}

function* splitList(measure: PageMeasure, element: HTMLElement): Generator<void> {
  const items = listItems(element);
  let activeList: HTMLElement | null = null;
  const originalStart = Number.parseInt(element.getAttribute("start") ?? "", 10);
  const reversed = element.hasAttribute("reversed");
  let number = Number.isFinite(originalStart) ? originalStart : reversed ? items.length : 1;
  let completed = 0;
  let continuation = false;
  const list = (): HTMLElement => {
    if (activeList !== null) return activeList;
    const root = element.cloneNode(false) as HTMLElement;
    if (continuation) {
      root.classList.add("kmark-list-continuation");
      root.removeAttribute("id");
    }
    if (root.tagName === "OL" && (continuation || reversed)) root.setAttribute("start", String(number));
    appendToPage(measure, root);
    activeList = root;
    return root;
  };
  const breakPage = (): void => {
    if (activeList && !activeList.childElementCount) activeList.remove();
    else continuation = true;
    commit(measure);
    activeList = null;
  };
  const advance = () => {
    const value = Number.parseInt(items[completed].getAttribute("value") ?? "", 10);
    number = (Number.isFinite(value) ? value : number) + (reversed ? -1 : 1);
    completed += 1;
  };

  while (completed < items.length) {
    const root = list();
    const priorCount = root.childElementCount;
    const renderItems = (end: number) => {
      const count = priorCount + end - completed;
      while (root.childElementCount > count) root.lastElementChild!.remove();
      while (root.childElementCount < count) {
        root.append(items[completed + root.childElementCount - priorCount].cloneNode(true));
      }
    };
    const end = yield* fittingEnd(completed, items.length, candidate => {
      renderItems(candidate);
      return !overflowing(measure);
    }, 8);
    renderItems(end);
    while (completed < end) advance();
    if (completed === items.length) break;

    const item = items[completed];
    yield* splitInline(measure, item, continued => {
      const li = item.cloneNode(false) as HTMLElement;
      if (continued) {
        li.classList.add("kmark-li-continuation");
        li.removeAttribute("id");
        li.style.listStyleType = "none";
      }
      list().append(li);
      return li;
    }, breakPage);
    advance();
    yield;
  }
}

function tableShell(table: HTMLElement, continuation: boolean): Shell {
  const root = table.cloneNode(false) as HTMLElement;
  if (continuation) root.removeAttribute("id");
  for (const child of table.children) {
    if (child.matches("caption,colgroup,thead")) root.append(child.cloneNode(true));
  }
  const slot = document.createElement("tbody");
  root.append(slot);
  return { root, slot };
}

function splitTable(measure: PageMeasure, table: HTMLElement): void {
  const footers = Array.from(table.children).filter((child) => child.tagName === "TFOOT");
  const rows = Array.from(table.children)
    .filter((child) => child.tagName === "TBODY")
    .flatMap((body) => Array.from(body.children).filter((row): row is HTMLElement => row instanceof HTMLElement && row.tagName === "TR"));
  if (rows.length === 0) {
    appendAtomic(measure, table);
    return;
  }
  appendUnits(measure, rows, (continuation) => tableShell(table, continuation));
  if (footers.length === 0) return;
  const activeTable = (measure.blocks[measure.blocks.length - 1] ?? measure.body).lastElementChild;
  if (activeTable?.tagName !== "TABLE") {
    const footerTable = table.cloneNode(false) as HTMLElement;
    for (const footer of footers) footerTable.append(footer.cloneNode(true));
    appendToPage(measure, footerTable);
    return;
  }
  for (const footer of footers) activeTable.append(footer.cloneNode(true));
  if (overflowing(measure)) {
    activeTable.querySelectorAll(":scope > tfoot").forEach((footer) => footer.remove());
    commit(measure);
    const footerTable = table.cloneNode(false) as HTMLElement;
    for (const footer of footers) footerTable.append(footer.cloneNode(true));
    appendToPage(measure, footerTable);
  }
}

function codeLines(text: string): string[] {
  if (!text) return [];
  const lines = text.split("\n");
  return lines.flatMap((line, index) => index < lines.length - 1 ? [`${line}\n`] : line ? [line] : []);
}

function codeShell(pre: HTMLElement, continuation: boolean): Shell {
  const root = pre.cloneNode(false) as HTMLElement;
  const slot = pre.querySelector(":scope > code")?.cloneNode(false) as HTMLElement | undefined ?? document.createElement("code");
  if (continuation) {
    root.removeAttribute("id");
    slot.removeAttribute("id");
  }
  root.append(slot);
  return { root, slot };
}

function* codeUnits(pre: HTMLElement): Generator<Node, void> {
  const code = pre.querySelector(":scope > code");
  for (const run of (code ?? pre).childNodes) {
    // A highlighted line already includes its newline, tokens and kMark styling.
    // appendUnits deep-clones it into whichever sheet has room for the line.
    if (run instanceof Element && run.classList.contains("kmark-code-line")) {
      yield run;
      continue;
    }
    for (const line of codeLines(run.textContent ?? "")) {
      const unit = run.cloneNode(false);
      unit.textContent = line;
      yield unit;
    }
  }
}

function splitPre(measure: PageMeasure, pre: HTMLElement): void {
  appendUnits(measure, Array.from(codeUnits(pre)), (continuation) => codeShell(pre, continuation));
}

function splitToc(measure: PageMeasure, toc: HTMLElement): void {
  const sourceList = Array.from(toc.children).find((child) => child.matches("ul,ol"));
  const items = Array.from(toc.querySelectorAll<HTMLElement>(".kmark-toc__item"), (item) => {
    const flatItem = item.cloneNode(false) as HTMLElement;
    for (const child of item.childNodes) {
      if (child instanceof Element && child.matches("ul,ol")) continue;
      flatItem.append(child.cloneNode(true));
    }
    return flatItem;
  });
  if (sourceList === undefined || items.length === 0) {
    appendAtomic(measure, toc);
    return;
  }
  appendUnits(measure, items, (continuation) => {
    const root = toc.cloneNode(false) as HTMLElement;
    if (continuation) {
      root.classList.add("kmark-toc--continuation");
      root.removeAttribute("id");
    } else {
      const title = toc.querySelector(":scope > .kmark-toc__title");
      const header = toc.querySelector(":scope > .kmark-toc__header");
      if (title) root.append(title.cloneNode(true));
      if (header) root.append(header.cloneNode(true));
    }
    const slot = sourceList.cloneNode(false) as HTMLElement;
    if (continuation) {
      slot.classList.add("kmark-list-continuation");
      slot.removeAttribute("id");
    }
    root.append(slot);
    return { root, slot };
  });
}

function splitContainer(measure: PageMeasure, element: HTMLElement): void {
  const children = contentNodes(element);
  appendUnits(measure, children, (continuation) => {
    const root = element.cloneNode(false) as HTMLElement;
    if (continuation) root.removeAttribute("id");
    return { root, slot: root };
  });
}

function appendAtomic(measure: PageMeasure, node: Node): void {
  if (hasContent(measure.body)) commit(measure);
  appendToPage(measure, node.cloneNode(true));
  if (overflowing(measure)) commit(measure);
}

function* appendNode(measure: PageMeasure, node: Node): Generator<void> {
  if (appendWhole(measure, node)) return;
  if (!(node instanceof HTMLElement)) {
    appendAtomic(measure, node);
    return;
  }
  if (node.classList.contains("kmark-generated-svg-block") || node.matches(BOUNDED_GRID)) {
    appendAtomic(measure, node);
  } else if (node.classList.contains("kmark-block")) {
    measure.blocks.push(node.cloneNode(false) as HTMLElement);
    yield* appendNodes(measure, contentNodes(node));
    const shell = measure.blocks.pop();
    if (shell && !hasContent(shell)) shell.remove();
  } else if (node.classList.contains("kmark-toc")) {
    splitToc(measure, node);
  } else if (node.tagName === "P") {
    yield* splitParagraph(measure, node);
  } else if (node.matches("ul,ol")) {
    yield* splitList(measure, node);
  } else if (node.tagName === "TABLE") {
    splitTable(measure, node);
  } else if (node.tagName === "PRE") {
    splitPre(measure, node);
  } else if (node.matches("blockquote,section,article") || (node.tagName === "DIV" && !node.hasAttribute("data-kmark-scope"))) {
    splitContainer(measure, node);
  } else {
    appendAtomic(measure, node);
  }
}

function minimumNextNode(node: Node): Node {
  if (!(node instanceof HTMLElement)) return node.cloneNode(true);
  if (node.classList.contains("kmark-block") && node.firstElementChild) {
    const shell = node.cloneNode(false);
    shell.appendChild(minimumNextNode(node.firstElementChild));
    return shell;
  }
  if (node.tagName === "P") {
    const shell = node.cloneNode(false);
    const first = inlineBreaks(node).next().value;
    if (first) shell.appendChild(inlineFragment(node, { container: node, offset: 0 }, first));
    return shell;
  }
  if (node.matches("ul,ol")) {
    const shell = node.cloneNode(false);
    const first = listItems(node)[0];
    if (first) shell.appendChild(first.cloneNode(true));
    return shell;
  }
  if (node.tagName === "TABLE") {
    const first = node.querySelector(":scope > tbody > tr");
    if (!first) return node.cloneNode(true);
    const { root, slot } = tableShell(node, false);
    slot.append(first.cloneNode(true));
    return root;
  }
  if (node.tagName === "PRE") {
    const { root, slot } = codeShell(node, false);
    const first = codeUnits(node).next().value;
    if (first) slot.append(first.cloneNode(true));
    return root;
  }
  return node.cloneNode(true);
}

function headingNeedsNextPage(measure: PageMeasure, heading: HTMLElement, next: Node): boolean {
  if (!hasContent(measure.body)) return false;
  if (next instanceof HTMLElement && next.matches(PAGE_COLUMN)) return false;
  const headingClone = heading.cloneNode(true);
  const nextClone = minimumNextNode(next);
  appendToPage(measure, headingClone, nextClone);
  const needsNextPage = overflowing(measure);
  headingClone.parentNode?.removeChild(headingClone);
  nextClone.parentNode?.removeChild(nextClone);
  measure.body.querySelectorAll("[data-kmark-page-layout-spacer]").forEach((spacer) => spacer.remove());
  return needsNextPage;
}

function contentNodes(parent: ParentNode): ChildNode[] {
  return Array.from(parent.childNodes)
    .filter((node) => node.nodeType !== Node.TEXT_NODE || Boolean(node.textContent?.trim()));
}

function* appendNodes(measure: PageMeasure, nodes: readonly Node[]): Generator<void> {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node === undefined) continue;
    const next = nodes[index + 1];
    if (node instanceof HTMLElement && HEADING.test(node.tagName.toLowerCase())
      && next !== undefined && headingNeedsNextPage(measure, node, next)) {
      commit(measure);
    }
    yield* appendNode(measure, node);
    yield;
    const valign = node instanceof HTMLElement ? node.dataset.pageValign : undefined;
    const nextValign = next instanceof HTMLElement ? next.dataset.pageValign : undefined;
    if ((valign === "center" || valign === "bottom")
      && !(valign === "center" && nextValign === "bottom")) {
      commit(measure);
    }
  }
}

/**
 * Browser measurement adapter. Explicit Rust pages remain the boundaries;
 * only overflow within one explicit page produces continuation pages.
 */
export function* measureA4RenderedPage(
  page: RenderedPreviewPage,
  viewport?: HTMLElement | null,
): Generator<void, readonly RenderedPreviewPage[]> {
  const measure = createMeasure(page);
  try {
    const template = document.createElement("template");
    template.innerHTML = page.html;
    const restoreVideos = prepareVideoMeasurements(template, viewport);
    if (page.html.includes("kmark-toc")) prepareA4TocRows(template.content);
    const nodes = contentNodes(template.content);
    if (template.content.querySelector("table")) {
      // Persist the fit of the whole table before measuring any row. Fitting
      // separate fragments would change their font size and page breaks.
      appendToPage(measure, template.content);
      fitPreviewTables(measure.body);
      measure.body.replaceChildren();
    }
    yield* appendNodes(measure, nodes);
    commit(measure);
    const pages = measure.html.length > 0 ? measure.html : [""];
    return pages.map((html, index) => ({
      ...page,
      html: restoreVideos(html),
      pageNumberConfig: index === 0 ? page.pageNumberConfig : { ...page.pageNumberConfig, reset: false },
    }));
  } finally {
    measure.root.remove();
  }
}

/** Synchronous adapter for one-shot measurements. Interactive previews drain the same iterator in slices. */
export function paginateA4RenderedPage(page: RenderedPreviewPage): readonly RenderedPreviewPage[] {
  const work = measureA4RenderedPage(page);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}
