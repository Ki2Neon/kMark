import { useEffect, useMemo, useRef, useState } from "react";
import type { TemplateActionPayload, TemplateResultPayload } from "../../contracts/generated";
import { templateAction, type TemplateDocument, type TemplateSource } from "../../adapters/browser/browserTemplates";
import { isTauri } from "../../runtime/runtime";
import type { LibraryTab } from "../../domain/library";
import type { PreviewDisplayMode } from "../../domain/preview";
import type { RecentFile } from "../../domain/recentFiles";
import { rememberLibraryTab } from "../../adapters/browser/browserLibrary";
import { openMarkdownDocumentFolder } from "../../adapters/tauri/tauriLibrary";
import { getSampleTemplates, matchesSample } from "../../features/templates/samples";
import { formatLabel, LibraryPreview } from "./LibraryPreview";
import { LibraryFiles } from "./LibraryFiles";
import { libraryTabs } from "./libraryTabs";
import { MenuIcon } from "./MenuIcon";
import { t, useUiLanguage } from "../../i18n";
import "./TemplateDialog.css";

type Props = {
  tab: LibraryTab;
  initialPreviewMode: PreviewDisplayMode;
  onTabChange: (tab: LibraryTab) => void;
  onOpen: (file: RecentFile) => Promise<boolean>;
  openError?: string | null;
  recentFiles: readonly RecentFile[];
  memoDirectory: string | null;
  savedMemosRevision?: number;
  initialName: string;
  onClose: () => void;
  confirmDiscard: () => boolean;
  prepare: (kind: "new" | "insert" | "capture", assets: boolean) => Promise<TemplateSource | null>;
  apply: (source: TemplateSource, insert: boolean, doc: TemplateDocument) => Promise<void>;
};
type Edit = "add" | "duplicate" | "rename" | "overwrite" | "delete";
const labels = {
  add: "現在の文書から追加", duplicate: "複製", rename: "名称変更", overwrite: "現在の文書で上書き", delete: "削除",
};

export default function LibraryDialog({
  tab, onTabChange, onOpen, openError, recentFiles, memoDirectory, savedMemosRevision,
  initialName, initialPreviewMode, onClose, prepare, apply, confirmDiscard,
}: Props) {
  const language = useUiLanguage();
  const templates = tab === "templates";
  const samples = useMemo(() => templates ? getSampleTemplates(language) : [], [language, templates]);
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [library, setLibrary] = useState<TemplateResultPayload>();
  const [mode, onModeChange] = useState(initialPreviewMode);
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
    const target = window.matchMedia("(pointer: fine)").matches
      ? 'input[type="search"]' : '[data-library-tab][aria-pressed="true"]';
    el.querySelector<HTMLElement>(target)?.focus();
    return () => el.close();
  }, []);
  useEffect(() => { rememberLibraryTab(tab); }, [tab]);
  useEffect(() => {
    if (!templates || library) return;
    let disposed = false;
    void templateAction({ kind: "list" }, "").then(result => {
      if (!disposed && result) setLibrary(result);
    }, reason => { if (!disposed) setError(String(reason)); });
    return () => { disposed = true; };
  }, [templates, library]);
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
  function openFile(file: RecentFile) {
    if (locked || !confirmDiscard()) return;
    void perform(async () => {
      if (await onOpen(file)) onClose();
    });
  }
  function selectTab(next: LibraryTab) {
    if (locked || next === tab) return;
    setError("");
    onTabChange(next);
  }
  return <dialog ref={dialog} className="template-dialog" aria-label={t("ライブラリ")}
    onCancel={e => { e.preventDefault(); if (!busy) { if (edit) setEdit(undefined); else onClose(); } }}>
    <header>
      <div className="library-tabs" role="toolbar" aria-label={t("ライブラリ")} onKeyDown={event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const buttons = [...event.currentTarget.querySelectorAll("button")];
        const offset = event.key === "ArrowLeft" ? -1 : 1;
        const next = buttons[(buttons.indexOf(event.target as HTMLButtonElement) + offset + buttons.length) % buttons.length];
        next.focus();
        next.click();
      }}>
        {libraryTabs.map(item => (savedMemosRevision !== undefined || item.id === "templates") &&
          <button type="button" key={item.id} data-library-tab={item.id}
            aria-pressed={tab === item.id} disabled={locked} tabIndex={item.id === tab ? 0 : -1}
            onClick={() => selectTab(item.id)}>
            <MenuIcon name={item.icon} /><span>{t(item.label)}</span>
          </button>)}
      </div>
      <button type="button" className="library-close" aria-label={t("閉じる")} onClick={onClose} disabled={busy}>×</button>
    </header>
    {!templates ? <>
      {(error || openError) && <div role="alert">{error || t(openError ?? "")}</div>}
      <LibraryFiles key={tab} tab={tab} recentFiles={recentFiles} directory={memoDirectory}
        mode={mode} onModeChange={onModeChange}
        revision={savedMemosRevision} busy={busy} onOpen={openFile}
        onFolder={path => void perform(() => openMarkdownDocumentFolder(path))} />
    </> : <>
      <nav aria-label={t("テンプレート")}>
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
          {selected ? <LibraryPreview key={selected.id + language + library?.version} entry={selected}
            mode={mode} onModeChange={onModeChange} /> :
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
    </>}
  </dialog>;
}
