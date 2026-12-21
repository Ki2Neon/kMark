import type { PresenterPreferencesPatchPayload, PresenterPreferencesPayload } from "../contracts/generated";
import { isTauri } from "../runtime/runtime";
import { initializeKmarkWeb, loadKmarkWebModuleSync, parseJsonPayload } from "../wasm/kmarkWeb";
import { invokeTauriCommand } from "./tauriCommand";
import { createWebJsonStateStore } from "./webStateStore";

function webPreferences(current: string | null, patch?: PresenterPreferencesPatchPayload) {
  // Only a missing store requests defaults. An envelope without a payload
  // must fail validation so the store can try the other slot.
  if (current === undefined) throw new Error("Missing presenter preferences payload");
  const text = loadKmarkWebModuleSync().presenter_preferences_json(current, JSON.stringify(patch));
  return { text, value: parseJsonPayload<PresenterPreferencesPayload>(text) };
}

/** Factory settings from Rust, available once the presenter has initialized WASM. */
export function defaultPresenterPreferences(): PresenterPreferencesPayload {
  return webPreferences(null).value;
}

const store = createWebJsonStateStore<PresenterPreferencesPayload>({
  fileName: "presenter-preferences.json",
  storageKey: "kmark:state:presenter-preferences:v1",
  normalize: async current => webPreferences(current),
});

// Keep local changes ordered across asynchronous desktop IPC, including
// consecutive keyboard resizes. A failed save cannot disable future saves.
let writes: Promise<void> = Promise.resolve();

export async function loadPresenterPreferences(): Promise<PresenterPreferencesPayload> {
  await writes;
  if (isTauri()) {
    return invokeTauriCommand<PresenterPreferencesPayload>(
      "get_presenter_preferences", {}, "レイアウト設定の読込に失敗しました。",
    );
  }
  // Initialization failures must not be interpreted as corrupt storage slots.
  await initializeKmarkWeb();
  return store.load();
}

export function updatePresenterPreferences(
  patch: PresenterPreferencesPatchPayload,
): Promise<PresenterPreferencesPayload> {
  const result = writes.then(async () => {
    if (isTauri()) {
      return invokeTauriCommand<PresenterPreferencesPayload>(
        "update_presenter_preferences", { patch }, "レイアウト設定の保存に失敗しました。",
      );
    }
    await initializeKmarkWeb();
    return store.update(async current => webPreferences(JSON.stringify(current), patch).value);
  });
  writes = result.then(() => undefined, () => undefined);
  return result;
}
