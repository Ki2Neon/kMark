import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import type { PresenterHighlightPayload } from "../../../src/contracts/generated";
import type { PresenterPage } from "../../../src/domain/presenter";
import {
  DEFAULT_PAGE_CHROME_CONFIG, DEFAULT_PAGE_NUMBER_CONFIG, DEFAULT_PAGE_STYLE, DEFAULT_PREVIEW_TEXT_STYLE,
} from "../../../src/domain/preview";
import { PresenterEffects } from "../../../src/ui/components/PresenterEffects";
import { PresenterPageView } from "../../../src/ui/components/PresenterPages";

const paper: PresenterPage = {
  html: '<p>Heading</p><video preload="none"></video>', anchor: 1, pageNumberText: null, tocPageNumberText: "1",
  pageStyle: { ...DEFAULT_PAGE_STYLE, width: "600px", height: "400px" },
  textStyle: DEFAULT_PREVIEW_TEXT_STYLE, pageNumberConfig: DEFAULT_PAGE_NUMBER_CONFIG, pageChromeConfig: DEFAULT_PAGE_CHROME_CONFIG,
};

const area: PresenterHighlightPayload = { x: 0, y: 0, width: .2, height: .1, shape: "rectangle" };
const dispose: Array<() => void> = [];
afterEach(() => {
  dispose.splice(0).forEach(cleanup => cleanup());
  vi.restoreAllMocks();
});

function mount(audience = false, fit: "page" | "width" = "page") {
  const host = document.createElement("div");
  host.style.cssText = "width:600px;height:240px";
  document.body.append(host);
  const root = createRoot(host);
  dispose.push(() => {
    flushSync(() => root.unmount());
    host.remove();
  });
  const show = (highlight: PresenterHighlightPayload | null, {
    draft = null as PresenterHighlightPayload | null, laser = false, durationMs = 0, margin = 20, page = paper,
    respectReducedMotion = false,
  } = {}) => flushSync(() => root.render(
    <PresenterEffects audience={audience} highlight={highlight} draft={draft}
      settings={{ shape: "rectangle", darkness: 65, durationMs, margin, respectReducedMotion }}
      laser={laser ? { x: .1, y: .05, size: 14, color: "#ff3030" } : null}>
      <PresenterPageView page={page} fit={fit} />
    </PresenterEffects>,
  ));
  show(null);
  const get = (selector: string) => host.querySelector<HTMLElement>(selector)!;
  const bounds = (selector: string) => get(selector).getBoundingClientRect();
  const centered = (selector: string) => {
    const view = host.getBoundingClientRect();
    const target = bounds(selector);
    expect(target.left + target.width / 2).toBeCloseTo(view.left + view.width / 2, 1);
    expect(target.top + target.height / 2).toBeCloseTo(view.top + view.height / 2, 1);
  };
  return { host, show, bounds, centered, get, page: get(".preview-section__page-scale") };
}

test("corner selections keep the chosen area centered and leave the configured margin on the limiting axis", async () => {
  const { show, host, centered, bounds, get } = mount();
  for (const x of [0, .8]) {
    for (const y of [0, .9]) {
      show({ ...area, x, y });
      centered(".presenter-selection");
      expect(bounds(".presenter-selection").width).toBeCloseTo(480);
      expect(bounds(".presenter-selection").height).toBeCloseTo(160);
      expect(get(".presenter-dimmer").getAttribute("opacity")).toBe("0.65");
      expect(getComputedStyle(get(".presenter-zoom-hint")).visibility).toBe("visible");
    }
  }
  host.style.width = "180px";
  host.style.height = "500px";
  await vi.waitFor(() => {
    centered(".presenter-selection");
    expect(bounds(".presenter-selection").width).toBeCloseTo(144);
  });
  show({ ...area, x: .8, y: .9 }, { margin: 0 });
  expect(bounds(".presenter-selection").width).toBeCloseTo(180);
});

test("draft and projected masks use distinct SVG references and circular or elliptical cutouts", () => {
  const local = mount();
  const output = mount(true);
  local.show(null, { draft: area });
  expect(local.page.style.transform).toBe("");
  expect(getComputedStyle(local.get(".presenter-dimmer")).display).toBe("none");
  expect(local.bounds(".presenter-selection").width).toBeCloseTo(72);
  output.show({ ...area, shape: "circle" });
  expect(output.bounds(".presenter-selection").height).toBeCloseTo(192);
  expect(output.bounds(".presenter-selection").width).toBeCloseTo(192);
  expect(output.get("mask rect[fill=black]").getAttribute("rx")).toBe("96");
  expect(output.host.querySelector(".presenter-zoom-hint")).toBeNull();
  expect(local.get("mask").id).not.toBe(output.get("mask").id);
  output.show({ ...area, shape: "ellipse" });
  expect(output.get(".presenter-selection").getAttribute("rx")).toBe("240");
  expect(output.get(".presenter-selection").getAttribute("ry")).toBe("80");
  output.centered(".presenter-selection");
});

test("a width-fitted page keeps media, scroll and a screen-sized pointer through zoom and edit", async () => {
  const { show, get, host, centered, bounds } = mount(false, "width");
  const viewport = get(".preview-section__body");
  const video = get("video");
  viewport.scrollTop = 95;
  show(area, { laser: true });
  centered(".presenter-laser");
  expect(bounds(".presenter-laser").width).toBeCloseTo(14);
  expect(getComputedStyle(viewport).overflowY).toBe("hidden");
  viewport.scrollTop = 35;
  await vi.waitFor(() => expect(viewport.scrollTop).toBe(95));
  const page = { ...paper, html: paper.html + "<p>edit</p>" };
  show({ ...area }, { page, laser: true });
  centered(".presenter-laser");
  expect(get("video")).toBe(video);
  show(null, { page });
  expect(host.querySelector(".presenter-laser")).toBeNull();
  expect(viewport.scrollTop).toBe(95);
  expect(get("video")).toBe(video);
  expect(getComputedStyle(viewport).overflowY).toBe("auto");
});

test("panning damps jitter, preserves the fixed mask and settles without overshoot", () => {
  const { show, page, get, bounds } = mount();
  const start = { ...area, shape: "ellipse" as const, x: .4, y: .45 };
  show(start);
  const mask = bounds(".presenter-selection");
  const before = page.getBoundingClientRect();
  const video = get("video");
  let time = 100;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  const raf = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(1);
  const step = (ms: number) => {
    time += ms;
    raf.mock.lastCall![0](time);
    const paper = page.getBoundingClientRect();
    expect(paper.width).toBeCloseTo(before.width, 2);
    expect(get(".presenter-effects").dataset.phase).toBe("zoomed");
    expect(bounds(".presenter-selection").toJSON()).toEqual(mask.toJSON());
    expect(get("video")).toBe(video);
    return paper.left - before.left;
  };
  const drag = (pixels: number) => show({ ...start, x: start.x - pixels / before.width }, { durationMs: 450 });
  drag(100);
  const first = step(28);
  expect(first).toBeGreaterThan(20);
  expect(first).toBeLessThan(35);
  const second = step(28);
  expect(second).toBeGreaterThan(first);
  expect(second).toBeLessThan(70);
  expect(step(350)).toBeCloseTo(100, 2);
  // An alternating high-frequency input must not shake the sheet by the
  // full displacement, even after the mouse deadband has been exceeded.
  for (let i = 0; i < 20; i++) {
    drag(i % 2 ? 96 : 104);
    expect(Math.abs(step(8) - 100)).toBeLessThan(1);
  }
  drag(100);
  expect(step(350)).toBeCloseTo(100, 2);
  drag(150);
  step(25);
  const partial = page.getBoundingClientRect();
  show(null, { durationMs: 450 });
  expect(page.getBoundingClientRect().left).toBeCloseTo(partial.left, 1);
  expect(get(".presenter-effects").dataset.phase).toBe("returning");
});

test("dock resize retargets a running zoom without replacing or restarting the animation", async () => {
  const { show, page, host, bounds, centered } = mount();
  show(area, { durationMs: 1000 });
  const animation = page.getAnimations()[0];
  animation.pause();
  animation.currentTime = 999;
  host.style.width = "250px";
  host.style.height = "500px";
  await vi.waitFor(() => {
    expect(bounds(".presenter-selection").width).toBeCloseTo(200, 1);
    centered(".presenter-selection");
  });
  expect(page.getAnimations()[0]).toBe(animation);
  expect(animation.currentTime).toBeCloseTo(999);
});

test("the paper and dimmer ease together in both directions on both screens", async () => {
  const media = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation(query => query.includes("prefers-reduced-motion") ? media("all") : media(query));
  for (const audience of [false, true]) {
    const { show, page, get } = mount(audience);
    const before = page.getBoundingClientRect();
    // The 20%-wide selection occupies 80% of a 600px viewport at rest.
    const targetWidth = 480 / area.width;
    const mask = get(".presenter-highlight-mask");
    for (const entering of [true, false]) {
      show(entering ? area : null, { durationMs: 450 });
      const motion = page.getAnimations()[0];
      const fade = mask.getAnimations()[0];
      for (const animation of [motion, fade]) {
        animation.pause();
        animation.currentTime = 450 / 4;
      }
      // cubic-bezier(0.22, 1, 0.36, 1) travels 76.49% in the first quarter.
      const expected = entering ? .7649 : 1 - .7649;
      const now = page.getBoundingClientRect();
      expect((now.width - before.width) / (targetWidth - before.width)).toBeCloseTo(expected, 3);
      const initialCenter = before.left + before.width * area.width / 2;
      const targetCenter = before.left + before.width / 2;
      const center = now.left + now.width * area.width / 2;
      expect((center - initialCenter) / (targetCenter - initialCenter)).toBeCloseTo(expected, 3);
      expect(Number(getComputedStyle(mask).opacity)).toBeCloseTo(expected, 3);
      motion.finish();
      await vi.waitFor(() => expect(get(".presenter-effects").dataset.phase).toBe(entering ? "zoomed" : "idle"));
    }
  }
});

test("interrupting an eased transform returns from its current position", async () => {
  const { show, page, get } = mount();
  const initial = page.getBoundingClientRect().width;
  show(area, { durationMs: 450 });
  const animation = page.getAnimations()[0];
  animation.pause();
  animation.currentTime = 100;
  const partial = page.getBoundingClientRect().width;
  expect(partial).toBeGreaterThan(initial);
  show(null, { durationMs: 450 });
  const reverse = page.getAnimations()[0];
  expect(reverse).not.toBe(animation);
  expect(page.getBoundingClientRect().width).toBeCloseTo(partial, 1);
  reverse.finish();
  await vi.waitFor(() => expect(get(".presenter-effects").dataset.phase).toBe("idle"));
  expect(page.getBoundingClientRect().width).toBeCloseTo(initial);
});

test("OS motion reduction only disables zoom when opted in, while 0 ms always skips it", () => {
  const media = window.matchMedia.bind(window);
  let reduced = true;
  vi.spyOn(window, "matchMedia").mockImplementation(query =>
    query.includes("prefers-reduced-motion") ? media(reduced ? "all" : "not all") : media(query));
  const { show, page, get } = mount();
  for (const [respectReducedMotion, durationMs] of [[true, 450], [true, 0], [false, 0]] as const) {
    show(area, { durationMs, respectReducedMotion });
    expect(get(".presenter-effects").dataset.phase).toBe("zoomed");
    expect(page.getAnimations()).toHaveLength(0);
    show(null, { durationMs, respectReducedMotion });
    expect(get(".presenter-effects").dataset.phase).toBe("idle");
  }
  reduced = false;
  show(area, { durationMs: 875, respectReducedMotion: true });
  expect(page.getAnimations()[0].effect!.getTiming().duration).toBe(875);
});
