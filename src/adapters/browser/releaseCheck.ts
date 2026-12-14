import type { UpdateCheckPayload } from "../../contracts/generated";
import { invokeTauriCommand } from "../../infra/tauriCommand";
import { isTauri } from "../../runtime/runtime";
import { checkWebRelease } from "../../wasm/kmarkWeb";

export type UpdateResult = Readonly<UpdateCheckPayload>;
export const desktop = isTauri();
export const buildId = import.meta.env.VITE_KMARK_BUILD_ID ?? "local";
export const projectUrl = "https://github.com/Ki2Neon/kMark";
const latestEndpoint = "https://api.github.com/repos/Ki2Neon/kMark/releases/latest";
const limit = 1024 * 1024;

export function openProjectInBrowser(releases: boolean): Promise<void> {
  return invokeTauriCommand("open_kmark_project", { releases }, "外部リンクを開けませんでした。");
}

export function installedRelease(): Promise<string | null> {
  return desktop
    ? invokeTauriCommand<string | null>("get_installed_release", {}, "バージョンを取得できませんでした。")
    : Promise.resolve(null);
}

/** Do not cache or prefetch this request. Only the update button invokes it. */
export async function checkForUpdates(): Promise<UpdateResult> {
  if (desktop) {
    return invokeTauriCommand<UpdateResult>("check_for_updates", {}, "更新を確認できませんでした。");
  }
  const signal = AbortSignal.timeout(12_000);
  try {
    const response = await fetch(latestEndpoint, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal,
    });
    switch (response.status) {
      case 403:
      case 429: return { status: "rateLimited" };
      case 404: return { status: "noRelease" };
      case 200: break;
      default: return { status: "serviceError" };
    }
    const reader = response.body?.getReader();
    if (!reader) return { status: "invalidResponse" };
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return checkWebRelease(text + decoder.decode());
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return { status: "invalidResponse" };
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return { status: signal.aborted ? "timeout" : "networkError" };
  }
}
