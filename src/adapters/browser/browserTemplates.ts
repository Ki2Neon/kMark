import type { TemplateActionPayload, TemplateResultPayload } from "../../contracts/generated";
import { invokeTauriCommand } from "../../infra/tauriCommand";
import { isTauri } from "../../runtime/runtime";
import { createTemplateLibrary } from "../../wasm/kmarkWeb";
import { t } from "../../i18n";

export type TemplateDocument = {
  content: string;
  fileName: string;
  filePath: string | null;
  handle?: FileSystemFileHandle;
};
export type TemplateSource = { sessionId: string; revision: number; content: string };
type DirectoryPicker = (options: { mode: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
type Catalog = { bytes: Uint8Array; version: string };
const dbName = "kmark-templates";
const archiveLimit = 256 * 1024 * 1024;

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("templates");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function read<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("templates").objectStore("templates").get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

// Compare-and-swap within one IndexedDB transaction covers independent tabs.
async function publish(values: Map<string, Blob | Catalog>, expected?: string) {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("templates", "readwrite");
      const store = tx.objectStore("templates");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error(t("テンプレートが変更されたため、開き直してください。")));
      if (expected === undefined) {
        values.forEach((value, key) => store.put(value, key));
      } else {
        const check = store.get("library");
        check.onsuccess = () => {
          if ((check.result?.version ?? "") !== expected) { tx.abort(); return; }
          values.forEach((value, key) => store.put(value, key));
        };
      }
    });
  } finally { db.close(); }
}

async function readRelative(root: FileSystemDirectoryHandle, name: string) {
  const parts = name.split("/");
  const file = parts.pop()!;
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part);
  return (await dir.getFileHandle(file)).getFile();
}

async function writeRelative(root: FileSystemDirectoryHandle, name: string, blob: Blob) {
  const parts = name.split("/");
  const file = parts.pop()!;
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
  const handle = await dir.getFileHandle(file, { create: true });
  const writable = await handle.createWritable();
  try { await writable.write(blob); await writable.close(); }
  catch (e) { await writable.abort().catch(() => {}); throw e; }
  return handle;
}

function download(bytes: Uint8Array, name: string) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([bytes.slice()], { type: "application/zip" }));
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function mediaType(name: string): string {
  const types: Record<string,string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", svg: "image/svg+xml",
    webp: "image/webp", webm: "video/webm", mp4: "video/mp4", ogg: "video/ogg", mov: "video/quicktime",
    glb: "model/gltf-binary", gltf: "model/gltf+json", obj: "model/obj", stl: "model/stl",
  };
  return types[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
}

const urls = new Map<string, Promise<string | null>>();
/** URLs are stable for the lifetime of a tab, including repeated video renders.
 * Only generated, document-local keys can resolve to browser-owned blobs. */
export async function resolveTemplateMedia(html: string) {
  if (!html.includes("assets-")) return html;
  const pattern = /(\s(?:src|poster|data-kmark-(?:video-source|video-poster|model-display-src))=")(assets-[a-f0-9]{32}\/[^"]+)"/gu;
  const replacements = new Map<string,string>();
  await Promise.all(Array.from(html.matchAll(pattern), async ([, , raw]) => {
    let key: string;
    try { key = decodeURIComponent(raw.split(/[?#]/u)[0].replace(/&amp;/gu, "&").split("/./").join("/")); }
    catch { return; }
    if (!urls.has(key)) urls.set(key, read<Blob>(key).then(blob => blob ? URL.createObjectURL(blob) : null).catch(() => null));
    const url = await urls.get(key);
    if (url) replacements.set(raw, url);
  }));
  return html.replace(pattern, (all, prefix, key) => replacements.has(key) ? prefix + replacements.get(key) + '"' : all);
}

export type TemplateResponse = TemplateResultPayload & { handle?: FileSystemFileHandle };

export async function templateAction(
  action: TemplateActionPayload, version: string, source?: TemplateSource, zip?: File, withAssets = false,
): Promise<TemplateResponse | null> {
  if (isTauri()) {
    return invokeTauriCommand<TemplateResultPayload | null>("template_action", {
      action, version, sessionId: source?.sessionId ?? null, revision: source?.revision ?? null,
    }, "テンプレートの処理に失敗しました。");
  }
  const pick = (window as Window & { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  const folder = "assets-" + crypto.randomUUID().replace(/-/gu, "");
  const applying = action.kind === "apply" && withAssets;
  const destination = applying && pick ? await pick.call(window, { mode: "readwrite" }) : null;
  if (zip && zip.size > archiveLimit) throw new Error(t("ZIPの上限は256 MiBです。"));
  const [catalog, input, lib] = await Promise.all([read<Catalog>("library"), zip?.arrayBuffer(), createTemplateLibrary()]);
  let root: FileSystemDirectoryHandle | undefined;
  try {
    const data = catalog?.bytes ?? new Uint8Array();
    const imported = input ? new Uint8Array(input) : new Uint8Array();
    let result: TemplateResponse;
    let total = 0;
    const provided = new Set<string>();
    while (true) {
      try {
        result = JSON.parse(lib.execute(data, version, JSON.stringify(action), imported, folder));
        break;
      } catch (error) {
        const missing = /^Missing asset: (.+)$/u.exec(String(error))?.[1];
        if (!missing || (action.kind !== "add" && action.kind !== "overwrite") || provided.has(missing)) throw error;
        provided.add(missing);
        let file = await read<Blob>(missing);
        if (!file && pick) {
          root ??= await pick.call(window, { mode: "read" });
          file = await readRelative(root, missing).catch(() => undefined);
        }
        if (!file) throw error;
        total += file.size;
        if (total > archiveLimit) throw new Error(t("ZIPの上限は256 MiBです。"));
        lib.supply(missing, new Uint8Array(await file.arrayBuffer()));
      }
    }
    const replacement = lib.take_library();
    if (replacement) await publish(new Map([["library", { bytes: replacement, version: result.version }]]), catalog?.version ?? "");
    const exported = lib.take_export();
    if (exported) download(exported, "templates.zip");
    if (action.kind === "apply" && withAssets && result.content !== null) {
      const entry = result.entries.find(e => e.id === action.id)!;
      const fallback = destination ? null : lib.document_zip(entry.name, folder);
      const files = new Map<string, Blob>();
      for (const path of entry.assets) {
        const bytes = lib.take_asset(path);
        if (!bytes) throw new Error("Missing asset: " + path);
        files.set(folder + "/" + path, new Blob([bytes.slice()], { type: mediaType(path) }));
      }
      if (destination) {
        let filename = entry.name + ".md";
        if (!action.insert) {
          for (let i = 2; ; i++) {
            try { await destination.getFileHandle(filename); }
            catch (error) {
              if (error instanceof DOMException && error.name === "NotFoundError") break;
              throw error;
            }
            filename = entry.name + " (" + i + ").md";
          }
        }
        for (const [path, blob] of files) await writeRelative(destination, path, blob);
        if (!action.insert) result.handle = await writeRelative(destination, filename, new Blob([result.content]));
      } else {
        download(fallback!, entry.name + ".zip");
      }
      await publish(files);
    }
    return result;
  } finally { lib.free(); }
}
