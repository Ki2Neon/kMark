import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import "../../../src/App.css";
import { defaultDock, defaultPresenterPreferences } from "../../../src/adapters/browser/presenterDock";
import { DEFAULT_PAGE_CHROME_CONFIG, DEFAULT_PAGE_NUMBER_CONFIG, DEFAULT_PAGE_STYLE, DEFAULT_PREVIEW_TEXT_STYLE } from "../../../src/domain/preview";
import { getUiLanguage, setUiLanguage } from "../../../src/i18n";
import { PresenterContents, type PresenterContentsProps } from "../../../src/ui/components/PresenterContents";
import { PresenterPageView } from "../../../src/ui/components/PresenterPages";

const original = getUiLanguage();
let dispose = () => {};
afterEach(() => { dispose(); setUiLanguage(original); });

function mount(count = 72) {
  setUiLanguage("ja");
  const host = document.body.appendChild(document.createElement("div"));
  host.style.cssText = "width:1130px;height:670px";
  const root = createRoot(host);
  dispose = () => { root.unmount(); host.remove(); };
  const dispatch = vi.fn(), project = vi.fn(), monitor = vi.fn();
  const pages = Array.from({ length: count }, (_, index) => ({
    html: "<p>Sheet " + (index + 1) + "</p>", anchor: index + 1,
    pageStyle: { ...DEFAULT_PAGE_STYLE, width: "320mm", height: "180mm" },
    textStyle: DEFAULT_PREVIEW_TEXT_STYLE, pageNumberConfig: DEFAULT_PAGE_NUMBER_CONFIG,
    pageChromeConfig: DEFAULT_PAGE_CHROME_CONFIG, pageNumberText: null, tocPageNumberText: "",
  }));
  let props: PresenterContentsProps = {
    title: "report.md", pages, current: null, comments: [], dispatch, onProject: project, onMonitor: monitor,
    busy: false, monitor: null, monitors: [{ index: 0, name: "Main monitor" }],
    preferences: { ...defaultPresenterPreferences(), duration: 600 },
    state: {
      anchors: pages.map(page => page.anchor), generation: 1, index: 0, projecting: false, highlight: null,
      timer: { mode: "up", duration: 600, elapsedMs: 0, startedAtMs: null, autoStart: false },
    },
    update: patch => render({ preferences: { ...props.preferences, ...patch } }),
  };
  function render(next: Partial<PresenterContentsProps> = {}) {
    props = { ...props, ...next };
    const page = props.pages[props.state.index];
    const current = page && <PresenterPageView page={page} fit={props.preferences.fit} />;
    flushSync(() => root.render(<PresenterContents {...props} current={current} />));
  }
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const menuItem = (label: string) =>
    Array.from(host.querySelectorAll<HTMLButtonElement>(".presenter-popup button")).find(item => item.textContent === label)!;
  const context = (selector: string) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2,
      clientX: innerWidth - 3, clientY: innerHeight - 3 });
    flushSync(() => { find(selector).dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    const rect = find(".presenter-popup").getBoundingClientRect();
    expect(rect.right).toBeLessThanOrEqual(innerWidth);
    expect(rect.bottom).toBeLessThanOrEqual(innerHeight);
  };
  render();
  const openSettings = async (label: string) => {
    context(".presenter-current .markdown-body");
    await userEvent.click(menuItem(label));
    expect(find(".presenter-popup")).toBeNull();
    return find<HTMLDialogElement>(".presenter-settings[open]");
  };
  const input = (name: string) => find<HTMLInputElement>('.presenter-settings input[name="' + name + '"]');
  const select = (name: string) => find<HTMLSelectElement>('.presenter-settings select[name="' + name + '"]');
  const save = () => find<HTMLButtonElement>('.presenter-settings [type="submit"]');
  return { host, render, ui: () => props, project, dispatch, monitor, find, menuItem, context,
    openSettings, input, select, save };
}

test("presenter selects physical slides, centers the active slot and mounts only visible thumbnails", async () => {
  const { find, host, ui, render, dispatch, menuItem, context } = mount();
  const mounted = () => host.querySelectorAll(".presenter-thumbnail").length;
  await vi.waitFor(() => expect(mounted()).toBeGreaterThan(1));
  expect(mounted()).toBeLessThan(15);
  const list = find(".presenter-slides");
  const first = find('[data-slide="0"]');
  expect(Math.abs(first.offsetTop + first.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)).toBeLessThan(2);
  expect(first.offsetHeight).toBeGreaterThan(find(".presenter-thumbnail").offsetHeight);
  await userEvent.click(find('[data-slide="1"]'));
  expect(dispatch).toHaveBeenLastCalledWith({ type: "select", index: 1 });
  await userEvent.click(find('[aria-label="次のページ"]'));
  expect(dispatch).toHaveBeenLastCalledWith({ type: "step", delta: 1 });
  render({ state: { ...ui().state, index: 43 } });
  const selected = find('[role="option"][aria-selected="true"]');
  expect(selected.textContent).toContain("Sheet 44");
  expect(Math.abs(selected.offsetTop + selected.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)).toBeLessThan(2);
  context(".presenter-slides");
  await userEvent.click(menuItem("横並び"));
  expect(ui().preferences.listLayout).toBe("horizontal");
  expect(Math.abs(selected.offsetLeft + selected.offsetWidth / 2 - list.scrollLeft - list.clientWidth / 2)).toBeLessThan(2);
  context(".presenter-slides");
  await userEvent.click(menuItem("ページ番号のみ"));
  expect(mounted()).toBe(0);
  context(".presenter-slides");
  await userEvent.click(menuItem("グリッド"));
  expect(ui().preferences.listLayout).toBe("grid");
  render({ state: { ...ui().state, index: 71 } });
  const last = find('[data-slide="71"]');
  expect(Math.abs(last.offsetTop + last.offsetHeight / 2 - list.scrollTop - list.clientHeight / 2)).toBeLessThan(2);
  context(".presenter-current .markdown-body");
  await userEvent.click(menuItem("横幅に合わせる"));
  expect(find(".presenter-page-view").dataset.fit).toBe("width");
});

test("view menu restores hidden panels and the initial layout without remounting the current page", async () => {
  const { find, menuItem, ui, project, monitor, render, host } = mount(2);
  const page = find(".presenter-page-view");
  const openView = () => userEvent.click(find(".presenter-tools button"));
  await openView();
  await userEvent.click(menuItem("現在スライド"));
  expect(ui().preferences.layout.hidden).toEqual(["current"]);
  await openView();
  expect(menuItem("現在スライド").getAttribute("aria-checked")).toBe("false");
  await userEvent.click(menuItem("配置を初期化"));
  expect(ui().preferences.layout).toEqual(defaultDock());
  expect(find(".presenter-page-view")).toBe(page);
  await userEvent.selectOptions(find<HTMLSelectElement>(".presenter-output select"), "Main monitor");
  expect(monitor).toHaveBeenCalledWith(0);
  await userEvent.click(find(".presenter-project"));
  expect(project).toHaveBeenCalledOnce();
  render({ state: { ...ui().state, projecting: true }, title: "a".repeat(128), monitors: null });
  expect(find(".presenter-project").getAttribute("aria-label")).toBe("プレゼン終了");
  expect(find(".presenter-output")).toBeNull();
  host.style.width = "480px";
  for (const lang of ["ja", "en", "zh", "ko", "vi"] as const) {
    flushSync(() => setUiLanguage(lang));
    expect(find(".presenter-tools").scrollWidth).toBeLessThanOrEqual(host.clientWidth);
  }
});

test("timer limits, keyboard dismissal and playback controls follow the active session", async () => {
  const { find, context, menuItem, ui, render, dispatch } = mount(1);
  const start = () => find<HTMLButtonElement>(".presenter-clock-actions button");
  expect(start().disabled).toBe(true);
  context(".presenter-clock");
  await userEvent.keyboard("{Escape}");
  expect(find(".presenter-popup")).toBeNull();
  await userEvent.click(find(".presenter-clock-mode"));
  await userEvent.click(menuItem("カウントダウン時間を設定…"));
  const input = find<HTMLInputElement>("dialog[open] input");
  const save = find<HTMLButtonElement>('dialog [type="submit"]');
  for (const value of ["00:00", "01:60", "1:60:00", "6000:00", "100:00:00"]) {
    await userEvent.fill(input, value);
    expect(save.disabled).toBe(true);
  }
  for (const value of ["99:59:59", "90:00", "00:01"]) {
    await userEvent.fill(input, value);
    expect(save.disabled).toBe(false);
  }
  await userEvent.fill(input, "01:02:03");
  await userEvent.keyboard("{Enter}");
  expect(ui().preferences).toMatchObject({ duration: 3723, mode: "down" });
  const timer = { ...ui().state.timer, duration: 3723, mode: "down" as const, elapsedMs: 1 };
  render({ state: { ...ui().state, projecting: true, timer } });
  expect(find('[role="timer"]').textContent).toBe("01:02:03");
  await userEvent.click(start());
  expect(dispatch).toHaveBeenLastCalledWith({ type: "start" });
  render({ state: { ...ui().state, timer: { ...timer, startedAtMs: 0 } } });
  await userEvent.click(start());
  expect(dispatch).toHaveBeenLastCalledWith({ type: "pause" });
  render({ state: { ...ui().state, timer: { ...timer, elapsedMs: 3723000 } } });
  expect(find('[role="timer"]').textContent).toBe("00:00");
  expect(start().disabled).toBe(true);
  await userEvent.click(find(".presenter-clock-actions button:last-child"));
  expect(dispatch).toHaveBeenLastCalledWith({ type: "reset" });
});

test("comments preserve source order and newlines without interpreting markup, and follow the current page", async () => {
  const { find, host, render, ui, menuItem } = mount(2);
  const panel = () => find(".presenter-comments");
  expect(panel().textContent).toBe("このページにコメントはありません");
  const comments = ["1.\n  indented", "<b>no markup</b>", "last"];
  render({ comments });
  const items = [...panel().querySelectorAll("p")];
  expect(items.map(node => node.textContent)).toEqual(comments);
  expect(panel().querySelector("b")).toBeNull();
  expect(getComputedStyle(items[0]).whiteSpace).toBe("pre-wrap");
  expect(getComputedStyle(items[1]).borderTopWidth).toBe("1px");
  render({ comments: ["long\n".repeat(128)] });
  panel().scrollTop = 65;
  expect(panel().scrollTop).toBe(65);
  render({ comments: ["next\n".repeat(128)], state: { ...ui().state, index: 1 } });
  expect(panel().scrollTop).toBe(0);
  expect(host.querySelector(".presenter-current")!.textContent).not.toContain("next");
  const openView = () => userEvent.click(find(".presenter-tools button"));
  await openView();
  await userEvent.click(menuItem("コメント"));
  expect(ui().preferences.layout.hidden).toEqual(["comments"]);
  await openView();
  expect(menuItem("コメント").getAttribute("aria-checked")).toBe("false");
  await userEvent.click(menuItem("配置を初期化"));
  expect(panel().clientHeight).toBeGreaterThan(0);
});

test("an active highlight locks slide selection and navigation until it is cleared", async () => {
  const { find, ui, render, dispatch } = mount(3);
  const prev = find<HTMLButtonElement>('[aria-label="前のページ"]');
  const next = find<HTMLButtonElement>('[aria-label="次のページ"]');
  const highlight = { x: .1, y: .1, width: .4, height: .6, shape: "circle" as const };
  render({ state: { ...ui().state, index: 1, highlight } });
  expect([prev.disabled, next.disabled]).toEqual([true, true]);
  expect(find(".presenter-slides").getAttribute("aria-disabled")).toBe("true");
  // Even a direct event bypassing Playwright's aria-disabled guard must do nothing.
  find('[data-slide="2"]').click();
  expect(dispatch).not.toHaveBeenCalled();
  render({ state: { ...ui().state, highlight: null } });
  expect([prev.disabled, next.disabled]).toEqual([false, false]);
  await userEvent.click(find('[data-slide="2"]'));
  expect(dispatch).toHaveBeenCalledWith({ type: "select", index: 2 });
});

test("zoom settings pair bounded values with sliders, restore defaults, and discard changes on Escape", async () => {
  const { find, ui, openSettings, input, select, save } = mount(1);
  const initial = ui().preferences;
  const open = () => openSettings("ズーム・ハイライト設定…");
  const dialog = await open();
  expect(dialog.dataset.settings).toBe("highlight");
  expect(input("respectReducedMotion").checked).toBe(false);
  await userEvent.click(input("respectReducedMotion"));
  const sliders = dialog.querySelectorAll<HTMLInputElement>('input[type="range"]');
  expect([...sliders].map(node => node.valueAsNumber)).toEqual([450, 65, 20]);
  for (const [name, invalid, limit] of [["durationMs", "2001", "2000"], ["darkness", "-1", "100"], ["margin", "81", "80"]]) {
    await userEvent.fill(input(name), invalid);
    expect(save().disabled).toBe(true);
    await userEvent.fill(input(name), limit);
    expect(save().disabled).toBe(false);
  }
  expect([...sliders].map(node => node.valueAsNumber)).toEqual([2000, 100, 80]);
  sliders[0].focus();
  await userEvent.keyboard("{Home}");
  expect(input("durationMs").value).toBe("0");
  await userEvent.selectOptions(select("shape"), "楕円");
  expect(ui().preferences).toEqual(initial);
  await userEvent.click(save());
  expect(ui().preferences).toEqual({ ...initial, highlight: {
    durationMs: 0, respectReducedMotion: true, darkness: 100, margin: 80, shape: "ellipse",
  } });
  const saved = ui().preferences;
  await open();
  expect(input("respectReducedMotion").checked).toBe(true);
  const restore = () => userEvent.click(find(".presenter-settings footer button:first-child"));
  await restore();
  expect(input("respectReducedMotion").checked).toBe(false);
  expect(input("margin").value).toBe("20");
  await userEvent.keyboard("{Escape}");
  expect(find("dialog")).toBeNull();
  expect(ui().preferences).toEqual(saved);
  await open();
  await restore();
  await userEvent.click(save());
  expect(ui().preferences).toEqual(initial);
});

test("laser settings validate HEX and diameter, showing the same glow as the slide", async () => {
  const { find, ui, openSettings, input, select, save } = mount(1);
  const initial = ui().preferences;
  const dialog = await openSettings("レーザーポインター設定…");
  expect(dialog.dataset.settings).toBe("laser");
  const picker = find<HTMLInputElement>('.presenter-settings [type="color"]');
  const dot = find(".presenter-laser-preview .presenter-laser-dot");
  expect(picker.value).toBe("#ff3030");
  expect(dot.offsetWidth).toBe(14);
  await userEvent.fill(input("color"), "#12XYZ9");
  expect(save().disabled).toBe(true);
  await userEvent.fill(input("color"), "00ba98");
  expect(save().disabled).toBe(false);
  expect(picker.value).toBe("#00ba98");
  expect(getComputedStyle(dot).boxShadow).toContain("rgb(0, 186, 152)");
  for (const invalid of ["3", "65", "", "12.5"]) {
    await userEvent.fill(input("size"), invalid);
    expect(save().disabled).toBe(true);
  }
  await userEvent.fill(input("size"), "64");
  expect(dot.offsetWidth).toBe(64);
  await userEvent.selectOptions(select("mode"), "押したときに切り替え");
  await userEvent.click(save());
  expect(ui().preferences).toEqual({ ...initial, laser: { color: "#00BA98", size: 64, mode: "toggle" } });
});

test("mouse bindings swap in pairs and only the saved permutation is published", async () => {
  const { find, ui, openSettings, select, save } = mount(1);
  const initial = ui().preferences;
  const open = () => openSettings("マウス操作設定…");
  const dialog = await open();
  expect(dialog.dataset.settings).toBe("bindings");
  const values = () => ["left", "middle", "right"].map(name => select(name).value);
  expect(values()).toEqual(["interact", "laser", "select"]);
  await userEvent.selectOptions(select("left"), "範囲選択");
  expect(values()).toEqual(["select", "laser", "interact"]);
  await userEvent.selectOptions(select("middle"), "通常インタラクション");
  expect(values()).toEqual(["select", "interact", "laser"]);
  expect(ui().preferences).toEqual(initial);
  await userEvent.click(save());
  expect(ui().preferences).toEqual({ ...initial, bindings: { left: "select", middle: "interact", right: "laser" } });
  await open();
  expect(values()).toEqual(["select", "interact", "laser"]);
  await userEvent.click(find(".presenter-settings footer button:first-child"));
  expect(values()).toEqual(["interact", "laser", "select"]);
  await userEvent.click(save());
  expect(ui().preferences).toEqual(initial);
});
