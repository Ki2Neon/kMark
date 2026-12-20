import { useEffect, useState } from "react";
import type { TemplateEntryPayload } from "../../contracts/generated";
import { renderHelpContent } from "../../adapters/browser/browserHelpContent";
import { renderMarkdownPreview } from "../../adapters/browser/browserMarkdownPreviewRenderer";
import type { RenderedPreviewPage } from "../../domain/preview";
import type { SampleTemplate } from "../../features/templates/samples";
import { t } from "../../i18n";
import { MarkdownPreview, type PreviewNavigationRequest } from "./MarkdownPreview";

function pageCount(count: number) {
  return count === 1 ? t("1枚") : t("{count}枚").replace("{count}", String(count));
}

export function formatLabel(sample: SampleTemplate) {
  return [sample.size, sample.direction, pageCount(sample.pageCount)].join(" · ");
}

/** Only bundled documents enter the full renderer. The list never loads
 * media or renders offscreen samples just to determine their paper sizes. */
function SamplePaper({ entry }: { entry: SampleTemplate }) {
  const [pages, setPages] = useState<readonly RenderedPreviewPage[]>();
  const [failed, setFailed] = useState(false);
  const [fullPage, setFullPage] = useState(true);
  const [position, setPosition] = useState({ index: 0, count: entry.pageCount });
  const [navigation, setNavigation] = useState<PreviewNavigationRequest | null>(null);
  useEffect(() => {
    let active = true;
    void renderMarkdownPreview(entry.content, null, "a4").then(result => {
      if (!active) return;
      if (result.mode === "a4" && result.pages.length) setPages(result.pages);
      else setFailed(true);
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [entry]);
  function move(direction: -1 | 1) {
    setNavigation(previous => ({ direction, requestId: (previous?.requestId ?? 0) + 1 }));
  }
  if (failed) return <div className="template-sheet"><pre>{entry.content}</pre></div>;
  if (!pages) return <span role="status">…</span>;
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

export function LibraryPreview({ entry }: { entry: PreviewEntry }) {
  const sample = "category" in entry;
  const content = entry.content;
  const [html, setHtml] = useState<string>();
  const [raw, setRaw] = useState(false);
  useEffect(() => {
    if (sample) return;
    let disposed = false;
    // Untrusted local documents and archives use the same offline allowlist.
    // Selecting an entry must not request remote media or activate HTML.
    void renderHelpContent(content).then(value => { if (!disposed) setHtml(value); },
      () => { if (!disposed) setRaw(true); });
    return () => { disposed = true; };
  }, [content, sample]);
  return <>
    <div className="template-preview-title">
      <div>
        <strong>{entry.name}</strong>
        {"category" in entry && <small>{entry.purpose} · {formatLabel(entry)}</small>}
      </div>
      <button type="button" onClick={() => setRaw(!raw)} aria-pressed={raw}>{raw ? t("プレビュー") : "Markdown"}</button>
    </div>
    {!raw && "category" in entry ? <SamplePaper entry={entry} /> :
      <div className="template-sheet" tabIndex={0} onClick={e => { if ((e.target as Element).closest("a")) e.preventDefault(); }}>
        {raw ? <pre>{entry.content}</pre> : html === undefined ? <span>…</span> :
          <article className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />}
      </div>}
    {"assets" in entry && entry.assets.length > 0 &&
      <small className="template-files" title={entry.assets.join("\n")}>{t("素材")} · {entry.assets.join(" / ")}</small>}
  </>;
}
