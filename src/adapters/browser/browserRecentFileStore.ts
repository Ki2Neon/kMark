import { type RecentFileStore } from "../../application/editorSession/editorSessionPorts";
import { recordRecentFile } from "../../infra/recentFiles";

export function createBrowserRecentFileStore(): RecentFileStore {
  return {
    record: recordRecentFile,
  };
}
