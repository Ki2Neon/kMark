import type { PortableExportRequest, PortableExportReview } from "../../contracts/generated";
import { getUiLanguage } from "../../i18n";
import { invokeTauriCommand } from "../../infra/tauriCommand";

export type { PortableExportReview };

export type PortableExportSource = {
  readonly syntax?: import("../../domain/markdownSyntax").MarkdownSyntax;
  readonly title: string;
  readonly filePath: string | null;
  readonly plantumlHttpsHosts: readonly string[];
} & (
  | { readonly sessionId: string; readonly revision: number }
  | { readonly content: string }
);

export async function preparePortableExport(
  source: PortableExportSource,
  signal: AbortSignal,
): Promise<PortableExportReview | null> {
  const language = getUiLanguage();
  const [{ renderPortableDocument }, { loadPortableViewerAssets }] = await Promise.all([
    import("../browser/portableDocumentRenderer"),
    import("../../portable-viewer/loadPortableViewerAssets"),
  ]);
  signal.throwIfAborted();
  const { html, resources } = await renderPortableDocument(source, signal);
  signal.throwIfAborted();
  const hasModels = resources.some((resource) => resource.kind === "model");
  const { css, script } = await loadPortableViewerAssets(hasModels, signal, language);
  signal.throwIfAborted();
  const request: PortableExportRequest = {
    title: source.title,
    filePath: source.filePath,
    html,
    resources,
    css,
    runtime: script,
  };
  // Discard can interrupt file copies and downloads even before a review arrives.
  const jobId = crypto.randomUUID();
  const cancel = () => void discardPortableExport(jobId).catch(console.error);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await invokeTauriCommand<PortableExportReview | null>(
      "prepare_portable_export", { jobId, request }, "HTMLの書き出しを準備できませんでした。",
    );
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export function savePortableExport(review: PortableExportReview): Promise<boolean> {
  return invokeTauriCommand("save_portable_export", {
    jobId: review.jobId,
    allowMissing: review.entries.some((entry) => entry.issue !== null),
    allowLarge: review.large,
  }, "HTMLを保存できませんでした。");
}

export function discardPortableExport(jobId: string): Promise<void> {
  return invokeTauriCommand("discard_portable_export", { jobId }, "一時ファイルを削除できませんでした。");
}
