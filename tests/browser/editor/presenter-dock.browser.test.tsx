import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../../src/App.css";
import {
  defaultDock, toggleDock, type PanelId, type PresenterDockPayload,
} from "../../../src/adapters/browser/presenterDock";
import { PresenterDock } from "../../../src/ui/components/PresenterDock";

let dispose = () => {};
afterEach(() => dispose());

function mount(initial = defaultDock()) {
  const host = document.body.appendChild(document.createElement("div"));
  host.style.cssText = "width: 1000px; height: 560px";
  const root = createRoot(host);
  let latest = initial;
  function TestDock() {
    const [layout, setLayout] = useState(initial);
    return <PresenterDock layout={layout}
      onChange={next => { latest = next; setLayout(next); }}
      panels={{ slides: "List", current: <video />, timer: "00:00", comments: "Speaker notes" }}
      labels={{ slides: "Slides", current: "Current", timer: "Timer", comments: "Comments" }} />;
  }
  flushSync(() => root.render(<TestDock />));
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  const panel = (id: PanelId) => host.querySelector<HTMLElement>('[data-panel="' + id + '"]')!;
  const tab = (id: PanelId) => host.querySelector<HTMLElement>('[data-dock-tab="' + id + '"] [role=tab]')!;
  const close = (id: PanelId) => host.querySelector<HTMLButtonElement>('[data-dock-tab="' + id + '"] .presenter-dock__close')!;
  const divider = () => host.querySelector<HTMLElement>("[role=separator]")!;
  const widths = () => [panel("slides").clientWidth, panel("current").clientWidth, panel("timer").clientWidth];
  return { host, panel, tab, close, divider, widths, layout: () => latest };
}

test("comments start below the current slide, retain their share and can be moved to another group", async () => {
  const { host, panel, close, layout } = mount();
  const comments = panel("comments");
  const current = panel("current");
  const media = host.querySelector("video");
  const height = () => comments.clientHeight;
  expect(comments.inert).toBe(false);
  expect(comments.offsetLeft).toBe(current.offsetLeft);
  expect(comments.clientWidth).toBe(current.clientWidth);
  expect(comments.offsetTop).toBeGreaterThan(current.offsetTop + current.clientHeight);
  const split = host.querySelector<HTMLElement>('[role=separator][aria-orientation="horizontal"]')!;
  expect(split.getAttribute("aria-valuenow")).toBe("75");
  const initial = height();
  split.focus();
  await userEvent.keyboard("{ArrowUp}");
  const resized = height();
  expect(resized).toBeGreaterThan(initial);
  await userEvent.click(close("comments"));
  expect(comments.inert).toBe(true);
  expect(current.clientHeight).toBe(panel("slides").clientHeight);
  const restored = toggleDock(layout(), "comments");
  expect(host.querySelector("video")).toBe(media);
  dispose();
  const next = mount(restored);
  expect(next.panel("comments").clientHeight).toBe(resized);
  await userEvent.dragAndDrop(next.tab("comments"), next.panel("timer"));
  expect(next.panel("comments").offsetLeft).toBe(next.panel("timer").offsetLeft);
  expect(next.panel("timer").inert).toBe(true);
  expect(next.panel("current").clientHeight).toBe(next.panel("slides").clientHeight);
});

test("docking, reordering and activating tabs keep the original media element mounted", async () => {
  const { host, panel, tab, close, layout } = mount();
  const media = host.querySelector("video");
  const tabs = () => Array.from(host.querySelectorAll<HTMLElement>("[data-dock-tab]"), el => el.dataset.dockTab);
  await userEvent.dragAndDrop(tab("timer"), panel("current"));
  expect(host.querySelectorAll("[role=tablist]")).toHaveLength(3);
  expect(panel("current").inert).toBe(true);
  expect(panel("timer").inert).toBe(false);
  await userEvent.click(tab("current"));
  expect(panel("current").inert).toBe(false);
  await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
  expect(tabs()).toEqual(["slides", "timer", "current", "comments"]);
  await userEvent.keyboard("{ArrowLeft}");
  expect(tab("timer").getAttribute("aria-selected")).toBe("true");
  await userEvent.click(close("timer"));
  await userEvent.click(close("slides"));
  expect(close("current").disabled).toBe(false);
  await userEvent.click(close("comments"));
  expect(close("current").disabled).toBe(true);
  expect(panel("current").clientWidth).toBe(1000);
  expect(host.querySelector("video")).toBe(media);
  expect(layout().hidden).toEqual(["timer", "slides", "comments"]);
  const restored = toggleDock(toggleDock(layout(), "slides"), "timer");
  dispose();
  const next = mount(restored);
  expect(next.tab("timer").getAttribute("aria-selected")).toBe("true");
  expect(next.panel("slides").clientWidth).toBeGreaterThan(128);
});

test("local and outer edges split the intended area and survive a JSON round trip", async () => {
  const { panel, tab, layout, host } = mount();
  await userEvent.dragAndDrop(tab("timer"), panel("current"), {
    targetPosition: { x: 160, y: panel("current").clientHeight - 32 },
  });
  expect(panel("timer").offsetLeft).toBe(panel("current").offsetLeft);
  expect(panel("timer").offsetTop).toBeGreaterThan(panel("current").offsetTop);
  expect(panel("timer").clientWidth).toBeLessThan(1000);
  await userEvent.dragAndDrop(tab("timer"), host, { targetPosition: { x: 500, y: 558 } });
  expect(panel("timer").clientWidth).toBe(1000);
  const divider = Array.from(host.querySelectorAll<HTMLElement>('[role=separator][aria-orientation="horizontal"]'))
    .find(item => item.clientWidth === host.clientWidth)!;
  const height = panel("timer").clientHeight;
  divider.focus();
  await userEvent.keyboard("{ArrowUp}");
  const changed = panel("timer").clientHeight;
  expect(changed).toBeGreaterThan(height);
  const restored: PresenterDockPayload = JSON.parse(JSON.stringify(layout()));
  dispose();
  const next = mount(restored);
  expect(next.panel("timer").clientHeight).toBe(changed);
  expect(next.panel("timer").clientWidth).toBe(1000);
  await userEvent.dragAndDrop(next.tab("timer"), next.panel("current"), {
    targetPosition: { x: 24, y: 120 },
  });
  expect(next.panel("timer").offsetLeft).toBeGreaterThan(next.panel("slides").offsetLeft);
  expect(next.panel("timer").offsetLeft).toBeLessThan(next.panel("current").offsetLeft);
  await userEvent.dragAndDrop(next.tab("timer"), next.panel("current"), {
    targetPosition: { x: next.panel("current").clientWidth - 24, y: 120 },
  });
  expect(next.panel("timer").offsetLeft).toBeGreaterThan(next.panel("current").offsetLeft);
});

test("dragging onto another tab inserts in order, with usable titles even at minimum width", async () => {
  const { host, panel, tab, layout } = mount();
  await userEvent.dragAndDrop(tab("timer"), tab("current"), { targetPosition: { x: 16, y: 16 } });
  expect(host.querySelectorAll("[role=tablist]")).toHaveLength(3);
  expect(tab("timer").parentElement?.nextElementSibling).toBe(tab("current").parentElement);
  await userEvent.dragAndDrop(tab("timer"), tab("current"), {
    targetPosition: { x: tab("current").clientWidth - 4, y: 16 },
  });
  expect(tab("current").parentElement?.nextElementSibling).toBe(tab("timer").parentElement);
  const saved = layout();
  host.style.width = "320px";
  await vi.waitFor(() => expect(panel("timer").clientWidth).toBe(216));
  for (const id of ["current", "timer"] as const) {
    expect(tab(id).querySelector("span")!.clientWidth).toBeGreaterThan(32);
  }
  expect(layout()).toBe(saved);
});

test("resize gestures commit proportions and temporarily narrow windows preserve the saved split", async () => {
  const { divider, widths, host, panel, layout } = mount();
  expect(widths()).toEqual([168, 642, 178]);
  await userEvent.dragAndDrop(divider(), panel("current"), {
    sourcePosition: { x: 3, y: 160 },
    targetPosition: { x: 80, y: 128 },
  });
  const resized = widths();
  expect(resized[0]).toBeGreaterThan(240);
  expect(resized[2]).toBe(178);
  const persisted = layout();
  host.style.width = "320px";
  await vi.waitFor(() => expect(widths()).toEqual([128, 128, 128]));
  divider().focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(layout()).toBe(persisted);
  host.style.width = "1000px";
  await vi.waitFor(() => expect(widths()).toEqual(resized));
  divider().focus();
  await userEvent.keyboard("{Home}");
  expect(widths()[0]).toBe(128);
  await userEvent.dblClick(divider());
  expect(widths()[0]).toBe(widths()[1]);
});

test("Escape cancels a drag without changing the preferred layout", async () => {
  const { host, panel, tab, layout } = mount();
  const original = layout();
  const escape = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
  host.addEventListener("gotpointercapture", escape, { once: true });
  await userEvent.dragAndDrop(tab("timer"), panel("current"));
  expect(layout()).toBe(original);
  expect(host.querySelector(".presenter-dock__drop")).toBeNull();
  expect(host.querySelectorAll("[role=tablist]")).toHaveLength(4);
});
