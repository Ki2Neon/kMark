import { useEffect, useState } from "react";
import type { TemplateEntryPayload } from "../../contracts/generated";
import { renderLibraryPreview } from "../../adapters/browser/browserMarkdownPreviewRenderer";
import type { PreviewDisplayMode, RenderedPreview, RenderedPreviewPage } from "../../domain/preview";
import type { SampleTemplate } from "../../features/templates/samples";
import { t } from "../../i18n";
import { MarkdownPreview, type PreviewNavigationRequest } from "./MarkdownPreview";

function pageCount(count: number) {
  return count === 1 ? t("1枚") : t("{count}枚").replace("{count}", String(count));
}

export function formatLabel(sample: SampleTemplate) {
  return [sample.size, sample.direction, pageCount(sample.pageCount)].join(" · ");
}

function LibraryPaper({ pages }: { pages: readonly RenderedPreviewPage[] }) {
  const [fullPage, setFullPage] = useState(true);
  const [position, setPosition] = useState({ index: 0, count: pages.length });
  const [navigation, setNavigation] = useState<PreviewNavigationRequest | null>(null);
  function move(direction: -1 | 1) {
    setNavigation(previous => ({ direction, requestId: (previous?.requestId ?? 0) + 1 }));
  }
  const label = t(fullPage ? "幅に合わせる" : "用紙全体");
  return <>
    <div className="template-paper" data-fit={fullPage ? "page" : "width"}>
      <MarkdownPreview displayMode="a4" html="" pages={pages} previewFitMode={fullPage ? "page" : "width"}
        minimumPaperScale={0.01} previewNavigationRequest={navigation} onPagePositionChange={setPosition} />
    </div>
    <div className="template-page-controls">
      <button type="button" onClick={() => setFullPage(!fullPage)}>{label}</button>
      {position.count > 1 && <>
        <button type="button" disabled={!position.index} aria-label={t("前の用紙")} title={t("前の用紙")}
          onClick={() => move(-1)}>‹</button>
        <span aria-live="polite">{position.index + 1} / {position.count}</span>
        <button type="button" disabled={position.index + 1 >= position.count} aria-label={t("次の用紙")} title={t("次の用紙")}
          onClick={() => move(1)}>›</button>
      </>}
    </div>
  </>;
}

type PreviewEntry = SampleTemplate | TemplateEntryPayload | { name: string; content: string };

export type LibraryPreviewControls = {
  mode: PreviewDisplayMode;
  onModeChange: (mode: PreviewDisplayMode) => void;
};

/** The parent keys each selection. Remount this view on a mode change so
 * a late render can never show the preceding document or page position. */
function RenderedEntry({ content, sample, mode }: { content: string; sample: boolean; mode: PreviewDisplayMode }) {
  const [preview, setPreview] = useState<RenderedPreview | null>();
  useEffect(() => {
    let disposed = false;
    void renderLibraryPreview(content, mode, sample).then(value => { if (!disposed) setPreview(value); },
      () => { if (!disposed) setPreview(null); });
    return () => { disposed = true; };
  }, [content, sample, mode]);
  if (preview === undefined) return <span role="status">…</span>;
  if (!preview || (preview.mode === "a4" && !preview.pages.length)) {
    return <div className="template-sheet"><p role="alert">{t("プレビューを表示できません。")}</p><pre>{content}</pre></div>;
  }
  if (preview.mode === "a4") return <LibraryPaper pages={preview.pages} />;
  return <div className="template-sheet" tabIndex={0} onClick={e => { if ((e.target as Element).closest("a")) e.preventDefault(); }}>
    <article className="markdown-body" dangerouslySetInnerHTML={{ __html: preview.html }} />
  </div>;
}

export function LibraryPreview({ entry, mode, onModeChange }: LibraryPreviewControls & { entry: PreviewEntry }) {
  const [raw, setRaw] = useState(false);
  return <>
    <div className="template-preview-title">
      <div>
        <strong>{entry.name}</strong>
        {"category" in entry && <small>{entry.purpose} · {formatLabel(entry)}</small>}
      </div>
      <div className="library-preview-modes" role="group" aria-label={t("プレビュー表示形式を切り替え")}>
        {(["standard", "a4"] as const).map(value => (
          <button key={value} type="button" data-preview-mode={value} aria-pressed={!raw && mode === value}
            onClick={() => { setRaw(false); onModeChange(value); }}>{t(value === "a4" ? "用紙" : "通常")}</button>
        ))}
        <button type="button" onClick={() => setRaw(!raw)} aria-pressed={raw}>{raw ? t("プレビュー") : "Markdown"}</button>
      </div>
    </div>
    {raw ? <div className="template-sheet" tabIndex={0}><pre>{entry.content}</pre></div> :
      <RenderedEntry key={mode} content={entry.content} sample={"category" in entry} mode={mode} />}
    {"assets" in entry && entry.assets.length > 0 &&
      <small className="template-files" title={entry.assets.join("\n")}>{t("素材")} · {entry.assets.join(" / ")}</small>}
  </>;
}
