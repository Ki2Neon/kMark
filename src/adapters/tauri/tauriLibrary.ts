import type { RecentFileLimitPayload, RecentFilePayload } from "../../contracts/generated";
import { invokeTauriCommand, listenTauriEvent } from "../../infra/tauriCommand";
export { openMarkdownDocumentFolder } from "../../infra/fileTransfer";

export function searchRecentFiles(query: string): Promise<readonly RecentFilePayload[]> {
  return invokeTauriCommand("get_recent_files", { query }, "ファイル履歴の読込に失敗しました。");
}

export function getRecentFileLimit(): Promise<RecentFileLimitPayload> {
  return invokeTauriCommand("get_recent_file_limit", {}, "ファイル履歴の読込に失敗しました。");
}

export function setRecentFileLimit(limit: number): Promise<RecentFileLimitPayload> {
  return invokeTauriCommand("set_recent_file_limit", { limit }, "ファイル履歴の保存に失敗しました。");
}

/** Tauri events cover sibling windows. Refocus also picks up other processes. */
export function observeFileHistory(refresh: () => void) {
  let active = true;
  let stop: (() => void) | undefined;
  window.addEventListener("focus", refresh);
  void listenTauriEvent("recent-files-changed", refresh).then(dispose => {
    if (active) stop = dispose;
    else dispose();
  }).catch(() => {}).finally(() => { if (active) refresh(); });
  return () => {
    active = false;
    window.removeEventListener("focus", refresh);
    stop?.();
  };
}

/** Null means that reading the file requires an explicit open confirmation. */
export function previewLibraryDocument(path: string): Promise<string | null> {
  return invokeTauriCommand("preview_library_document", { path }, "プレビューを表示できません。");
}
