import type { RecentFilePayload } from "../../contracts/generated";
import { invokeTauriCommand } from "../../infra/tauriCommand";
export { openMarkdownDocumentFolder } from "../../infra/fileTransfer";

export function searchRecentFiles(query: string): Promise<readonly RecentFilePayload[]> {
  return invokeTauriCommand("get_recent_files", { query }, "最近開いたファイルの読込に失敗しました。");
}

/** Null means that reading the file requires an explicit open confirmation. */
export function previewLibraryDocument(path: string): Promise<string | null> {
  return invokeTauriCommand("preview_library_document", { path }, "プレビューを表示できません。");
}
