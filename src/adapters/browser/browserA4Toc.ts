const TOC_INDENT_STEP_EM = 1.25;

function ensureTocHeader(toc: HTMLElement): void {
  if (toc.classList.contains("kmark-toc--continuation")
    || toc.querySelector(":scope > .kmark-toc__header")) return;
  const list = toc.querySelector(":scope > :is(ol, ul)");
  if (!list) return;

  const header = toc.ownerDocument.createElement("div");
  header.className = "kmark-toc__header";
  header.innerHTML = '<span class="kmark-toc__header-item">項目名</span><span class="kmark-toc__header-page">ページ番号</span>';
  list.before(header);
}

function tocDepth(item: HTMLElement): number {
  // The hierarchy is flattened when an overflowing TOC is split over pages.
  const saved = item.dataset.tocNestDepth;
  if (saved !== undefined && /^\d+$/u.test(saved)) return Number(saved);
  let depth = 0;
  for (let parent = item.parentElement; parent; parent = parent.parentElement) {
    if (parent.classList.contains("kmark-toc")) break;
    if (parent.classList.contains("kmark-toc__list--nested")) depth += 1;
  }
  return depth;
}

function tocPageNumber(
  item: HTMLElement,
  label: HTMLElement,
  headingNumbers: ReadonlyMap<string, string>,
): string {
  // Source lines also identify unlinked or duplicate headings. Older previews
  // with no line attributes still have their original target fragments.
  const line = item.dataset.kmarkTocSourceLine;
  const byLine = line === undefined ? undefined : headingNumbers.get(`line:${line}`);
  if (byLine !== undefined) return byLine;
  const href = label.getAttribute("href");
  return href?.startsWith("#") ? (headingNumbers.get(`id:${href.slice(1)}`) ?? "") : "";
}

/** Prepare identical row geometry for pagination and the final numbered preview. */
export function prepareA4TocRows(root: ParentNode, headingNumbers?: ReadonlyMap<string, string>): void {
  for (const toc of root.querySelectorAll<HTMLElement>(".kmark-toc")) {
    ensureTocHeader(toc);
    const items = toc.querySelectorAll<HTMLElement>(".kmark-toc__item");
    items.forEach((item, index) => {
      let row = item.querySelector<HTMLElement>(":scope > .kmark-toc__row");
      const label = (row ?? item).querySelector<HTMLElement>(":scope > :is(.kmark-toc__link, .kmark-toc__text)");
      if (!label) return;

      if (!row) {
        row = item.ownerDocument.createElement("div");
        row.className = "kmark-toc__row";
        label.before(row);
        row.append(label);
      }
      const depth = tocDepth(item);
      item.dataset.tocNestDepth = String(depth);
      row.classList.toggle("kmark-toc__row--odd", index % 2 === 0);
      row.classList.toggle("kmark-toc__row--even", index % 2 === 1);
      row.style.setProperty("--kmark-toc-row-indent", `${(depth * TOC_INDENT_STEP_EM).toFixed(2)}em`);

      let page = row.querySelector<HTMLElement>(":scope > .kmark-toc__page");
      if (!page) {
        page = item.ownerDocument.createElement("span");
        page.className = "kmark-toc__page";
        row.append(page);
      }
      if (headingNumbers) page.textContent = tocPageNumber(item, label, headingNumbers);
    });
  }
}
