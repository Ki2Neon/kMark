import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import { loadDesktopLayoutPreferences, persistDesktopLayoutPreferences } from "../../../src/infra/editorLayout";

let sandbox: FileSystemDirectoryHandle;
let dispose = () => {};

beforeEach(async () => {
  // Browser test files can share a single origin. Use real OPFS slots in a private directory.
  const storage = await navigator.storage.getDirectory();
  sandbox = await storage.getDirectoryHandle("split-test-" + crypto.randomUUID(), { create: true });
  vi.spyOn(navigator.storage, "getDirectory").mockResolvedValue(sandbox);
});

afterEach(async () => {
  dispose();
  vi.restoreAllMocks();
  const storage = await navigator.storage.getDirectory();
  // Chromium can still hold an OPFS writer after unmount. Only retry a busy directory.
  await vi.waitUntil(async () => {
    try {
      await storage.removeEntry(sandbox.name, { recursive: true });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "NoModificationAllowedError") return false;
      throw error;
    }
  }, { timeout: 5_000 });
});

const wait = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 10000 });
const savedWidth = async () => (await loadDesktopLayoutPreferences()).desktopPreviewWidthPx;

async function mount(width: number) {
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const resize = (px: number) => { host.style.width = px + "px"; };
  resize(width);
  const root = createRoot(host);
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<App />));
  const grid = () => host.querySelector<HTMLElement>(".workspace-grid")!;
  const divider = () => host.querySelector<HTMLElement>(".workspace-grid__divider")!;
  const edit = () => host.querySelector<HTMLElement>(".workspace-grid__panel--edit")!;
  const preview = () => host.querySelector<HTMLElement>(".workspace-grid__panel--preview")!;
  const widths = () => [edit().offsetWidth, preview().offsetWidth];
  await wait(() => expect(host.querySelector<HTMLElement>(".editor-shell")?.style
    .getPropertyValue("--desktop-preview-width")).toMatch(/^\d+px$/));
  return { host, grid, divider, edit, resize, widths };
}

test("legacy edit ratio seeds one fixed preview width across resizes, hiding and mobile layout", async () => {
  const directory = await sandbox.getDirectoryHandle("kmark-state", { create: true });
  const legacy = await directory.getFileHandle("desktop-layout-preferences.json", { create: true });
  const writer = await legacy.createWritable();
  await writer.write(JSON.stringify({ desktopSplitRatio: 60 }));
  await writer.close();

  const { host, grid, resize, widths, edit, divider } = await mount(1008);
  expect(widths()).toEqual([600, 400]);
  resize(1208);
  expect(widths()).toEqual([800, 400]);
  await wait(() => expect(divider().getAttribute("aria-valuenow")).toBe("67"));
  resize(558);
  expect(widths()).toEqual([180, 370]);
  resize(300);
  expect(widths()).toEqual([180, 180]);
  expect(grid().scrollWidth).toBe(368);
  grid().scrollLeft = 68;
  expect(grid().scrollLeft).toBe(68);
  resize(1108);
  expect(widths()).toEqual([700, 400]);

  await userEvent.keyboard("{F8}");
  await wait(() => expect(divider()).toBeNull());
  resize(908);
  expect(edit().offsetWidth).toBe(908);
  await userEvent.keyboard("{F8}");
  await wait(() => expect(widths()).toEqual([500, 400]));
  await userEvent.keyboard("{F2}v");
  await wait(() => expect(host.querySelector(".editor-shell--mobile")).not.toBeNull());
  resize(1008);
  await userEvent.keyboard("{F2}v");
  await wait(() => expect(widths()).toEqual([600, 400]));
  expect(await savedWidth()).toBeNull();
});

test("opening a narrow window preserves a wider saved preference until the user moves the divider", async () => {
  await persistDesktopLayoutPreferences({ desktopSplitRatio: 30, desktopPreviewWidthPx: 840 });
  const { divider, resize, widths } = await mount(408);
  expect(widths()).toEqual([180, 220]);
  divider().focus();
  await userEvent.keyboard("{ArrowLeft}");
  resize(1208);
  expect(widths()).toEqual([360, 840]);
  expect(await savedWidth()).toBe(840);
  resize(408);
  await userEvent.keyboard("{ArrowRight}");
  expect(widths()).toEqual([200, 200]);
  await wait(async () => expect(await savedWidth()).toBe(200));
  resize(1208);
  expect(widths()).toEqual([1000, 200]);
});

test("the shared toolbar stays above both panes and the live separator at every split", async () => {
  const { host, grid, divider, edit, resize, widths } = await mount(1108);
  await wait(() => expect(host.querySelector(".kmark-tools")).toBeTruthy());
  const toolbar = host.querySelector<HTMLElement>(".kmark-tools")!;
  for (const width of [1108, 768, 408]) {
    resize(width);
    divider().focus();
    for (const key of ["Home", "End", "ArrowLeft"]) {
      await userEvent.keyboard(`{${key}}`);
      const bar = toolbar.getBoundingClientRect();
      const split = divider().getBoundingClientRect();
      const preview = host.querySelector(".workspace-grid__panel--preview")!.getBoundingClientRect();
      expect(bar.width).toBe(grid().clientWidth);
      expect(bar.bottom).toBeLessThanOrEqual(split.top);
      expect(edit().getBoundingClientRect().top).toBe(split.top);
      expect(preview.top).toBe(split.top);
      expect(document.elementFromPoint(split.left + 4, bar.bottom - 2)?.closest(".kmark-tools")).toBe(toolbar);
      expect(document.elementFromPoint(split.left + 4, split.top + 4)).toBe(divider());
    }
    // Wait for the last queued keyboard save before resizing or removing the test directory.
    await wait(async () => expect(await savedWidth()).toBe(widths()[1]));
  }
});

test("only separator gestures save pixels and new windows inherit them", async () => {
  const { divider, edit, resize, widths } = await mount(1008);
  expect(widths()).toEqual([500, 500]);
  await userEvent.dragAndDrop(divider(), edit(), {
    sourcePosition: { x: 4, y: 120 },
    targetPosition: { x: 454, y: 120 },
  });
  await wait(() => expect(widths()).toEqual([450, 550]));
  await wait(async () => expect(await savedWidth()).toBe(550));
  resize(608);
  expect(widths()).toEqual([180, 420]);
  await userEvent.click(divider());
  resize(1008);
  expect(widths()).toEqual([450, 550]);
  divider().focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(widths()).toEqual([500, 500]);
  await userEvent.keyboard("{ArrowLeft}");
  expect(widths()).toEqual([450, 550]);
  await userEvent.keyboard("{Home}");
  expect(widths()).toEqual([180, 820]);
  await userEvent.keyboard("{End}");
  expect(widths()).toEqual([820, 180]);
  await userEvent.dblClick(divider());
  expect(widths()).toEqual([500, 500]);
  await wait(async () => expect(await savedWidth()).toBe(500));

  // Simulate another window changing the saved default, including its cross-tab notification.
  await persistDesktopLayoutPreferences({ desktopSplitRatio: 64, desktopPreviewWidthPx: 360 });
  const channel = new BroadcastChannel("kmark:state:desktop-layout-preferences.json");
  channel.postMessage({ type: "updated" });
  channel.close();
  resize(1208);
  await wait(() => expect(divider().getAttribute("aria-valuenow")).toBe("58"));
  expect(widths()).toEqual([700, 500]);
  dispose();
  const next = await mount(1108);
  expect(next.widths()).toEqual([740, 360]);
});
