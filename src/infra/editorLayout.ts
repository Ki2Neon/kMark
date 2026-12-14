import { isTauri } from "../runtime/runtime";
import { createWebJsonStateStore } from "./webStateStore";
import { invokeTauriCommand } from "./tauriCommand";
import {
  normalizeDesktopLayoutPreferencesState,
  type DesktopLayoutPreferences,
} from "./webStateNormalization";

const GET_DESKTOP_LAYOUT_PREFERENCES_COMMAND = "get_desktop_layout_preferences";
const SET_DESKTOP_LAYOUT_PREFERENCES_COMMAND = "set_desktop_layout_preferences";
const DESKTOP_LAYOUT_PREFERENCES_FILE_NAME = "desktop-layout-preferences.json";
const DESKTOP_LAYOUT_PREFERENCES_STORAGE_KEY = "kmark:state:desktop-layout-preferences:v2";

const desktopLayoutPreferencesStore = createWebJsonStateStore<DesktopLayoutPreferences>({
  fileName: DESKTOP_LAYOUT_PREFERENCES_FILE_NAME,
  storageKey: DESKTOP_LAYOUT_PREFERENCES_STORAGE_KEY,
  normalize: normalizeDesktopLayoutPreferencesState,
});

export async function loadDesktopLayoutPreferences(): Promise<DesktopLayoutPreferences> {
  if (isTauri()) {
    return invokeTauriCommand<DesktopLayoutPreferences>(
      GET_DESKTOP_LAYOUT_PREFERENCES_COMMAND,
      {},
      "レイアウト設定の読込に失敗しました。",
    );
  }

  return desktopLayoutPreferencesStore.load();
}

export async function persistDesktopLayoutPreferences(desktopLayoutPreferences: DesktopLayoutPreferences): Promise<void> {
  if (isTauri()) {
    await invokeTauriCommand<DesktopLayoutPreferences>(
      SET_DESKTOP_LAYOUT_PREFERENCES_COMMAND,
      { desktopLayoutPreferences },
      "レイアウト設定の保存に失敗しました。",
    );
    return;
  }

  await desktopLayoutPreferencesStore.persist(desktopLayoutPreferences);
}
