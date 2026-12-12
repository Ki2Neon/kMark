import type { UiLanguage } from "../../i18n";
import { invokeTauriCommand } from "../../infra/tauriCommand";
import { isTauri } from "../../runtime/runtime";

/** Keep native dialogs in step with the editor, including after an app restart. */
export async function syncNativeLanguage(language: UiLanguage) {
  if (isTauri()) {
    await invokeTauriCommand<void>("set_ui_language", { language }, "表示言語を反映できませんでした。");
  }
}
