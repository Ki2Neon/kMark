import {
  type AppFontId,
  type EditFontId,
  type EditFontSizePx,
  type EditorPreferences,
  type MarkdownSyntaxSetting,
  type MultiCursorModifier,
  type StartupDocumentMode,
  type StartupEditMode,
  type SystemFontSizePx,
} from "../../domain/editorPreferences";
import { type ShortcutOverrides } from "../../domain/shortcuts";
import {
  type EditorPreferencesGateway,
  type WindowsStartupTrayResidentGateway,
} from "./editorPreferencesPorts";

type EditorPreferencesControllerDependencies = {
  readonly preferencesGateway: EditorPreferencesGateway;
  readonly windowsStartupTrayResidentGateway: WindowsStartupTrayResidentGateway;
};

export class EditorPreferencesController {
  readonly #preferencesGateway: EditorPreferencesGateway;
  readonly #windowsStartupTrayResidentGateway: WindowsStartupTrayResidentGateway;

  constructor(dependencies: EditorPreferencesControllerDependencies) {
    this.#preferencesGateway = dependencies.preferencesGateway;
    this.#windowsStartupTrayResidentGateway = dependencies.windowsStartupTrayResidentGateway;
  }

  createInitialState(): EditorPreferences {
    return this.#preferencesGateway.createDefault();
  }

  async load(): Promise<EditorPreferences> {
    return this.#preferencesGateway.load();
  }

  canControlWindowsStartupTrayResident(syncWindowsStartupTrayResident: boolean): boolean {
    return syncWindowsStartupTrayResident && this.#windowsStartupTrayResidentGateway.supportsToggle();
  }

  supportsMemoSettings(): boolean {
    return this.#preferencesGateway.supportsMemoSettings();
  }

  loadDefaultMemoDirectory(): Promise<string> {
    return this.#preferencesGateway.loadDefaultMemoDirectory();
  }

  chooseMemoDirectory(): Promise<string | null> {
    return this.#preferencesGateway.chooseMemoDirectory();
  }

  async persist(editorPreferences: EditorPreferences): Promise<EditorPreferences> {
    return this.#preferencesGateway.persist(editorPreferences);
  }

  subscribeToPreferences(
    callback: (editorPreferences: EditorPreferences) => void,
  ): Promise<() => void> {
    return this.#preferencesGateway.listen(callback);
  }

  changeShortcutOverrides(
    currentPreferences: EditorPreferences,
    shortcutOverrides: ShortcutOverrides,
  ): EditorPreferences {
    if (currentPreferences.shortcutOverrides === shortcutOverrides) return currentPreferences;
    return this.#preferencesGateway.normalize({ ...currentPreferences, shortcutOverrides });
  }

  changeShowMarkdownToolbar(current: EditorPreferences, showMarkdownToolbar: boolean): EditorPreferences {
    return current.showMarkdownToolbar === showMarkdownToolbar
      ? current : this.#preferencesGateway.normalize({ ...current, showMarkdownToolbar });
  }

  changeCompletionAcceptKey(current: EditorPreferences, completionAcceptKey: EditorPreferences["completionAcceptKey"]): EditorPreferences {
    return current.completionAcceptKey === completionAcceptKey ? current : this.#preferencesGateway.normalize({ ...current, completionAcceptKey });
  }

  changeMultiCursorModifier(
    currentPreferences: EditorPreferences,
    multiCursorModifier: MultiCursorModifier,
  ): EditorPreferences {
    if (currentPreferences.multiCursorModifier === multiCursorModifier) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      multiCursorModifier,
    });
  }

  changeAppFont(currentPreferences: EditorPreferences, appFontId: AppFontId): EditorPreferences {
    if (currentPreferences.appFontId === appFontId) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      appFontId,
    });
  }

  changeEditFont(currentPreferences: EditorPreferences, editFontId: EditFontId): EditorPreferences {
    if (currentPreferences.editFontId === editFontId) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      editFontId,
    });
  }

  changeEditFontSize(currentPreferences: EditorPreferences, editFontSizePx: EditFontSizePx): EditorPreferences {
    const nextEditFontSizePx = this.#preferencesGateway.normalize({
      ...currentPreferences,
      editFontSizePx,
    }).editFontSizePx;

    if (currentPreferences.editFontSizePx === nextEditFontSizePx) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      editFontSizePx: nextEditFontSizePx,
    });
  }

  changeSystemFontSize(
    currentPreferences: EditorPreferences,
    systemFontSizePx: SystemFontSizePx,
  ): EditorPreferences {
    const nextSystemFontSizePx = this.#preferencesGateway.normalize({
      ...currentPreferences,
      systemFontSizePx,
    }).systemFontSizePx;

    if (currentPreferences.systemFontSizePx === nextSystemFontSizePx) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      systemFontSizePx: nextSystemFontSizePx,
    });
  }

  changeShowLineNumbers(currentPreferences: EditorPreferences, showLineNumbers: boolean): EditorPreferences {
    if (currentPreferences.showLineNumbers === showLineNumbers) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      showLineNumbers,
    });
  }

  changeMarkdownSyntax(current: EditorPreferences, key: MarkdownSyntaxSetting, enabled: boolean): EditorPreferences {
    if (current[key] === enabled) return current;
    return this.#preferencesGateway.normalize({ ...current, [key]: enabled });
  }

  changeLineWrappingEnabled(
    currentPreferences: EditorPreferences,
    lineWrappingEnabled: boolean,
  ): EditorPreferences {
    if (currentPreferences.lineWrappingEnabled === lineWrappingEnabled) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      lineWrappingEnabled,
    });
  }

  changeTableLineWrappingEnabled(current: EditorPreferences, tableLineWrappingEnabled: boolean): EditorPreferences {
    return current.tableLineWrappingEnabled === tableLineWrappingEnabled
      ? current : this.#preferencesGateway.normalize({ ...current, tableLineWrappingEnabled });
  }

  changeStartupEditMode(currentPreferences: EditorPreferences, startupEditMode: StartupEditMode): EditorPreferences {
    if (currentPreferences.startupEditMode === startupEditMode) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      startupEditMode,
    });
  }

  changeStartupDocumentMode(
    currentPreferences: EditorPreferences,
    startupDocumentMode: StartupDocumentMode,
  ): EditorPreferences {
    if (currentPreferences.startupDocumentMode === startupDocumentMode) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({ ...currentPreferences, startupDocumentMode });
  }

  changeMemoDirectory(currentPreferences: EditorPreferences, memoDirectory: string | null): EditorPreferences {
    if (currentPreferences.memoDirectory === memoDirectory) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({ ...currentPreferences, memoDirectory });
  }

  changeWindowsStartupTrayResident(
    currentPreferences: EditorPreferences,
    windowsStartupTrayResidentEnabled: boolean,
  ): EditorPreferences {
    if (currentPreferences.windowsStartupTrayResidentEnabled === windowsStartupTrayResidentEnabled) {
      return currentPreferences;
    }

    return this.#preferencesGateway.normalize({
      ...currentPreferences,
      windowsStartupTrayResidentEnabled,
    });
  }
}
