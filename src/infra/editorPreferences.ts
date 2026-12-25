import { type EditorPreferences } from "../domain/editorPreferences";
import { isTauri } from "../runtime/runtime";
import { createWebJsonStateStore } from "./webStateStore";
import { invokeTauriCommand, listenTauriEvent } from "./tauriCommand";
import { normalizeEditorPreferencesState } from "./webStateNormalization";

const GET_EDITOR_PREFERENCES_COMMAND = "get_editor_preferences";
const SET_EDITOR_PREFERENCES_COMMAND = "set_editor_preferences";
const EDITOR_PREFERENCES_UPDATED_EVENT = "editor-preferences-updated";
const EDITOR_PREFERENCES_FILE_NAME = "editor-preferences.json";
const EDITOR_PREFERENCES_STORAGE_KEY = "kmark:state:editor-preferences:v2";

let nativeEditFonts: Promise<readonly string[] | null> | undefined;

export function loadNativeEditFonts(): Promise<readonly string[] | null> {
  if (!isTauri()) return Promise.resolve(null);
  return nativeEditFonts ??= invokeTauriCommand<readonly string[] | null>(
    "list_edit_font_families", {}, "Edit フォント一覧の取得に失敗しました。",
  ).catch(() => {
    nativeEditFonts = undefined;
    return null;
  });
}

export function supportsMemoSettings(): boolean {
  return isTauri();
}

export function loadDefaultMemoDirectory(): Promise<string> {
  return invokeTauriCommand("get_default_memo_directory", {}, "既定のメモ保存先を確認できませんでした。");
}

export function chooseMemoDirectory(): Promise<string | null> {
  return invokeTauriCommand("choose_memo_directory", {}, "メモ保存先を選択できませんでした。");
}

const editorPreferencesStore = createWebJsonStateStore<EditorPreferences>({
  fileName: EDITOR_PREFERENCES_FILE_NAME,
  storageKey: EDITOR_PREFERENCES_STORAGE_KEY,
  normalize: normalizeEditorPreferencesState,
});

export async function loadEditorPreferences(): Promise<EditorPreferences> {
  if (isTauri()) {
    return invokeTauriCommand<EditorPreferences>(
      GET_EDITOR_PREFERENCES_COMMAND,
      {},
      "エディター設定の読込に失敗しました。",
    );
  }

  return editorPreferencesStore.load();
}

export async function persistEditorPreferences(
  editorPreferences: EditorPreferences,
): Promise<EditorPreferences> {
  if (isTauri()) {
    return invokeTauriCommand<EditorPreferences>(
      SET_EDITOR_PREFERENCES_COMMAND,
      { editorPreferences },
      "エディター設定の保存に失敗しました。",
    );
  }

  return editorPreferencesStore.persist(editorPreferences);
}

export async function listenForEditorPreferencesChanged(
  callback: (editorPreferences: EditorPreferences) => void,
): Promise<() => void> {
  if (isTauri()) {
    return listenTauriEvent<EditorPreferences>(
      EDITOR_PREFERENCES_UPDATED_EVENT,
      callback,
    );
  }

  return editorPreferencesStore.listen(callback);
}
