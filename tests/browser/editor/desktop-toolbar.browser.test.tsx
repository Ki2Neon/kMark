import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import { setUiLanguage, t } from "../../../src/i18n";

let dispose = () => {};
afterEach(() => { dispose(); setUiLanguage("ja"); });

async function mount() {
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<App />));
  await vi.waitFor(() => expect(host.querySelectorAll('.kmark-tools [role="switch"]')).toHaveLength(3), { timeout: 10000 });
  const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
  const switches = [...toolbar.querySelectorAll<HTMLButtonElement>('[role="switch"]')];
  const states = () => switches.map(b => b.getAttribute("aria-checked") === "true");
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  view.focus();
  return { host, toolbar, switches, states, view };
}

test("the toolbar setting hides only Markdown actions without replacing the editor", async () => {
  setUiLanguage("ja");
  const { host, toolbar, view } = await mount();
  const buttons = () => toolbar.querySelectorAll(".kmark-tools__markdown button");
  expect(buttons()).toHaveLength(13);
  expect([...buttons()].slice(-4).map(button => button.getAttribute("aria-label")))
    .toEqual(["表", "画像", "動画", "3D モデル"]);
  await userEvent.click(toolbar.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
  await userEvent.click(host.querySelector<HTMLButtonElement>('[data-menu-tab="settings"]')!);
  const toggle = () => host.querySelector<HTMLInputElement>('input[aria-label="Markdownの装飾を表示"]')!;
  await vi.waitFor(() => expect(toggle().checked).toBe(true));
  await userEvent.click(toggle().closest("label")!);
  await vi.waitFor(() => expect(buttons()).toHaveLength(0));
  expect(toolbar.querySelector('button[aria-label="太字"]')).toBeTruthy();
  expect(toolbar.querySelector('button[aria-label="挿入"]')).toBeTruthy();
  await userEvent.click(toggle().closest("label")!);
  await vi.waitFor(() => expect(buttons()).toHaveLength(13));
  expect(EditorView.findFromDOM(host.querySelector(".cm-content")!)).toBe(view);
});

test("preview switches share settings with the sidebar and keyboard even while preview is hidden", async () => {
  const { host, toolbar, switches, states, view } = await mount();
  const [visible, paper, colors] = switches;
  const original = states();
  const initialDocument = view.state.doc;
  const selection = view.state.selection;
  expect(visible.title).toContain("F8");
  expect(paper.title).toContain("Shift+F8");
  expect(colors.title).toContain("F2 → T");
  if (original[0]) await userEvent.click(visible);
  await vi.waitFor(() => expect(host.querySelector(".section--preview")).toBeNull());
  await userEvent.click(paper);
  await userEvent.click(colors);
  await vi.waitFor(() => expect(states()).toEqual([false, !original[1], !original[2]]));
  expect(view.hasFocus).toBe(true);
  await userEvent.keyboard("{F8}");
  await vi.waitFor(() => {
    expect(host.querySelector(".section--preview")).not.toBeNull();
    expect(!!host.querySelector(".preview-section__body--a4")).toBe(!original[1]);
    expect(document.documentElement.dataset.previewColors).toBe(original[2] ? "fixed" : "app");
  });
  await userEvent.click(toolbar.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
  await vi.waitFor(() => expect(host.querySelector('.editor-shell__sidebar[aria-modal="true"]')).not.toBeNull());
  await userEvent.click(host.querySelector<HTMLButtonElement>('[data-menu-tab="settings"]')!);
  const inputs = switches.map(button =>
    host.querySelector<HTMLInputElement>(`.editor-shell__sidebar input[aria-label="${button.getAttribute("aria-label")}"]`)!);
  expect(inputs.map(input => input.checked)).toEqual(states());
  for (const input of inputs) {
    await userEvent.click(input.closest("label")!);
  }
  await vi.waitFor(() => expect(states()).toEqual([false, original[1], original[2]]));
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(host.querySelector(".editor-shell__sidebar")).toBeNull());
  view.focus();
  await userEvent.keyboard("{Shift>}{F8}{/Shift}{F2}t");
  await vi.waitFor(() => expect(states()).toEqual([false, !original[1], !original[2]]));
  await userEvent.keyboard("{Shift>}{F8}{/Shift}{F2}t");
  if (original[0]) await userEvent.keyboard("{F8}");
  await vi.waitFor(() => expect(states()).toEqual(original));
  expect(view.state.doc.eq(initialDocument)).toBe(true);
  expect(view.state.selection.eq(selection)).toBe(true);
});

test("all desktop controls stay visible in five languages and remain keyboard accessible in a short pane", async () => {
  const { host, toolbar, switches, states, view } = await mount();
  const shell = host.querySelector<HTMLElement>(".editor-shell")!;
  const grid = host.querySelector<HTMLElement>(".workspace-grid")!;
  const all = [...toolbar.querySelectorAll("button")];
  const original = states();
  for (const language of ["ja", "en", "zh", "ko", "vi"] as const) {
    setUiLanguage(language);
    await vi.waitFor(() => expect(switches[0].getAttribute("aria-label")).toBe(t("プレビューの表示を切り替え", language)));
    expect(switches.map(b => b.textContent)).toEqual([
      t(original[0] ? "表示" : "非表示"), t(original[1] ? "用紙" : "通常"), t(original[2] ? "アプリテーマ色" : "固定色"),
    ]);
    for (const width of [180, 210, 300, 440, 640, 780, 960, 1280, 1440]) {
      host.style.width = width + "px";
      expect(toolbar.offsetWidth).toBe(grid.clientWidth);
      expect(toolbar.getBoundingClientRect().bottom).toBeLessThanOrEqual(grid.getBoundingClientRect().top);
      expect(toolbar.scrollWidth).toBeLessThanOrEqual(toolbar.clientWidth);
      expect(toolbar.scrollHeight).toBeLessThanOrEqual(toolbar.clientHeight);
      expect(all.every(button => button.offsetWidth && button.offsetHeight)).toBe(true);
      if (width >= 1280) expect(all[0].offsetTop, language).toBe(switches[2].offsetTop);
      if (width >= 440) expect(new Set(switches.map(button => button.offsetTop)).size).toBe(1);
    }
  }
  host.style.width = "180px";
  shell.style.cssText = "height:160px;min-height:0";
  expect(toolbar.scrollHeight).toBeGreaterThan(toolbar.clientHeight);
  expect(host.querySelector<HTMLElement>(".kmark-editor-host")!.clientHeight).toBeGreaterThan(30);
  all[0].focus();
  await userEvent.keyboard("{ArrowDown}");
  expect((document.activeElement as HTMLElement).offsetTop).toBeGreaterThan(all[0].offsetTop);
  await userEvent.keyboard("{ArrowUp}");
  expect(document.activeElement).toBe(all[0]);
  await userEvent.keyboard("{End}");
  expect(document.activeElement).toBe(switches[2]);
  expect(toolbar.scrollTop).toBeGreaterThan(0);
  await userEvent.keyboard(" ");
  await vi.waitFor(() => expect(states()[2]).toBe(!original[2]));
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => expect(states()[2]).toBe(original[2]));
  view.focus();
  await userEvent.keyboard("{F2}f");
  await vi.waitFor(() => expect(document.querySelector(".kmark-format-panel")).not.toBeNull());
  const font = toolbar.querySelector<HTMLElement>(".kmark-tools__font_family")!.getBoundingClientRect();
  const bounds = toolbar.getBoundingClientRect();
  expect(font.top).toBeGreaterThanOrEqual(bounds.top);
  expect(font.bottom).toBeLessThanOrEqual(bounds.bottom);
});
