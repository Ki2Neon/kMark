import { useEffect, useMemo, useRef, useState } from "react";
import type { TemplateActionPayload, TemplateEntryPayload, TemplateResultPayload } from "../../contracts/generated";
import { templateAction, type TemplateDocument, type TemplateSource } from "../../adapters/browser/browserTemplates";
import { renderHelpContent } from "../../adapters/browser/browserHelpContent";
import { renderMarkdownPreview } from "../../adapters/browser/browserMarkdownPreviewRenderer";
import { isTauri } from "../../runtime/runtime";
import type { RenderedPreviewPage } from "../../domain/preview";
import { MarkdownPreview, type PreviewNavigationRequest } from "./MarkdownPreview";
import { getSampleTemplates, matchesSample, type SampleTemplate } from "../../features/templates/samples";
import { t, useUiLanguage } from "../../i18n";
import "./TemplateDialog.css";

type Props = {
  initialName: string;
  onClose: () => void;
  confirmDiscard: () => boolean;
  prepare: (kind: "new" | "insert" | "capture", assets: boolean) => Promise<TemplateSource | null>;
  apply: (source: TemplateSource, insert: boolean, doc: TemplateDocument) => Promise<void>;
};
type Entry = SampleTemplate | TemplateEntryPayload;
type Edit = "add" | "duplicate" | "rename" | "overwrite" | "delete";
const labels = {
  add: "現在の文書から追加", duplicate: "複製", rename: "名称変更", overwrite: "現在の文書で上書き", delete: "削除",
};

function pageCount(count: number) {
  return count === 1 ? t("1枚") : t("{count}枚").replace("{count}", String(count));
}

function formatLabel(sample: SampleTemplate) {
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

function Preview({ entry }: { entry: Entry }) {
  const [html, setHtml] = useState<string>();
  const [raw, setRaw] = useState(false);
  useEffect(() => {
    if ("category" in entry) return;
    let disposed = false;
    // User archives are untrusted. Use the offline help allowlist so selecting
    // a template cannot trigger remote requests or activate embedded HTML.
    void renderHelpContent(entry.content).then(value => { if (!disposed) setHtml(value); },
      () => { if (!disposed) setRaw(true); });
    return () => { disposed = true; };
  }, [entry]);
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

export default function TemplateDialog({ initialName, onClose, prepare, apply, confirmDiscard }: Props) {
  const language = useUiLanguage();
  const samples = useMemo(() => getSampleTemplates(language), [language]);
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [library, setLibrary] = useState<TemplateResultPayload>();
  const [user, setUser] = useState(false);
  const [id, setId] = useState("");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [edit, setEdit] = useState<Edit>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let disposed = false;
    void templateAction({ kind: "list" }, "").then(result => {
      if (!disposed && result) setLibrary(result);
    }, reason => { if (!disposed) setError(String(reason)); });
    return () => { disposed = true; el.close(); };
  }, []);
  const visible = user
    ? (library?.entries ?? []).filter(entry => [entry.name, entry.content]
      .some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
    : samples.filter(entry => (!category || entry.category === category) && matchesSample(entry, query));
  const selected = visible.find(e => e.id === id) ?? visible[0];
  const changingName = edit === "add" || edit === "rename" || edit === "duplicate";
  const locked = busy || !!edit;
  const canManage = !!library && !locked;
  function switchTab(mine: boolean, next = "") {
    setUser(mine); setId(next); setCategory(""); setQuery(""); setChecked([]);
  }
  function begin(action: Edit) {
    setName(action === "add" ? initialName : (selected?.name ?? ""));
    setEdit(action);
    setError("");
  }
  async function perform(task: () => Promise<void>) {
    setError(""); setBusy(true);
    try { await task(); }
    catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError")) {
        setError(reason instanceof Error ? t(reason.message) : t(String(reason)));
      }
    } finally { setBusy(false); }
  }
  async function update(action: TemplateActionPayload, source?: TemplateSource, zip?: File) {
    if (!library) return;
    const result = await templateAction(action, library.version, source, zip);
    if (result && action.kind !== "export") {
      setLibrary(result);
      setEdit(undefined);
      switchTab(true, result.selected ?? "");
    }
  }
  async function submit() {
    if (!edit || !library) return;
    if (edit === "add" || edit === "overwrite") {
      const source = await prepare("capture", false);
      if (!source) return;
      const content = isTauri() ? "" : source.content;
      await update(edit === "add" ? { kind: edit, name, content } :
        { kind: edit, id: selected.id, content }, source);
    } else if (edit === "duplicate" && "category" in selected) {
      await update({ kind: "add", name, content: selected.content });
    } else if (edit === "delete") {
      await update({ kind: edit, id: selected.id });
    } else {
      await update({ kind: edit, id: selected.id, name });
    }
  }
  async function applyEntry(insert: boolean) {
    if (!selected || (!insert && !confirmDiscard())) return;
    const assets = "assets" in selected && selected.assets.length > 0;
    const source = await prepare(insert ? "insert" : "new", assets);
    if (!source) return;
    const result = "category" in selected ? null : await templateAction(
      { kind: "apply", id: selected.id, insert }, library!.version, source, undefined, assets,
    );
    if (!result && user) return;
    const filePath = result?.filePath ?? null;
    const fileName = result?.handle?.name ?? filePath?.split(/[\\/]/u).pop() ?? selected.name + ".md";
    await apply(source, insert, {
      fileName, filePath, content: result?.content ?? selected.content, handle: result?.handle,
    });
    onClose();
  }
  return <dialog ref={dialog} className="template-dialog" aria-label={t("テンプレート")}
    onCancel={e => { e.preventDefault(); if (!busy) { if (edit) setEdit(undefined); else onClose(); } }}>
    <header>
      <h2>{t("テンプレート")}</h2>
      <button type="button" aria-label={t("閉じる")} onClick={onClose} disabled={busy}>×</button>
    </header>
    <nav>
      <button type="button" aria-pressed={!user} disabled={locked} onClick={() => switchTab(false)}>{t("見本")} · {samples.length}</button>
      <button type="button" aria-pressed={user} disabled={locked} onClick={() => switchTab(true)}>{t("ユーザーテンプレート")} · {library?.entries.length ?? "…"}</button>
    </nav>
    <div className="template-layout">
      <aside>
        <input type="search" placeholder={t(user ? "テンプレートを検索" : "用途・サイズ・名前で検索")} aria-label={t("テンプレートを検索")} value={query}
          disabled={locked} onChange={e => setQuery(e.currentTarget.value)} />
        {!user && <select aria-label={t("分野")} value={category} onChange={e => setCategory(e.currentTarget.value)} disabled={locked}>
          <option value="">{t("すべての分野")}</option>
          {[...new Set(samples.map(e => e.category))].map(group => <option key={group}>{group}</option>)}
        </select>}
        <div className="template-list">
          {visible.map(entry => <div key={entry.id}>
            {"assets" in entry && <input type="checkbox" aria-label={t("書き出し対象") + " " + entry.name}
              checked={checked.includes(entry.id)} disabled={locked} onChange={event =>
                setChecked(event.target.checked ? [...checked, entry.id] : checked.filter(key => key !== entry.id))} />}
            <button type="button" data-template={entry.id} aria-pressed={entry.id === selected?.id} disabled={locked} onClick={() => setId(entry.id)}>
              {"category" in entry ? <>
                <span className="template-name">{entry.name}</span>
                <small>{entry.category} · {formatLabel(entry)}</small>
              </> : entry.name}
            </button>
          </div>)}
          {!visible.length && <p>{t("該当するテンプレートがありません。")}</p>}
        </div>
      </aside>
      <section className="template-preview">
        {selected ? <Preview key={selected.id + language + library?.version} entry={selected} /> :
          <p>{t("現在の文書を追加するか、ZIPから読み込めます。")}</p>}
      </section>
    </div>
    {error && <div role="alert">{error}</div>}
    {edit ? <form onSubmit={e => { e.preventDefault(); void perform(submit); }}>
      <strong>{t(labels[edit])}</strong>
      {changingName ? <input aria-label={t("テンプレート名")} value={name} required autoFocus
        onChange={e => setName(e.target.value)} disabled={busy} /> : <span>「{selected?.name}」</span>}
      <button type="button" disabled={busy} onClick={() => { setEdit(undefined); setError(""); }}>{t("取消")}</button>
      <button className="primary" disabled={busy || (changingName && !name.trim())}>{t("確定")}</button>
    </form> : <>
      {user && <div className="template-actions">
        <button type="button" disabled={!canManage} onClick={() => begin("add")}>＋ {t(labels.add)}</button>
        <button type="button" disabled={!canManage} onClick={() => isTauri() ? void perform(() => update({ kind: "import" })) : file.current?.click()}>{t("ZIPを読み込む")}</button>
        <input hidden type="file" accept=".zip,application/zip" ref={file} onChange={event => {
          const zip = event.target.files?.[0]; event.target.value = "";
          if (zip) void perform(() => update({ kind: "import" }, undefined, zip));
        }} />
        <button type="button" disabled={!canManage || !library?.entries.length} onClick={() => void perform(() => update({ kind: "export", ids: checked }))}>
          {checked.length ? t("選択をZIPに書き出す") + " (" + checked.length + ")" : t("すべてをZIPに書き出す")}
        </button>
      </div>}
      <footer>
        {user && <button type="button" disabled={!canManage || !selected} onClick={() => begin("rename")}>{t(labels.rename)}</button>}
        <button type="button" disabled={!canManage || !selected} onClick={() => begin("duplicate")}>{t(labels.duplicate)}</button>
        {user && <>
          <button type="button" disabled={!canManage || !selected} onClick={() => begin("overwrite")}>{t(labels.overwrite)}</button>
          <button type="button" disabled={!canManage || !selected} onClick={() => begin("delete")}>{t(labels.delete)}</button>
        </>}
        <span className="template-spacer" />
        <button type="button" disabled={busy || !selected} onClick={() => void perform(() => applyEntry(true))}>{t("挿入")}</button>
        <button type="button" className="primary" disabled={busy || !selected} onClick={() => void perform(() => applyEntry(false))}>{t("新規作成")}</button>
      </footer>
    </>}
  </dialog>;
}
