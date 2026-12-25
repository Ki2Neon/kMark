import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import { resolveTemplateMedia, templateAction } from "../../../src/adapters/browser/browserTemplates";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { formatMarkdownTables } from "../../../src/adapters/browser/browserRustCore";
import { getSampleTemplates } from "../../../src/features/templates/samples";
import { getUiLanguage, setUiLanguage } from "../../../src/i18n";

const initialLanguage = getUiLanguage();
let database: string;
let unmount: (() => void) | undefined;
const wait = (assertion: () => void) => vi.waitFor(assertion, { timeout: 10_000 });
const load = async () => (await templateAction({ kind: "list" }, ""))!;

beforeEach(() => {
  // A Vitest browser origin can be shared between files. Only redirect the
  // template database name. All data, transactions and version checks are real.
  database = "kmark-template-test-" + crypto.randomUUID();
  const open = indexedDB.open.bind(indexedDB);
  vi.spyOn(indexedDB, "open").mockImplementation((name, version) =>
    open(name === "kmark-templates" ? database : name, version));
  setUiLanguage("ja");
});

afterEach(async () => {
  unmount?.();
  unmount = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setUiLanguage(initialLanguage);
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(database);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    // A read can finish before its transaction commits. Deletion completes
    // after the pending close, even if Chromium initially fires "blocked".
  });
});

function element<T extends HTMLElement = HTMLButtonElement>(selector: string): T {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error("Missing " + selector);
  return match;
}

const dialog = () => element<HTMLDialogElement>(".template-dialog[open]");
const editor = () => EditorView.findFromDOM(element<HTMLElement>("#root .cm-content"))!;
const content = () => editor().state.doc.toString();
const error = () => dialog().querySelector('[role="alert"]')?.textContent;
const title = () => dialog().querySelector(".template-preview-title strong")?.textContent;
const click = (name: string) => {
  const button = [...dialog().querySelectorAll("button")].find(b => b.textContent?.trim() === name);
  if (!button) throw new Error("Missing action " + name);
  return userEvent.click(button);
};

async function mount(text: string) {
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  unmount = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<App />));
  await wait(() => expect(editor()).toBeTruthy());
  replace(text);
  await wait(() => expect(element(".editor-shell__dirty-indicator").dataset.visible).toBe("true"));
}

function replace(text: string) {
  const view = editor();
  view.focus();
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } });
}

async function openLibrary(heading = false) {
  expect(document.querySelector('.kmark-tools [aria-label="テンプレート"]')).toBeNull();
  await userEvent.click(element(".kmark-tools__menu"));
  await wait(() => expect(element(".menu-library h2 button")).toBeTruthy());
  expect(document.querySelectorAll(".menu-library .menu-section__actions button")).toHaveLength(1);
  const entry = element(heading ? ".menu-library h2 button" : ".menu-library .menu-section__actions button");
  if (!heading) expect(entry.textContent).toBe("テンプレート");
  await userEvent.click(entry);
  await wait(() => {
    expect(error()).toBeUndefined();
    expect(dialog().getAttribute("aria-label")).toBe("ライブラリ");
    expect(dialog().querySelectorAll("[data-library-tab]")).toHaveLength(1);
    expect(element('[data-library-tab="templates"]').getAttribute("aria-pressed")).toBe("true");
    expect(element(".template-dialog nav button:last-child").textContent).toMatch(/\d+$/u);
  });
}

const userTab = () => userEvent.click(element(".template-dialog nav button:last-child"));
const close = () => userEvent.click(element(".template-dialog .library-close"));
const waitClosed = () => wait(() => expect(document.querySelector(".template-dialog")).toBeNull());

async function edit(action: string, name?: string) {
  await click(action);
  if (name) await userEvent.fill(element<HTMLInputElement>(".template-dialog form input"), name);
  await click("確定");
  await wait(() => {
    expect(error()).toBeUndefined();
    expect(dialog().querySelector("form")).toBeNull();
    if (name) expect(title()).toBe(name);
  });
}

test("add, duplicate, rename, overwrite and delete persist independently of the document", async () => {
  await mount("# First draft");
  await openLibrary(true);
  await userTab();
  await edit("＋ 現在の文書から追加", "原稿");
  await edit("複製", "控え");
  await edit("名称変更", "保管版");
  const initial = await load();
  expect(initial.entries.map(entry => entry.content)).toEqual(["# First draft", "# First draft"]);
  await close();
  await waitClosed();
  replace("# Revised draft");
  await openLibrary();
  await userTab();
  await click("保管版");
  await click("現在の文書で上書き");
  await click("取消");
  expect((await load()).version).toBe(initial.version);
  await edit("現在の文書で上書き");
  const updated = (await load()).entries;
  expect(updated.find(entry => entry.name === "保管版")?.content).toBe("# Revised draft");
  expect(updated.find(entry => entry.name === "原稿")?.content).toBe("# First draft");
  await click("削除");
  await click("取消");
  expect((await load()).entries).toHaveLength(2);
  await edit("削除");
  expect((await load()).entries).toMatchObject([{ name: "原稿", content: "# First draft" }]);
  expect(content()).toBe("# Revised draft");
});

test("sample copies remain editable, insertion is one undo step, and replacement requires confirmation", async () => {
  const sample = getSampleTemplates("ja").find(item => item.id === "invoice")!;
  await mount("keep this");
  editor().dispatch({ selection: { anchor: 0, head: 4 } });
  await openLibrary();
  expect(dialog().querySelectorAll(".template-list button")).toHaveLength(36);
  await userEvent.selectOptions(element<HTMLSelectElement>(".template-dialog select"), "経理");
  expect(dialog().querySelectorAll(".template-list button")).toHaveLength(3);
  await userEvent.fill(element<HTMLInputElement>('.template-dialog input[type="search"]'), "AC-26-034");
  expect(title()).toBe("請求書");
  expect(dialog().querySelectorAll(".template-list button")).toHaveLength(1);
  expect(dialog().querySelector("footer")!.textContent).not.toContain("削除");
  await click("Markdown");
  expect(element(".template-sheet pre").textContent).toBe(sample.content);
  await edit("複製", "見積用");
  expect((await load()).entries[0].content).toBe(sample.content);
  await click("挿入");
  await waitClosed();
  // The library retains the original source. Only the editable copy
  // should gain the same pipe spacing as explicit source formatting.
  const aligned = formatMarkdownTables(sample.content, { inferNumericAlignment: false }).text;
  expect(aligned).toContain("| -------------- | ---: | ------: | ------: |");
  expect(content()).toBe("keep\n" + aligned + " this");
  editor().focus();
  await userEvent.keyboard("{Control>}z{/Control}");
  await wait(() => expect(content()).toBe("keep this"));
  await openLibrary();
  await userTab();
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  await click("新規作成");
  expect(confirm).toHaveBeenCalledOnce();
  expect(content()).toBe("keep this");
  await click("新規作成");
  await waitClosed();
  await wait(() => expect(content()).toBe(aligned));
  expect(element(".editor-shell__dirty-indicator").dataset.visible).toBe("true");
});

test("inserting slides mid-line keeps surrounding text on the original paper and undoes in one step", async () => {
  await mount("beforeafter");
  editor().dispatch({ selection: { anchor: 6 } });
  await openLibrary();
  await userEvent.fill(element<HTMLInputElement>('.template-dialog input[type="search"]'), "16:9 営業");
  await click("挿入");
  await waitClosed();
  const result = await renderMarkdownPreview(content(), null, "a4");
  if (result.mode !== "a4") throw new Error("Expected paper view");
  expect(result.pages.map(p => p.pageStyle.width)).toEqual(["210mm", ...Array(5).fill("333mm"), "210mm"]);
  expect(result.pages[0].html).toContain("before");
  expect(result.pages[6].html).toContain("after");
  editor().focus();
  await userEvent.keyboard("{Control>}z{/Control}");
  await wait(() => expect(content()).toBe("beforeafter"));
});

test("samples show physical sheets, navigate slides and create the complete document without changing preview settings", async () => {
  await mount("draft");
  const originalMode = !!document.querySelector(".workspace-grid .preview-section__body--a4");
  await openLibrary();
  expect(element('.template-dialog [data-preview-mode="a4"]').getAttribute("aria-pressed")).toBe(String(originalMode));
  await click("通常");
  await wait(() => expect(element(".template-sheet .markdown-body")).toBeTruthy());
  await click("用紙");
  const search = element<HTMLInputElement>('.template-dialog input[type="search"]');
  await userEvent.fill(search, "スライド");
  expect(dialog().querySelectorAll(".template-list button")).toHaveLength(8);
  await userEvent.fill(search, "営業 16:9");
  expect(dialog().querySelectorAll(".template-list button")).toHaveLength(1);
  expect(element(".template-list small").textContent).toContain("16:9 · 横 · 5枚");
  const frames = () => dialog().querySelectorAll<HTMLElement>(".preview-section__page-frame");
  await wait(() => expect(frames()).toHaveLength(5));
  expect(frames()[0].style.getPropertyValue("--kmark-page-width")).toBe("333mm");
  expect(frames()[0].style.getPropertyValue("--kmark-page-height")).toBe("187mm");
  const next = element<HTMLButtonElement>('[aria-label="次の用紙"]');
  await userEvent.click(next);
  await wait(() => {
    expect(element(".template-page-controls span").textContent).toBe("2 / 5");
    const parent = element(".template-paper").getBoundingClientRect();
    const frame = frames()[1].getBoundingClientRect();
    expect(frame.top).toBeGreaterThanOrEqual(parent.top - 1);
    expect(frame.bottom).toBeLessThanOrEqual(parent.bottom + 1);
  });
  await click("幅に合わせる");
  expect(element(".template-paper").dataset.fit).toBe("width");
  await click("Markdown");
  const sample = getSampleTemplates("ja").find(item => item.id === "proposal")!;
  expect(element(".template-sheet pre").textContent).toBe(sample.content);
  await click("プレビュー");
  await wait(() => expect(frames()).toHaveLength(5));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  await click("新規作成");
  await waitClosed();
  const aligned = formatMarkdownTables(sample.content, { inferNumericAlignment: false }).text;
  expect(aligned).toContain("| -------- | ---: | ------: | ------: |");
  await wait(() => expect(content()).toBe(aligned));
  expect(!!document.querySelector(".workspace-grid .preview-section__body--a4")).toBe(originalMode);
});

test("the small shop card and A1 poster fit without horizontal or vertical clipping", async () => {
  await mount("draft");
  await openLibrary();
  await click("用紙");
  const search = element<HTMLInputElement>('.template-dialog input[type="search"]');
  for (const size of ["91×55", "A1"]) {
    await userEvent.fill(search, size);
    await wait(() => {
      const body = element(".template-paper [data-kmark-a4-pagination-ready=true]");
      const sheet = element(".template-paper .preview-section__page-frame");
      const actual = sheet.getBoundingClientRect();
      expect(sheet.style.getPropertyValue("--kmark-page-width")).toBe(size === "A1" ? "594mm" : "91mm");
      expect(actual.width).toBeLessThanOrEqual(body.clientWidth);
      expect(actual.height).toBeLessThanOrEqual(body.clientHeight);
      expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
      expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight + 1);
    });
  }
});

function captureDownloads() {
  const files: Promise<File>[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    const name = this.download;
    files.push(fetch(this.href).then(r => r.blob()).then(blob => new File([blob], name, { type: blob.type })));
  });
  return files;
}

function chooseArchive(file: File) {
  const picker = element<HTMLInputElement>('.template-dialog input[type="file"]');
  const transfer = new DataTransfer();
  transfer.items.add(file);
  picker.files = transfer.files;
  picker.dispatchEvent(new Event("change", { bubbles: true }));
}

test("selected ZIP round trip uses real WASM and preserves originals on collision or invalid input", async () => {
  await mount("Document A");
  await openLibrary();
  await userTab();
  await edit("＋ 現在の文書から追加", "選択");
  await edit("複製", "除外");
  await userEvent.click(element<HTMLInputElement>('[aria-label="書き出し対象 選択"]'));
  const downloads = captureDownloads();
  await click("選択をZIPに書き出す (1)");
  await wait(() => expect(downloads).toHaveLength(1));
  const zip = await downloads[0];
  expect(zip.name).toBe("templates.zip");
  expect(zip.type).toBe("application/zip");
  const bytes = new Uint8Array(await zip.arrayBuffer());
  expect([...bytes.slice(0, 4)]).toEqual([80, 75, 3, 4]);
  const names = new TextDecoder().decode(bytes);
  expect(names).toContain("選択/選択.md");
  expect(names).not.toContain("除外.md");
  const picker = vi.spyOn(element<HTMLInputElement>('.template-dialog input[type="file"]'), "click").mockImplementation(() => {});
  await click("ZIPを読み込む");
  expect(picker).toHaveBeenCalledOnce();
  chooseArchive(zip);
  await wait(() => expect(title()).toBe("選択 (2)"));
  const after = await load();
  expect(after.entries).toHaveLength(3);
  expect(after.entries.every(entry => entry.content === "Document A")).toBe(true);
  chooseArchive(new File(["broken archive"], "invalid.zip"));
  await wait(() => expect(error()).toBeTruthy());
  expect(await load()).toEqual(after);
  expect(content()).toBe("Document A");
});

test("export all includes the referenced image and a fresh import restores its exact bytes", async () => {
  const storage = await navigator.storage.getDirectory();
  const selected = await storage.getDirectoryHandle(database, { create: true });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="4" height="4"/></svg>';
  const markdown = "# Artwork\n\n![mark](mark.svg)";
  const picker = vi.fn(async () => selected);
  vi.stubGlobal("showDirectoryPicker", picker);
  const downloads = captureDownloads();
  try {
    const original = await selected.getFileHandle("mark.svg", { create: true });
    const writer = await original.createWritable();
    await writer.write(svg);
    await writer.close();
    const one = await templateAction({ kind: "add", name: "Artwork", content: markdown }, (await load()).version);
    expect(one?.entries[0].assets).toEqual(["mark.svg"]);
    expect(picker).toHaveBeenCalledWith({ mode: "read" });
    await selected.removeEntry("mark.svg");
    const two = await templateAction({ kind: "add", name: "Notes", content: "plain" }, one!.version);
    await templateAction({ kind: "export", ids: [] }, two!.version);
    const zip = await downloads[0];
    for (const entry of two!.entries) {
      await templateAction({ kind: "delete", id: entry.id }, (await load()).version);
    }
    const empty = await load();
    expect(empty.entries).toHaveLength(0);
    const imported = await templateAction({ kind: "import" }, empty.version, undefined, zip);
    expect(imported?.entries).toMatchObject([
      { name: "Artwork", content: markdown, assets: ["mark.svg"] },
      { name: "Notes", content: "plain", assets: [] },
    ]);
    const create = { kind: "apply" as const, id: imported!.entries[0].id, insert: false };
    const existing = await selected.getFileHandle("Artwork.md", { create: true });
    const first = await templateAction(create, imported!.version, undefined, undefined, true);
    expect(picker).toHaveBeenLastCalledWith({ mode: "readwrite" });
    expect(first?.handle?.name).toBe("Artwork (2).md");
    expect(await (await existing.getFile()).text()).toBe("");
    expect(await (await first!.handle!.getFile()).text()).toBe(first?.content);
    const folder = first!.content!.split("](")[1].split("/")[0];
    const output = await selected.getDirectoryHandle(folder);
    expect(await (await (await output.getFileHandle("mark.svg")).getFile()).text()).toBe(svg);

    vi.stubGlobal("showDirectoryPicker", undefined);
    const fallback = await templateAction(create, imported!.version, undefined, undefined, true);
    expect(fallback?.content).toMatch(/^# Artwork\n\n!\[mark\]\(assets-[a-f0-9]{32}\/mark\.svg\)$/u);
    expect(fallback?.content).not.toBe(first?.content);
    expect((await downloads[1]).name).toBe("Artwork.zip");
    const path = fallback!.content!.split("](")[1].slice(0, -1);
    const html = await resolveTemplateMedia(`<img src="${path}">`);
    expect(html).toContain('src="blob:');
    expect(await (await fetch(html.split('"')[1])).text()).toBe(svg);
    expect(picker).toHaveBeenCalledTimes(2);
  } finally {
    await storage.removeEntry(database, { recursive: true });
  }
});

test("a stale dialog cannot delete a renamed template from another tab", async () => {
  await mount("Keep this revision");
  await openLibrary();
  await userTab();
  await edit("＋ 現在の文書から追加", "Before");
  const before = await load();
  await click("削除");
  const updated = await templateAction({ kind: "rename", id: before.entries[0].id, name: "After" }, before.version);
  await click("確定");
  await wait(() => expect(error()).toBeTruthy());
  expect((await load()).entries).toEqual(updated!.entries);
  expect(content()).toBe("Keep this revision");
});
