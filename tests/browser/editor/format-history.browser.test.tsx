import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { changeHistory, prepareHistoryItem } from "../../../src/adapters/browser/browserFormatHistory";
import { DesktopMarkdownInput } from "../../../src/ui/components/DesktopMarkdownInput";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";

let dispose: () => void;
let directory: FileSystemDirectoryHandle;
let storageRoot: FileSystemDirectoryHandle;
beforeAll(async () => { await initializeKmarkWeb(); });
beforeEach(async () => {
  // Use a real isolated origin-private file tree for the two recovery slots.
  storageRoot = await navigator.storage.getDirectory();
  directory = await storageRoot.getDirectoryHandle(crypto.randomUUID(), { create: true });
  vi.spyOn(navigator.storage, "getDirectory").mockResolvedValue(directory);
  dispose = () => {};
});
const load = () => changeHistory({ kind: "load" });
afterEach(async () => {
  dispose();
  await load();
  vi.restoreAllMocks();
  await storageRoot.removeEntry(directory.name, { recursive: true });
});

const button = (name: string) => document.querySelector<HTMLButtonElement>('button[aria-label="' + name + '"]')!;
const actions = () => [...document.querySelectorAll<HTMLButtonElement>(".kmark-history__apply")];
const open = async (count: number) => {
  flushSync(() => button("履歴").click());
  await vi.waitFor(() => expect(actions()).toHaveLength(count));
  return actions();
};

async function mount(content: string, mobile = false) {
  dispose();
  const host = document.createElement("div");
  host.className = "edit-section__editor";
  host.style.cssText = "height:440px;width:780px";
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
  };
  flushSync(() => root.render(<DesktopMarkdownInput
    document={{ key: crypto.randomUUID(), content }} appThemeId="vscode-dark" editFontId="Consolas"
    showMobileInputHelperBar={mobile} blurOnEscapeWhenSelectionEmpty={mobile}
    lineWrappingEnabled showLineNumbers multiCursorModifier="alt" onTransaction={() => {}}
  />));
  const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
  await vi.waitFor(() => expect(button("履歴")).toBeTruthy());
  const select = async (anchor: number, head: number) => {
    view.focus();
    view.dispatch({ selection: { anchor, head } });
    await new Promise(resolve => requestAnimationFrame(resolve));
  };
  return { select, source: () => view.state.doc.toString() };
}

test("replays committed settings across editors and removes individual or all entries from both generations", async () => {
  const original = await mount("private");
  await original.select(0, 7);
  button("太字").click();
  expect(original.source()).toBe("**private**");
  button("下線").click();
  button("元に戻す").click();
  const saved = await load();
  expect(saved).toHaveLength(2);
  expect(JSON.stringify(saved)).not.toContain("private");
  const next = await mount("other", true);
  await next.select(0, 5);
  const [, bold] = await open(2);
  expect(bold.textContent).toContain("font_weight");
  bold.click();
  await vi.waitFor(() => expect(next.source()).toBe("<!-- kmark { font_weight:bold -->other<!-- kmark } -->"));
  expect(await load()).toEqual([saved[1], saved[0]]);
  const [again] = await open(2);
  again.click();
  await vi.waitFor(() => expect(document.querySelector(".kmark-history")).toBeNull());
  expect(next.source()).toBe("<!-- kmark { font_weight:bold -->other<!-- kmark } -->");
  await open(2);
  document.querySelector<HTMLButtonElement>(".kmark-history li button:last-child")!.click();
  await vi.waitFor(() => expect(actions()).toHaveLength(1));
  expect(await load()).toEqual([saved[0]]);
  const clear = () => document.querySelector<HTMLButtonElement>(".kmark-history footer button:last-child")!;
  flushSync(() => clear().click());
  expect(clear().textContent).toBe("すべての履歴を削除");
  expect(await load()).toHaveLength(1);
  clear().click();
  await vi.waitFor(() => expect(actions()).toHaveLength(0));
  const state = await directory.getDirectoryHandle("kmark-state");
  for (const i of [0, 1]) {
    const file = await state.getFileHandle("format-history.slot-" + i + ".json");
    expect(JSON.parse(await (await file.getFile()).text()).payload).toEqual([]);
  }
  expect(next.source()).toBe("<!-- kmark { font_weight:bold -->other<!-- kmark } -->");
});

test("history restores placement and internal alignment together in one undo step", async () => {
  const values = { block_align: "center", block_valign: "bottom", align: "right", valign: "top" };
  const entry = { origin: null, item: { kind: "format", scope: "block", values } } as const;
  await changeHistory({ kind: "record", entry });
  expect(await load()).toEqual([entry]);
  const doc = await mount("Text");
  await doc.select(0, 4);
  const [action] = await open(1);
  action.click();
  await vi.waitFor(() => expect(doc.source()).toContain("block_valign:bottom"));
  const formatted = doc.source();
  for (const [key, value] of Object.entries(values)) expect(formatted).toContain(" " + key + ":" + value);
  button("元に戻す").click();
  expect(doc.source()).toBe("Text");
  await vi.waitFor(() => expect(button("やり直す").disabled).toBe(false));
  button("やり直す").click();
  expect(doc.source()).toBe(formatted);
});

test("insertion history reuses layout dimensions with the new selection only", async () => {
  const first = await mount("old1\n\nold2");
  await first.select(0, first.source().length);
  flushSync(() => button("挿入").click());
  const row = [...document.querySelectorAll<HTMLButtonElement>(".kmark-insert__menu button")]
    .find(b => b.textContent === "横並び")!;
  flushSync(() => row.click());
  const grid = document.querySelector('[role="grid"]')!;
  for (const key of ["ArrowDown", "ArrowRight", "ArrowRight", "Enter"]) {
    flushSync(() => grid.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
  }
  const saved = await load();
  expect(saved).toHaveLength(1);
  expect(JSON.stringify(saved)).not.toContain("old1");
  const firstText = first.source().replace(/old/gu, "new");
  const next = await mount("new1\n\nnew2");
  await next.select(0, next.source().length);
  const [action] = await open(1);
  expect(action.textContent).toContain("2 × 3");
  action.click();
  await vi.waitFor(() => expect(next.source()).toEqual(firstText));
  expect(await load()).toEqual(saved);
  button("元に戻す").click();
  expect(next.source()).toBe("new1\n\nnew2");
});

test("protected targets disable formatting and tables, while table insertion localizes placeholders", async () => {
  await changeHistory({ kind: "record", entry: { origin: null, item: {
    kind: "format", scope: "inline", values: { font_weight: "bold" },
  } } });
  await changeHistory({ kind: "record", entry: { origin: null, item: {
    kind: "insert", block: { kind: "table", rows: 3, columns: 2, label: "Column" }, values: { ratio: "1:2" },
  } } });
  const protectedDoc = await mount("```\ncode\n```");
  await protectedDoc.select(5, 7);
  for (const action of await open(2)) expect(action.disabled).toBe(true);
  const next = await mount("");
  const [table] = await open(2);
  table.click();
  await vi.waitFor(() => expect(next.source()).toContain("<!-- kmark ratio:1:2 -->\n| 列1 | 列2 |"));
});

test("remote media keeps options and URL, cancelled local references do not insert", async () => {
  const prompt = vi.spyOn(window, "prompt").mockReturnValue(null);
  const item = {
    kind: "insert", block: { kind: "media", media: "video", alt: "Example", path: "https://example.org/a.mp4?q=1" },
    values: { width: "50mm", video_poster: "https://example.org/a.png" },
  } as const;
  const prepared = await prepareHistoryItem({ item, origin: null }, null, () => true);
  expect(prepared?.item).toEqual(item);
  expect(prompt).not.toHaveBeenCalled();
  const local = { ...item, block: { ...item.block, path: "a.mp4" } };
  expect(await prepareHistoryItem({ item: local, origin: null }, null, () => true)).toBeNull();
  expect(prompt).toHaveBeenCalledOnce();
});
