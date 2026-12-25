import { expect, test, vi } from "vitest";
import "../../../src/App.css";
import { paginateA4RenderedPage } from "../../../src/adapters/browser/browserA4Pagination";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import {
  DEFAULT_PAGE_CHROME_CONFIG,
  DEFAULT_PAGE_NUMBER_CONFIG,
  DEFAULT_PREVIEW_TEXT_STYLE,
  type PageNumberPosition,
  type RenderedPreviewPage,
} from "../../../src/domain/preview";
import { printMarkdownDocument } from "../../../src/infra/printDocument";
import { mountPreview } from "../support/mountPreview";

const pageStyle = {
  width: "400px", height: "280px", marginTop: "42px", marginRight: "40px", marginBottom: "38px", marginLeft: "40px",
};

function page(html: string, position: PageNumberPosition = "bottom-center"): RenderedPreviewPage {
  return {
    html, pageStyle,
    textStyle: DEFAULT_PREVIEW_TEXT_STYLE,
    pageNumberConfig: {
      ...DEFAULT_PAGE_NUMBER_CONFIG, position,
      marginTop: "7px", marginBottom: "13px", marginLeft: "17px", marginRight: "19px",
    },
    pageChromeConfig: DEFAULT_PAGE_CHROME_CONFIG,
  };
}

async function onPaper(pages: readonly RenderedPreviewPage[], verify: (root: ParentNode) => void) {
  const preview = mountPreview();
  try {
    preview.render({ mode: "a4", pages, defaultPageStyle: pageStyle, defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => expect(preview.host.querySelector('[data-kmark-a4-pagination-ready="true"]')).not.toBeNull());
    verify(preview.host);
    let printed = false;
    await printMarkdownDocument({ displayMode: "a4", title: "Formatting", pages }, {
      preparePrintWindow(frame) {
        frame.print = () => {
          verify(frame.document);
          printed = true;
          frame.dispatchEvent(new Event("afterprint"));
        };
      },
    });
    expect(printed).toBe(true);
  } finally {
    preview.dispose();
  }
}

test("page number offsets are measured from paper edges independently of content margins", async () => {
  const positions = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as const;
  await onPaper(positions.map((position) => page("<p>Body</p>", position)), (root) => {
    const frames = root.querySelectorAll<HTMLElement>(".preview-section__page-frame");
    expect(frames).toHaveLength(positions.length);
    frames.forEach((frame, index) => {
      const pos = positions[index];
      const bounds = frame.getBoundingClientRect();
      const scale = bounds.width / frame.offsetWidth;
      const number = frame.querySelector(".kmark-page-number")!.getBoundingClientRect();
      const top = pos.startsWith("top");
      const y = top ? number.top - bounds.top : bounds.bottom - number.bottom;
      expect(y / scale, pos).toBeCloseTo(top ? 7 : 13, 0);
      if (pos.endsWith("center")) {
        expect((number.left + number.right) / 2).toBeCloseTo((bounds.left + bounds.right) / 2, 0);
      } else {
        const left = pos.endsWith("left");
        const x = left ? number.left - bounds.left : bounds.right - number.right;
        expect(x / scale, pos).toBeCloseTo(left ? 17 : 19, 0);
      }
    });
  });
});

test("paper typography changes in place, restores nested styles and leaves continuous view alone", async () => {
  const markdown = [
    "Before", "<!-- k { page_font_size:12pt page_font_family:Georgia -->", "Body",
    "<!-- k { page_heading_font_family:Arial page_font_size:15pt -->", "# Heading",
    "<!-- k font_size:9pt font_family:Courier -->", "Direct", "<!-- } -->",
    "## Second", "Restored", "<!-- } -->", "After",
  ].join("\n");
  const rendered = await renderMarkdownPreview(markdown, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  expect(rendered.pages).toHaveLength(1);
  await onPaper(rendered.pages, (root) => {
    expect(root.querySelectorAll(".preview-section__page-frame")).toHaveLength(1);
    const blocks = [...root.querySelectorAll<HTMLElement>(".markdown-body--a4 > .kmark-block > :is(p,h1,h2)")];
    const styles = blocks.map(block => block.ownerDocument.defaultView!.getComputedStyle(block));
    expect(blocks.map(block => block.textContent)).toEqual(["Before", "Body", "Heading", "Direct", "Second", "Restored", "After"]);
    expect(styles.map(s => s.fontSize)).toEqual(["14px", "16px", "40px", "12px", "24px", "16px", "14px"]);
    expect(styles.slice(1, 6).map(s => s.fontFamily)).toEqual(["Georgia", "Arial", "Courier", "Georgia", "Georgia"]);
    expect(styles[6].fontFamily).toBe(styles[0].fontFamily);
  });
  const preview = mountPreview();
  try {
    preview.render(await renderMarkdownPreview(markdown, null, "standard"));
    const paragraphs = [...preview.host.querySelectorAll("p")];
    expect(paragraphs[1].textContent).toBe("Body");
    expect(getComputedStyle(paragraphs[1]).fontSize).toBe(getComputedStyle(paragraphs[0]).fontSize);
    expect(getComputedStyle(paragraphs[1]).fontFamily).toBe(getComputedStyle(paragraphs[0]).fontFamily);
  } finally {
    preview.dispose();
  }
});

test("relative sizes use the local base and a list keeps its numbering across changes", async () => {
  const source = [
    "Before", "<!-- k page_font_size:12pt -->", "<!-- k font_size:1.5em -->", "Large",
    "<!-- k font_size:75% -->", "Small", "", "1. First",
    "<!-- k { page_font_size:15pt -->", "2. Second", "<!-- } -->", "3. Third",
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  expect(rendered.pages).toHaveLength(1);
  await onPaper(rendered.pages, root => {
    const sizes = (selector: string) => [...root.querySelectorAll(selector)]
      .map(el => el.ownerDocument.defaultView!.getComputedStyle(el).fontSize);
    expect(sizes(".markdown-body--a4 > .kmark-block > p")).toEqual(["14px", "24px", "12px"]);
    expect(root.querySelectorAll("ol")).toHaveLength(1);
    expect(sizes("ol > li")).toEqual(["16px", "20px", "16px"]);
  });
});

test("list types follow the first sibling and numbered tasks keep both markers in preview and print", async () => {
  const source = "8. [x] A\n   * a\n   4. b\n- B\n\n6. C\n7. [x] D\n\n- [ ] E\n9. F";
  const rendered = await renderMarkdownPreview(source, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages, root => {
    const body = root.querySelector<HTMLElement>(".markdown-body--a4")!;
    const lists = [...body.querySelectorAll<HTMLOListElement>(":scope > ol")];
    expect(lists.map(list => list.start)).toEqual([1, 1]);
    const tasks = [...lists[0].querySelectorAll<HTMLElement>(":scope > li > .markdown-task-checkbox")];
    expect(tasks.map(task => task.dataset.checked)).toEqual(["true", "false"]);
    const style = (element: Element) => element.ownerDocument.defaultView!.getComputedStyle(element);
    for (const task of tasks) {
      expect(style(task.parentElement!).listStyleType).toBe("decimal");
      expect(task.getBoundingClientRect().width).toBeGreaterThan(0);
      expect(parseFloat(style(task.parentElement!).paddingLeft)).toBeGreaterThan(parseFloat(style(task).width));
    }
    expect(lists[0].querySelectorAll(":scope > li > ul > li")).toHaveLength(2);
    expect(lists[1].querySelectorAll(".markdown-task-checkbox")).toHaveLength(0);
    const bullets = [...body.querySelectorAll(":scope > ul > li")];
    expect(bullets).toHaveLength(2);
    for (const bullet of bullets) {
      expect(style(bullet).listStyleType).toBe("none");
      expect(bullet.querySelector(":scope > .markdown-task-checkbox")).not.toBeNull();
    }
  });
});

test("a blank line adds space only between list blocks in preview and print", async () => {
  const pairs = [
    ["- A\n- B", "- C\n- D"],
    ["1. A\n2. B", "3. C\n4. D"],
    ["- [x] A\n- [ ] B", "- [ ] C\n- [x] D"],
    ["- A\n  - B", "- C\n  - D"],
  ];
  const sources = pairs.flatMap(items => ["\n", "\n\n"].map(gap =>
    ["<!-- k { font_size:1.1em -->", items.join(gap), "<!-- } -->"].join("\n")));
  const rendered = await renderMarkdownPreview(sources.join("\n<!-- --- -->\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages.map(p => ({ ...p, pageStyle })), root => {
    const bodies = [...root.querySelectorAll<HTMLElement>(".markdown-body--a4")];
    expect(bodies).toHaveLength(sources.length);
    function itemTops(body: HTMLElement) {
      const rect = body.getBoundingClientRect();
      const scale = rect.width / body.offsetWidth;
      return [...body.querySelectorAll("li")].map(li => (li.getBoundingClientRect().top - rect.top) / scale);
    }
    for (let i = 0; i < bodies.length; i += 2) {
      const tight = itemTops(bodies[i]);
      const split = itemTops(bodies[i + 1]);
      expect(bodies[i + 1].querySelectorAll(":scope > :is(ul,ol)")).toHaveLength(2);
      expect(split).toHaveLength(4);
      expect(split[0]).toBeCloseTo(tight[0], 1);
      expect(split[1] - split[0]).toBeCloseTo(tight[1] - tight[0], 1);
      expect(split[2] - split[1]).toBeGreaterThan(tight[2] - tight[1]);
      expect(split[3] - split[2]).toBeCloseTo(tight[3] - tight[2], 1);
    }
  });
});

test("paper, number, header, footer and block spacing resolve identically in preview and print", async () => {
  const source = [
    '<!-- k page(margin:18px(y:54px left:40px x:32px) number:bottom-right(margin(x:17px y:23px bottom:13px))',
    ' header(center:"Header" padding:1px(x:7px left:9px)) footer(right:"Footer" padding(y:3px left:6px))) -->',
    '<!-- k padding:2px(x:4px left:8px) margin_y:11px border_size:1px -->',
    "Body",
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  expect(rendered.pages[0].pageStyle).toMatchObject({
    marginTop: "54px", marginRight: "32px", marginBottom: "54px", marginLeft: "40px",
  });
  await onPaper(rendered.pages, root => {
    const frame = root.querySelector<HTMLElement>(".preview-section__page-frame")!;
    const style = (selector: string) => frame.ownerDocument.defaultView!.getComputedStyle(frame.querySelector(selector)!);
    expect(style(".kmark-page-header__text").padding).toBe("1px 7px 1px 9px");
    expect(style(".kmark-page-footer__text").padding).toBe("3px 0px 3px 6px");
    expect(style(".markdown-body p").padding).toBe("2px 4px 2px 8px");
    expect(style(".markdown-body p").marginTop).toBe("11px");
    expect(style(".markdown-body p").marginBottom).toBe("11px");
    const bounds = frame.getBoundingClientRect();
    const scale = bounds.width / frame.offsetWidth;
    const number = frame.querySelector(".kmark-page-number")!.getBoundingClientRect();
    expect((bounds.right - number.right) / scale).toBeCloseTo(17, 0);
    expect((bounds.bottom - number.bottom) / scale).toBeCloseTo(13, 0);
  });
});

test("inactive paper fields do not split the sheet and remain available when shown", async () => {
  const markdown = [
    "A", "<!-- k page_header_font_size:12pt page_footer_font_color:red page_number_font_size:9pt -->",
    "B", "<!-- k { page_direction:horizontal -->", "<!-- } -->", "C",
    "<!-- k page_header_left:Title page_footer_center:Footer page_number:show -->",
    "D", "<!-- k page_header_font_size:16px page_number_start:9 -->", "E",
    "<!-- k page_number_reset:true -->", "F",
  ].join("\n");
  const rendered = await renderMarkdownPreview(markdown, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages, (root) => {
    const frames = [...root.querySelectorAll<HTMLElement>(".preview-section__page-frame")];
    expect(frames.map(f => f.querySelector(".markdown-body--a4")?.textContent)).toEqual(["ABC", "DE", "F"]);
    expect(frames[0].querySelector(".kmark-page-header,.kmark-page-footer,.kmark-page-number")).toBeNull();
    const style = (selector: string) => frames[1].ownerDocument.defaultView!.getComputedStyle(frames[1].querySelector(selector)!);
    expect(style(".kmark-page-header").fontSize).toBe("16px");
    expect(style(".kmark-page-footer").color).toBe("rgb(255, 0, 0)");
    expect(style(".kmark-page-number").fontSize).toBe("12px");
    expect(frames.map(f => f.querySelector(".kmark-page-number")?.textContent)).toEqual([undefined, "2", "9"]);
  });
});

test("a decorated run uses the first sheet's remaining space and keeps all continuations in print", async () => {
  const words = "word ".repeat(210).trim();
  const rows = Array.from({length: 26}, (_, i) => "row-" + i);
  const lines = Array.from({length: 30}, (_, i) => "line-" + i).join("\n") + "\n";
  const source = [
    "Before", "",
    "<!-- k width:290px padding:6px border_size:2px block_background:#fefeee color:red -->",
    "# Heading", words, "| Test |", "| --- |", ...rows.map(row => "| " + row + " |"),
    "~~~text", lines.trimEnd(), "~~~", "Last",
    "<!-- --- -->", "After",
  ].join("\n");
  const rendered = await renderMarkdownPreview(source, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  expect(rendered.pages).toHaveLength(2);
  const pages = rendered.pages.map(p => ({...p, pageStyle}));
  await onPaper(pages, root => {
    const bodies = [...root.querySelectorAll<HTMLElement>(".markdown-body--a4")];
    expect(bodies.length).toBeGreaterThan(5);
    expect(bodies[0].querySelector("p")?.textContent).toBe("Before");
    expect(bodies[0].querySelector(".kmark-block > h1")?.textContent).toBe("Heading");
    expect(bodies[0].querySelector(".kmark-block > p")?.textContent).toContain("word");
    expect(root.querySelectorAll("#heading")).toHaveLength(1);
    expect(bodies[bodies.length - 1].textContent).toBe("After");
    for (const body of bodies.slice(0, -1)) {
      const shells = body.querySelectorAll<HTMLElement>(":scope > .kmark-block");
      expect(shells).toHaveLength(1);
      const shell = shells[0];
      expect(shell.textContent?.trim()).not.toBe("");
      expect(shell.style.borderWidth).toBe("2px");
      expect(shell.style.padding).toBe("6px");
      expect(shell.style.width).toBe("290px");
      expect(shell.style.backgroundColor).toBe("rgb(254, 254, 238)");
      const scale = body.getBoundingClientRect().width / body.offsetWidth;
      expect((shell.getBoundingClientRect().bottom - body.getBoundingClientRect().top) / scale).toBeLessThanOrEqual(201);
    }
    const text = (selector: string) => [...root.querySelectorAll(selector)].map(node => node.textContent);
    expect(text(".kmark-block > p").join("")).toBe(words + "Last");
    expect(text(".kmark-block tbody td")).toEqual(rows);
    expect(text(".kmark-block pre code").join("")).toBe(lines);
  });
});

test("a height-bounded slot shrinks a mixed block as a whole in preview and print", async () => {
  const long = "内容".repeat(160);
  const rendered = await renderMarkdownPreview([
    "<!-- k height:140px -->",
    "<!-- k { layout:row ratio:1:1 padding:4px border_size:1px layout_align:center -->",
    "# H", long, "", "Right", "<!-- } -->",
  ].join("\n"), null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages.map(p => ({...p, pageStyle})), root => {
    expect(root.querySelectorAll(".markdown-body--a4")).toHaveLength(1);
    const slots = root.querySelectorAll(".kmark-ratio-slot");
    expect(slots).toHaveLength(2);
    const content = slots[0].querySelector<HTMLElement>(".kmark-ratio-content")!;
    expect(content.style.transform).toContain("scale(");
    expect(content.childElementCount).toBe(1);
    const block = content.querySelector<HTMLElement>(".kmark-block")!;
    expect(block.style.borderWidth).toBe("1px");
    expect(block.querySelector("p")?.textContent).toBe(long);
    expect(block.querySelectorAll("[style*='border-width']")).toHaveLength(0);
    expect(block.getBoundingClientRect().bottom).toBeLessThanOrEqual(slots[0].getBoundingClientRect().bottom + 1);
  });
});

test("local paper text survives overflow and retains splittable block roots", async () => {
  const long = "Word ".repeat(450).trim();
  const markdown = [
    "<!-- k page_width:110mm page_height:95mm page_margin:8mm -->", "Before",
    "<!-- k { page_font_size:12pt -->", long, "", "- Item", "", "| A | B |", "|---|---|", "| 1 | 2 |",
    "<!-- } -->", "After",
  ].join("\n");
  const rendered = await renderMarkdownPreview(markdown, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  expect(rendered.pages).toHaveLength(1);
  await onPaper(rendered.pages, (root) => {
    expect(root.querySelectorAll(".preview-section__page-frame").length).toBeGreaterThan(1);
    const fragments = [...root.querySelectorAll<HTMLElement>(".markdown-body--a4 > .kmark-block > p[data-kmark-paper-text]")];
    expect(fragments.length).toBeGreaterThan(1);
    expect(fragments.map(p => p.textContent).join("")).toBe(long);
    for (const block of [...fragments, root.querySelector(".markdown-body--a4 > ul")!, root.querySelector(".markdown-body--a4 > .kmark-block > table")!]) {
      expect(block.ownerDocument.defaultView!.getComputedStyle(block).fontSize).toBe("16px");
    }
    const paragraphs = root.querySelectorAll("p");
    const last = paragraphs[paragraphs.length - 1];
    expect(last.textContent).toBe("After");
    expect(last.ownerDocument.defaultView!.getComputedStyle(last).fontSize).toBe("14px");
  });
});

test("paper, numbering and chrome are applied only to the specified blocks", async () => {
  const markdown = [
    "Before",
    '<!-- kmark { page_size:A5 page_direction:horizontal page_margin:12mm page_number:top-right '
      + 'page_number_margin_right:5mm page_number_reset:true page_number_start:4 '
      + 'page_number_format:"{page} ({abs_page}/{abs_total})" page_header_left:"Header" page_footer_right:"Footer" -->',
    "Target", "<!-- kmark } -->", "After",
  ].join("\n\n");
  const rendered = await renderMarkdownPreview(markdown, null, "a4", {
    revision: 1, documentKey: crypto.randomUUID(), plantumlRenderEpoch: 0, plantumlHttpsHosts: [],
  });
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages, (root) => {
    const frames = Array.from(root.querySelectorAll<HTMLElement>(".preview-section__page-frame"));
    expect(frames).toHaveLength(3);
    expect(frames.map((frame) => frame.querySelector("p")?.textContent)).toEqual(["Before", "Target", "After"]);
    for (const [index, frame] of frames.entries()) {
      expect(frame.offsetWidth).toBe(Math.round(210 * 96 / 25.4));
      expect(frame.offsetHeight).toBe(Math.round((index === 1 ? 148 : 297) * 96 / 25.4));
      if (index !== 1) {
        expect(frame.querySelector(".kmark-page-number, .kmark-page-header, .kmark-page-footer")).toBeNull();
        continue;
      }
      expect(frame.querySelector(".kmark-page-header__left")?.textContent).toBe("Header");
      expect(frame.querySelector(".kmark-page-footer__right")?.textContent).toBe("Footer");
      const number = frame.querySelector<HTMLElement>(".kmark-page-number--top-right")!;
      expect(number.textContent).toBe("4 (2/3)");
      expect(parseFloat(frame.ownerDocument.defaultView!.getComputedStyle(number).right)).toBeCloseTo(5 * 96 / 25.4, 1);
    }
  });
});

test("nonlinked TOC rows use source positions even for duplicate headings and automatic page breaks", async () => {
  const markdown = "<!-- kmark toc:true toc_ordered:true toc_links:false -->\n\n# Title\n\n" + "Text\n\n".repeat(12) + "# Title";
  const rendered = await renderMarkdownPreview(markdown, null, "a4", {
    revision: 1, documentKey: crypto.randomUUID(), plantumlRenderEpoch: 0, plantumlHttpsHosts: [],
  });
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages.map((source) => ({ ...source, pageStyle })), (root) => {
    const frames = Array.from(root.querySelectorAll(".preview-section__page-frame"));
    const expected = frames.flatMap((frame, index) => frame.querySelector("h1") ? [String(index + 1)] : []);
    expect(expected).toHaveLength(2);
    // Heading permalinks also serve Markdown links and portable HTML exports,
    // even if the TOC itself has no links.
    expect(root.querySelector(".kmark-toc a")).toBeNull();
    expect(Array.from(root.querySelectorAll("h1"), heading => heading.id)).toEqual(["title", "title-1"]);
    expect(Array.from(root.querySelectorAll<HTMLElement>(".kmark-toc__text"), (label) => label.dataset.kmarkTocOrder))
      .toEqual(["1", "2"]);
    expect(Array.from(root.querySelectorAll(".kmark-toc__page"), (span) => span.textContent)).toEqual(expected);
  });
});

function table(mode: string, count = 1, text = "a") {
  return `<table data-kmark-table-fit="${mode}" style="margin:0;font:20px/20px monospace;--kmark-table-cell-padding-x:9px;--kmark-table-cell-padding-y:8px"><tbody>`
    + `<tr><td style="white-space:nowrap">${text}</td></tr>`.repeat(count) + "</tbody></table>";
}

test("table_fit off keeps explicit padding and font size", async () => {
  await onPaper([page(table("off"))], (root) => {
    const cell = root.querySelector<HTMLElement>("td")!;
    const css = cell.ownerDocument.defaultView!.getComputedStyle(cell);
    expect(css.paddingTop).toBe("8px");
    expect(css.paddingLeft).toBe("9px");
    expect(css.fontSize).toBe("20px");
  });
});

test("block parameters reach headings, code, table cells and narrow model viewers", async () => {
  const content = '<h1 style="width:135px">A</h1><h2 style="width:132px">B</h2>'
    + '<pre style="font-size:16px;font-family:serif"><code>text</code></pre>'
    + '<table style="text-align:right"><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>'
    + '<span class="kmark-model-viewer" style="width:115px;height:80px">Model</span>';
  await onPaper([page(content)], (root) => {
    const css = (selector: string) => {
      const element = root.querySelector(selector)!;
      return element.ownerDocument.defaultView!.getComputedStyle(element);
    };
    expect(css("h1").width).toBe("135px");
    expect(css("h2").width).toBe("132px");
    expect(css("pre code").fontSize).toBe("16px");
    expect(css("pre code").fontFamily).toBe("serif");
    expect(css("th").textAlign).toBe("right");
    expect(css("td").textAlign).toBe("right");
    expect(css(".kmark-model-viewer").width).toBe("115px");
  });
});

test("a TOC moved to a fresh page keeps one title, one header, nested indentation, styles and numbering", async () => {
  const items = Array.from({ length: 15 }, (_, index) =>
    '<li class="kmark-toc__item" data-kmark-toc-source-line="44">'
      + `<a class="kmark-toc__link" href="#title" data-kmark-toc-order="${index + 1}">item</a></li>`).join("");
  const toc = '<nav class="kmark-toc" style="color:red;line-height:2;font-size:14px">'
    + '<div class="kmark-toc__title">Index</div><ol class="kmark-toc__list">'
    + '<li class="kmark-toc__item" data-kmark-toc-source-line="44"><span class="kmark-toc__text" data-kmark-toc-order="1">parent</span>'
    + `<ol class="kmark-toc__list kmark-toc__list--nested">${items}</ol></li></ol></nav>`;
  await onPaper([page('<p style="height:180px;margin:0">lead</p>' + toc), page('<h1 data-source-line-start="44">item</h1>')], (root) => {
    const frames = root.querySelectorAll(".preview-section__page-frame");
    expect(frames.length).toBeGreaterThan(3);
    expect(root.querySelectorAll(".kmark-toc__title")).toHaveLength(1);
    expect(root.querySelectorAll(".kmark-toc__header")).toHaveLength(1);
    const rows = root.querySelectorAll<HTMLElement>(".kmark-toc__row");
    expect(rows).toHaveLength(16);
    expect(rows[15].style.getPropertyValue("--kmark-toc-row-indent")).toBe("1.25em");
    const link = rows[15].querySelector("a")!;
    const view = link.ownerDocument.defaultView!;
    expect(view.getComputedStyle(link, "::before").content).toContain("15");
    expect(view.getComputedStyle(link).lineHeight).toBe("28px");
    expect(view.getComputedStyle(link).color).toBe("rgb(255, 0, 0)");
    expect(Array.from(root.querySelectorAll(".kmark-toc__page"), (el) => el.textContent))
      .toEqual(Array(16).fill(String(frames.length)));
  });
});

test("shrink is measured before page splitting, with explicit font size as the scale base", async () => {
  // 18em is 360px at the authored size. A run of 30 monospace characters
  // can be just 300px on Windows and fit the 320px sheet without scaling.
  const source = page(table("shrink", 6, '<span style="display:inline-block;width:18em">Shrink</span>'));
  expect(paginateA4RenderedPage(source)).toHaveLength(1);
  await onPaper([source], (root) => {
    const tables = root.querySelectorAll("table");
    expect(tables).toHaveLength(1);
    expect(tables[0].scrollWidth).toBeLessThanOrEqual(321);
    const css = tables[0].ownerDocument.defaultView!.getComputedStyle(tables[0].querySelector("td")!);
    expect(css.paddingTop).toBe("4px");
    expect(parseFloat(css.fontSize)).toBeLessThan(20);
    expect(parseFloat(css.fontSize)).toBeGreaterThanOrEqual(14.8);
  });
});

test("headings stay with the first table row or code line using the authored block dimensions", () => {
  const lead = '<p style="height:100px;margin:0">lead</p><h3 style="height:26px;margin:0">Title</h3>';
  const table = '<table style="margin:0" data-kmark-table-fit="off">'
    + '<thead><tr style="height:52px"><th>Caption</th></tr></thead>'
    + '<tbody><tr style="height:52px"><td>one</td></tr><tr style="height:52px"><td>two</td></tr></tbody></table>';
  const code = '<pre style="margin:0;padding:0;line-height:85px"><code>one\ntwo</code></pre>';
  for (const block of [table, code]) {
    const sheets = paginateA4RenderedPage(page(lead + block));
    expect(sheets).toHaveLength(2);
    expect(sheets[0].html).not.toContain("Title");
    expect(sheets[1].html).toContain("Title");
    expect(sheets[1].html).toContain("one");
  }
});

test("automatic page breaks preserve every styled line in a code block", async () => {
  const source = Array.from({ length: 30 }, (_, index) => `line-${index}\n`).join("");
  const markdown = "<!-- kmark underline:true text_background:red -->\n```sh\n" + source + "```";
  const rendered = await renderMarkdownPreview(markdown, null, "a4", {
    revision: 1, documentKey: crypto.randomUUID(), plantumlRenderEpoch: 0, plantumlHttpsHosts: [],
  });
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages.map((item) => ({ ...item, pageStyle })), (root) => {
    expect(root.querySelectorAll("pre").length).toBeGreaterThan(1);
    const spans = Array.from(root.querySelectorAll("pre > code.language-sh .kmark-inline"));
    expect(spans.map((span) => span.textContent).join("")).toBe(source);
    for (const span of spans) {
      const style = span.ownerDocument.defaultView!.getComputedStyle(span);
      expect(style.backgroundColor).toBe("rgb(255, 0, 0)");
      expect(style.textDecorationLine).toBe("underline");
    }
  });
});

test("A4 and print keep highlighted lines and nested kMark styles across page boundaries", async () => {
  const lines = [
    "const first = 0;\n",
    "/* comment\n", "\n", "   continued */\n",
    ...Array.from({ length: 32 }, (_, index) => `const n${index} = ${index};\n`),
  ];
  const markdown = "Intro\n\n## Example\n\n<!-- kmark underline:true -->\n```js\n" + lines.join("") + "```";
  const rendered = await renderMarkdownPreview(markdown, null, "a4");
  if (rendered.mode !== "a4") throw new Error("Expected A4 mode");
  await onPaper(rendered.pages.map((item) => ({ ...item, pageStyle })), (root) => {
    const blocks = root.querySelectorAll("pre > code.language-js");
    expect(blocks.length).toBeGreaterThan(1);
    expect(Array.from(blocks, (code) => code.textContent).join("")).toBe(lines.join(""));
    const runs = Array.from(root.querySelectorAll("pre > code.language-js > .kmark-code-line"));
    expect(runs.map((line) => line.textContent)).toEqual(lines);
    expect(runs[3].querySelector(".kmark-code-comment")?.textContent).toContain("continued");
    for (const line of runs.filter((entry) => entry.textContent?.startsWith("const"))) {
      const keyword = line.querySelector(".kmark-code-keyword")!;
      expect(keyword.textContent).toBe("const");
      const view = line.ownerDocument.defaultView!;
      expect(view.getComputedStyle(keyword).color).not.toBe(view.getComputedStyle(line).color);
      expect(view.getComputedStyle(line.querySelector(".kmark-inline")!).textDecorationLine).toBe("underline");
    }
  });
});

test("standard segmented preview and print fit the same table in the same available space", async () => {
  const preview = mountPreview();
  const html = `<div style="width:320px;padding:0 8px">${table("auto", 1, "x".repeat(30))}</div>`;
  const read = (root: ParentNode) => {
    const cell = root.querySelector("td")!;
    const css = cell.ownerDocument.defaultView!.getComputedStyle(cell);
    return [css.paddingTop, css.fontSize, cell.closest("table")!.scrollWidth] as const;
  };
  try {
    preview.render({ mode: "standard", html, sectionHtmls: [html], defaultPageStyle: pageStyle,
      defaultTextStyle: DEFAULT_PREVIEW_TEXT_STYLE });
    await vi.waitFor(() => expect(read(preview.host)[2]).toBeLessThanOrEqual(305));
    const actual = read(preview.host);
    expect(actual[0]).toBe("4px");
    expect(parseFloat(actual[1])).toBeLessThan(20);
    let printed: ReturnType<typeof read> | undefined;
    await printMarkdownDocument({ displayMode: "standard", title: "Table fitting", html }, {
      preparePrintWindow(frame) {
        frame.print = () => {
          printed = read(frame.document);
          frame.dispatchEvent(new Event("afterprint"));
        };
      },
    });
    expect(printed).toEqual(actual);
  } finally {
    preview.dispose();
  }
});

test("fixed layout uses the specified table width for columns in standard preview and print", async () => {
  const preview = mountPreview();
  const rendered = await renderMarkdownPreview(
    "<!-- kmark width:270px table_layout:fixed table_fit:off font_weight:normal block_background:green -->\n"
      + "| A | longer title |\n| - | - |\n| x | y |",
    null, "standard", { revision: 1, documentKey: crypto.randomUUID(), plantumlRenderEpoch: 0, plantumlHttpsHosts: [] },
  );
  if (rendered.mode !== "standard") throw new Error("Expected standard mode");
  const verify = (root: ParentNode) => {
    const columns = root.querySelectorAll("th");
    expect(columns).toHaveLength(2);
    for (const column of columns) {
      expect(Math.abs(column.getBoundingClientRect().width - 135)).toBeLessThanOrEqual(1);
      const css = column.ownerDocument.defaultView!.getComputedStyle(column);
      expect(css.fontWeight).toBe("400");
      expect(css.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    }
  };
  try {
    preview.render(rendered);
    verify(preview.host);
    let printed = false;
    await printMarkdownDocument({ displayMode: "standard", title: "Table layout", html: rendered.html }, {
      preparePrintWindow(frame) {
        frame.print = () => {
          verify(frame.document);
          printed = true;
          frame.dispatchEvent(new Event("afterprint"));
        };
      },
    });
    expect(printed).toBe(true);
  } finally {
    preview.dispose();
  }
});
