import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { createPresenterComments } from "../../../src/adapters/browser/presenterComments";
import type { PresenterPage } from "../../../src/domain/presenter";
import { DEFAULT_PAGE_NUMBER_CONFIG, DEFAULT_PREVIEW_TEXT_STYLE } from "../../../src/domain/preview";
import { PresenterPageView, PresenterPagination } from "../../../src/ui/components/PresenterPages";

function sheet(html: string): PresenterPage {
  return {
    html, anchor: 1, pageNumberText: "4/9", tocPageNumberText: "4",
    pageStyle: {
      width: "600px", height: "400px", marginTop: "40px", marginBottom: "40px", marginLeft: "40px", marginRight: "40px",
    },
    textStyle: DEFAULT_PREVIEW_TEXT_STYLE,
    pageNumberConfig: { ...DEFAULT_PAGE_NUMBER_CONFIG, position: "bottom-center", format: "{page}/{total}" },
    pageChromeConfig: {
      header: { enabled: true, left: "Header", opacity: "1" },
      footer: { enabled: true, right: "Footer", opacity: "1" },
    },
  };
}

const dispose: Array<() => void> = [];
afterEach(() => {
  dispose.splice(0).forEach(cleanup => cleanup());
  vi.restoreAllMocks();
});

function mount() {
  const host = document.createElement("div");
  host.style.cssText = "width:600px;height:200px";
  document.body.append(host);
  const root = createRoot(host);
  dispose.push(() => {
    flushSync(() => root.unmount());
    host.remove();
  });
  return { host, render: (node: ReactNode) => flushSync(() => root.render(node)) };
}

test("private comments follow changed physical block markers even when the previous edit only changed notes", () => {
  const comments = createPresenterComments();
  const a = '<p data-source-line-start="0" data-source-line-end="0">A</p>';
  const b = '<p data-source-line-start="2" data-source-line-end="2">B</p>';
  const pages = [sheet(a), sheet(b), sheet(b)];
  const read = vi.spyOn(DocumentFragment.prototype, "querySelectorAll");
  expect(comments("A\n<!-- first -->\nB", pages)).toEqual([[], ["first"], []]);
  read.mockClear();
  expect(comments("A\n<!-- second -->\nB", pages.map(page => ({...page})))).toEqual([[], ["second"], []]);
  expect(read).not.toHaveBeenCalled();
  expect(comments("A\n<!-- second -->\nB", [sheet(a + b), sheet(b)])).toEqual([["second"], []]);
  expect(read).toHaveBeenCalledTimes(1);
  expect(comments("A\n\nB", pages)).toEqual([[], [], []]);
});

test("pagination publishes only settled physical sheets, with one-based anchors, TOC and reset numbering", async () => {
  const { render, host } = mount();
  const ready = vi.fn<(pages: readonly PresenterPage[]) => void>();
  const pages = [
    sheet('<nav class="kmark-toc"><ul><li class="kmark-toc__item"><a class="kmark-toc__link" href="#heading">Last</a></li></ul></nav>'),
    sheet('<p data-source-line-start="0" style="height:250px;margin:0">First</p>'
      + '<p data-source-line-start="6" style="height:250px;margin:0">Second</p>'),
    sheet('<h1 id="heading" data-source-line-start="11">Last</h1>'),
  ];
  render(<PresenterPagination pages={pages} onReady={ready} />);
  expect(ready).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 4000 });
  const result = ready.mock.calls[0][0];
  expect(result.map(page => page.anchor)).toEqual([0, 1, 7, 12]);
  expect(result.map(page => page.pageNumberText)).toEqual(["1/4", "2/4", "3/4", "4/4"]);
  expect(result[0].html).toContain('class="kmark-toc__page">4</span>');
  expect(host.querySelector(".preview-section__page-frame")).toBeNull();
  const updated = { ...pages[2], pageNumberConfig: { ...pages[2].pageNumberConfig, reset: true, start: 10 } };
  render(<PresenterPagination pages={[...pages.slice(0, 2), updated]} onReady={ready} />);
  await vi.waitFor(() => expect(ready.mock.lastCall?.[0][3].pageNumberText).toBe("10/1"));
  expect(ready.mock.lastCall?.[0][0].html).toContain('class="kmark-toc__page">10</span>');
});

test("a background editor supersedes stale work without waiting for animation frames", async () => {
  const { render } = mount();
  const ready = vi.fn<(pages: readonly PresenterPage[]) => void>();
  vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
  render(<PresenterPagination pages={[sheet("<p>Before</p>")]} onReady={ready} />);
  const text = Array.from({ length: 100 }, (_, index) => "<p>After " + index + "</p>").join("");
  render(<PresenterPagination pages={[sheet(text)]} onReady={ready} />);
  await vi.waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 4000 });
  expect(ready.mock.calls[0][0].length).toBeGreaterThan(1);
  expect(ready.mock.calls[0][0][0].html).toContain("After 0");
  expect(ready.mock.calls[0][0][0].html).not.toContain("Before");
});

test("only inert media probes are mounted, and late metadata and fonts remeasure", async () => {
  const { render, host } = mount();
  const ready = vi.fn<(pages: readonly PresenterPage[]) => void>();
  const pages = [sheet('<video autoplay controls src="data:video/mp4;base64,AA=="></video>'
    + '<span class="kmark-model-viewer" data-kmark-model-display-src="model.glb"></span>')];
  render(<PresenterPagination pages={pages} onReady={ready} />);
  const video = host.querySelector("video")!;
  expect(video.autoplay).toBe(false);
  expect(video.muted).toBe(true);
  expect(video.controls).toBe(false);
  expect(host.querySelector(".kmark-model-viewer")).toBeNull();
  expect(video.closest("[inert]")).not.toBeNull();
  await vi.waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 4000 });
  expect(ready.mock.calls[0][0][0].html).toContain("autoplay");
  ready.mockClear();
  video.dispatchEvent(new Event("loadedmetadata"));
  await vi.waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 4000 });
  ready.mockClear();
  document.fonts.dispatchEvent(new Event("loadingdone"));
  await vi.waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 4000 });
});

test("a fixed slide preserves its printed chrome, media and scroll on edit, and resets scroll on navigation", async () => {
  const { render, host } = mount();
  const page = sheet('<video preload="none"></video><a href="https://example.org/path">Link</a><p style="height:550px">Long</p>');
  const open = vi.fn();
  render(<PresenterPageView page={page} fit="page" onOpenExternalLink={open} />);
  const frame = host.querySelector<HTMLElement>(".preview-section__page-frame")!;
  const video = host.querySelector("video")!;
  expect(frame.getBoundingClientRect().width).toBeCloseTo(300);
  expect(frame.getBoundingClientRect().height).toBeCloseTo(200);
  expect(frame.querySelector(".kmark-page-header")?.textContent).toBe("Header");
  expect(frame.querySelector(".kmark-page-footer")?.textContent).toBe("Footer");
  expect(frame.querySelector(".kmark-page-number")?.textContent).toBe("4/9");
  frame.querySelector("a")!.click();
  expect(open).toHaveBeenCalledWith("https://example.org/path");
  host.style.height = "100px";
  await vi.waitFor(() => expect(frame.getBoundingClientRect().height).toBeCloseTo(100));
  render(<PresenterPageView page={page} fit="width" slideIndex={0} />);
  const viewport = host.querySelector<HTMLElement>(".preview-section__body")!;
  expect(frame.getBoundingClientRect().width).toBeCloseTo(viewport.clientWidth);
  viewport.scrollTop = 100;
  const edit = { ...page, html: page.html + "<p>Edited</p>" };
  render(<PresenterPageView page={edit} fit="width" slideIndex={0} />);
  expect(viewport.scrollTop).toBe(100);
  expect(host.querySelector("video")).toBe(video);
  expect(host.querySelectorAll(".preview-section__page-frame")).toHaveLength(1);
  expect(frame.textContent).toContain("Edited");
  render(<PresenterPageView page={page} fit="width" slideIndex={1} />);
  expect(viewport.scrollTop).toBe(0);
});

test("thumbnails use private SVG references, no players or live 3D viewers", () => {
  const { render, host } = mount();
  const page = sheet('<video autoplay controls src="movie.mp4"></video>'
    + '<span class="kmark-model-viewer" data-kmark-model-display-src="model.glb"></span>'
    + '<svg id="fff"><style>#fff path { fill:#fff; }</style><defs><marker id="m"></marker></defs>'
    + '<path fill="#fff" marker-end="url(#m)"></path><use href="#m"></use></svg>');
  render(<>
    <PresenterPageView page={page} fit="page" thumbnail />
    <PresenterPageView page={page} fit="page" thumbnail />
  </>);
  expect(host.querySelector("video, canvas, [data-kmark-model-display-src]")).toBeNull();
  expect(host.querySelectorAll(".presenter-thumbnail[inert]")).toHaveLength(2);
  const ids = Array.from(host.querySelectorAll("svg"), svg => {
    const id = svg.querySelector("marker")!.id;
    expect(svg.querySelector("path")!.getAttribute("marker-end")).toBe("url(#" + id + ")");
    expect(svg.querySelector("path")!.getAttribute("fill")).toBe("#fff");
    expect(svg.querySelector("use")!.getAttribute("href")).toBe("#" + id);
    expect(svg.querySelector("style")!.textContent).toBe("#" + svg.id + " path { fill:#fff; }");
    return id;
  });
  expect(ids).not.toContain("m");
  expect(new Set(ids).size).toBe(2);
});
