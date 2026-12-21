import { useEffect, useState, type KeyboardEvent } from "react";
import { searchSavedMemos } from "../../adapters/tauri/tauriMemoGateway";
import { previewLibraryDocument, searchRecentFiles } from "../../adapters/tauri/tauriLibrary";
import type { RecentFile } from "../../domain/recentFiles";
import { t } from "../../i18n";
import { LibraryPreview, type LibraryPreviewControls } from "./LibraryPreview";
import { MenuIcon } from "./MenuIcon";

type Props = LibraryPreviewControls & {
  tab: "recent" | "memos";
  directory: string | null;
  revision?: number;
  recentFiles: readonly RecentFile[];
  busy: boolean;
  onOpen: (file: RecentFile) => void;
  onFolder: (path: string) => void;
};

/** Remount for a new path or memo revision so a stale read cannot replace the selection. */
function FilePreview({ file, ...controls }: LibraryPreviewControls & { file: RecentFile }) {
  const [content, setContent] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void previewLibraryDocument(file.filePath).then(
      text => { if (active) setContent(text); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [file.filePath]);
  if (failed) return <p role="alert">{t("プレビューを表示できません。")}</p>;
  if (content === undefined) return <p role="status">…</p>;
  if (content === null) return <p role="status">{t("大きなファイルのため、開いて内容を確認してください。")}</p>;
  return <LibraryPreview entry={{ name: file.fileName, content }} {...controls} />;
}

function useFiles({ tab, directory, revision, recentFiles }: Props, query: string) {
  const [result, setResult] = useState<{
    key: string;
    files: readonly RecentFile[];
    error?: string;
  }>();
  const cached = tab === "recent" && !query;
  const key = JSON.stringify([tab, directory, revision, query]);
  useEffect(() => {
    if (cached) return;
    let active = true;
    const timer = window.setTimeout(() => {
      const request = tab === "memos" ? searchSavedMemos(query) : searchRecentFiles(query);
      void request.then(files => {
        if (active) setResult({ key, files });
      }, () => {
        const error = tab === "memos" ? "保存したメモを検索できませんでした。" : "最近開いたファイルの読込に失敗しました。";
        if (active) setResult({ key, files: [], error });
      });
    }, query ? 150 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [cached, key, tab, query, recentFiles]);
  if (cached) return { files: recentFiles, error: undefined };
  return result?.key === key ? result : undefined;
}

export function LibraryFiles(props: Props) {
  const { tab, busy, revision, onOpen, onFolder } = props;
  const [query, setQuery] = useState("");
  const [path, setPath] = useState("");
  const result = useFiles(props, query.trim());
  const files = result?.files ?? [];
  const selected = files.find(file => file.filePath === path) ?? files[0];
  const memo = tab === "memos";
  const placeholder = t(memo ? "ファイル名・本文を検索" : "ファイル名・パスを検索");
  const empty = memo ? (query.trim() ? "一致するメモなし" : "保存したメモなし")
    : (query.trim() ? "一致する項目なし" : "履歴なし");

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (!selected || busy || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) onOpen(selected);
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const next = files.indexOf(selected) + (event.key === "ArrowUp" ? -1 : 1);
    const button = event.currentTarget.querySelectorAll<HTMLButtonElement>("li button")[next];
    if (button) {
      setPath(files[next].filePath);
      button.focus();
    }
  }

  return <>
    <div className="template-layout library-files">
      <aside onKeyDown={navigate}>
        <input type="search" value={query} disabled={busy} placeholder={placeholder}
          aria-label={memo ? t("メモのファイル名と本文を検索") : placeholder}
          onChange={event => { setQuery(event.currentTarget.value); setPath(""); }} />
        {!result ? <p role="status">{t("検索中")}</p>
          : result.error ? <p role="alert">{t(result.error)}</p>
          : !files.length ? <p role="status">{t(empty)}</p> :
          <ul className="template-list" aria-label={t(memo ? "保存したメモ一覧" : "最近開いた項目")}>
            {files.map(file => <li key={file.filePath}>
              <button type="button" title={file.filePath} aria-pressed={file === selected}
                disabled={busy} onClick={() => setPath(file.filePath)}
                onFocus={() => setPath(file.filePath)} onDoubleClick={() => onOpen(file)}>
                <span className="template-name">{file.fileName}</span>
                {!memo && <small dir="auto">{file.filePath}</small>}
              </button>
            </li>)}
          </ul>}
      </aside>
      <section className="template-preview" aria-label={t("プレビュー")}>
        {selected && <FilePreview key={JSON.stringify([selected.filePath, revision])} file={selected}
          mode={props.mode} onModeChange={props.onModeChange} />}
      </section>
    </div>
    <footer className="library-file-actions">
      <button type="button" disabled={busy || !selected} onClick={() => onFolder(selected.filePath)}>
        <MenuIcon name="folder" />{t("保存先フォルダーを開く")}
      </button>
      <span className="template-spacer" />
      <button type="button" className="primary" disabled={busy || !selected}
        onClick={() => onOpen(selected)}>{t("開く")}</button>
    </footer>
  </>;
}
