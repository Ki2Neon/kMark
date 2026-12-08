import { type EditorPreferencesGateway } from "../../application/editorPreferences/editorPreferencesPorts";
import {
  chooseMemoDirectory,
  listenForEditorPreferencesChanged,
  loadDefaultMemoDirectory,
  loadEditorPreferences,
  persistEditorPreferences,
  supportsMemoSettings,
} from "../../infra/editorPreferences";
import {
  createDefaultEditorPreferences,
  normalizeEditorPreferences,
} from "./browserRustCore";

export function createBrowserEditorPreferencesGateway(): EditorPreferencesGateway {
  return {
    supportsMemoSettings,
    loadDefaultMemoDirectory,
    chooseMemoDirectory,
    createDefault() {
      return createDefaultEditorPreferences();
    },
    async load() {
      return loadEditorPreferences();
    },
    normalize(editorPreferences) {
      return normalizeEditorPreferences(editorPreferences);
    },
    async persist(editorPreferences) {
      return persistEditorPreferences(editorPreferences);
    },
    async listen(callback) {
      return listenForEditorPreferencesChanged(callback);
    },
  };
}
