import { type RecentFile } from "../domain/recentFiles";
import { isTauri } from "../runtime/runtime";
import { parseJsonPayload, recordRecentFileWithWasm } from "../wasm/kmarkWeb";
import { invokeTauriCommand } from "./tauriCommand";
import { createWebJsonStateStore } from "./webStateStore";
import { normalizeRecentFilesState } from "./webStateNormalization";

const RECORD_RECENT_FILE_COMMAND = "record_recent_file";
const RECENT_FILES_FILE_NAME = "recent-files.json";
const RECENT_FILES_STORAGE_KEY = "kmark:state:recent-files:v1";

const recentFilesStore = createWebJsonStateStore<readonly RecentFile[]>({
  fileName: RECENT_FILES_FILE_NAME,
  storageKey: RECENT_FILES_STORAGE_KEY,
  normalize: normalizeRecentFilesState,
});

export async function recordRecentFile(recentFile: RecentFile): Promise<void> {
  if (isTauri()) {
    return invokeTauriCommand<void>(
      RECORD_RECENT_FILE_COMMAND,
      { recentFile },
      "ファイル履歴の保存に失敗しました。",
    );
  }

  await recentFilesStore.update(async current =>
    parseJsonPayload<RecentFile[]>(await recordRecentFileWithWasm(JSON.stringify(current), recentFile)));
}
