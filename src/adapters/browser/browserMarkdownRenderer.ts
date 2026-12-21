import { type MarkdownRenderer } from "../../application/editorSession/editorSessionPorts";
import type { RenderedPreviewPage } from "../../domain/preview";
import { t } from "../../i18n";
import { renderMarkdownPreview } from "./browserMarkdownPreviewRenderer";

export { getCodeGrammarRevision, subscribeCodePreferences } from "../../features/code/preferences";

/** The editor renders diagram errors in place. Keep those diagnostics off the projector. */
export function paperDiagramError(pages: readonly RenderedPreviewPage[]): string | null {
  for (const { html } of pages) {
    if (!/data-kmark-(?:generated-svg|mermaid)-state="(?:error|rendering)"/u.test(html)) continue;
    const template = document.createElement("template");
    template.innerHTML = html;
    const block = template.content.querySelector(
      '[data-kmark-generated-svg-state="error"], [data-kmark-mermaid-state="error"], '
      + '[data-kmark-generated-svg-state="rendering"], [data-kmark-mermaid-state="rendering"]',
    );
    if (!block) continue;
    return block.querySelector(".kmark-generated-svg-error-message, .kmark-mermaid-error-message")
      ?.textContent?.trim() || t("プレビュー描画に失敗しました。");
  }
  return null;
}

export function createBrowserMarkdownRenderer(): MarkdownRenderer {
  return {
    async render(content, filePath, displayMode, options) {
      return renderMarkdownPreview(content, filePath, displayMode, options);
    },
  };
}
