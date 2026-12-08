import {
  type MarkdownDocumentSaveSource,
  type SavedMarkdownDocument,
} from "../../application/editorSession/editorSessionPorts";
import {
  type MemoFilePayload,
  type SaveMemoDocumentRequestPayload,
  type SavedMarkdownDocumentPayload,
} from "../../contracts/generated";
import { invokeTauriCommand } from "../../infra/tauriCommand";

export type MemoFile = Readonly<MemoFilePayload>;

export function getStartupMemo(): Promise<MemoFile | null> {
  return invokeTauriCommand("get_startup_memo", {}, "起動時のメモを作成できませんでした。");
}

export function searchSavedMemos(query: string): Promise<readonly MemoFile[]> {
  return invokeTauriCommand("search_saved_memos", { query }, "保存したメモを検索できませんでした。");
}

export function isManagedMemoPath(path: string): Promise<boolean> {
  return invokeTauriCommand("is_managed_memo_path", { path }, "メモの保存先を確認できませんでした。");
}

export async function saveManagedMemo(source: MarkdownDocumentSaveSource): Promise<SavedMarkdownDocument> {
  const request: SaveMemoDocumentRequestPayload = {
    sessionId: source.sessionId,
    expectedRevision: source.revision,
    expectedDiskVersion: source.expectedDiskVersion ?? null,
    overwriteExpectedVersion: source.overwriteExpectedVersion ?? null,
  };
  const saved = await invokeTauriCommand<SavedMarkdownDocumentPayload>(
    "save_memo_document",
    { request },
    "メモの保存に失敗しました。",
  );
  return {
    ...saved,
    sessionRevision: source.revision,
  };
}
