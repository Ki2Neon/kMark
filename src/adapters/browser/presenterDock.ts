import type {
  PresenterDockActionPayload,
  PresenterDockPayload,
  PresenterPanelPayload,
} from "../../contracts/generated";
import { loadKmarkWebModuleSync, parseJsonPayload } from "../../wasm/kmarkWeb";

export { defaultPresenterPreferences } from "../../infra/presenterPreferences";
export type PanelId = PresenterPanelPayload;
export type { PresenterDockPayload };
export const PRESENTER_PANELS = ["slides", "current", "timer", "comments"] as const satisfies readonly PanelId[];

export function reduceDock(layout: PresenterDockPayload | null, action: PresenterDockActionPayload | null) {
  return parseJsonPayload<PresenterDockPayload>(loadKmarkWebModuleSync().reduce_presenter_dock_json(
    JSON.stringify(layout), JSON.stringify(action),
  ));
}

export function defaultDock(): PresenterDockPayload {
  return reduceDock(null, null);
}

export function toggleDock(layout: PresenterDockPayload, panel: PanelId): PresenterDockPayload {
  return reduceDock(layout, { type: "toggle", panel });
}

export function isPanelVisible(layout: PresenterDockPayload, panel: PanelId): boolean {
  return !layout.hidden.includes(panel);
}

export function canTogglePanel(layout: PresenterDockPayload, panel: PanelId): boolean {
  return !isPanelVisible(layout, panel) || layout.hidden.length + 1 < PRESENTER_PANELS.length;
}
