import { type EditorStateRules } from "../../application/editorSession/editorSessionPorts";
import { getUiLanguage } from "../../i18n";
import { createStartupEditorState, reduceEditorState } from "./browserRustCore";

export function createBrowserEditorStateRules(): EditorStateRules {
  return {
    createStartupState(startupEditMode, storedEdit) {
      return createStartupEditorState(startupEditMode, storedEdit, getUiLanguage());
    },
    reduce(state, action) {
      return reduceEditorState(state, action);
    },
  };
}
