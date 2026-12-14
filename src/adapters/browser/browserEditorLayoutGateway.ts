import { type DesktopWorkspaceSplitGateway } from "../../application/desktopWorkspaceSplit/desktopWorkspaceSplitPorts";
import { loadDesktopLayoutPreferences, persistDesktopLayoutPreferences } from "../../infra/editorLayout";

export function createBrowserEditorLayoutGateway(): DesktopWorkspaceSplitGateway {
  return {
    load: loadDesktopLayoutPreferences,
    persist: persistDesktopLayoutPreferences,
  };
}
