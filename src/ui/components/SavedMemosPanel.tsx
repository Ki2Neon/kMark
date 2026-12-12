import { useEffect, useState } from "react";
import { t, useUiLanguage } from "../../i18n";
import { searchSavedMemos, type MemoFile } from "../../adapters/tauri/tauriMemoGateway";
import { MenuIcon } from "./MenuIcon";

type SavedMemosPanelProps = {
  readonly directory: string | null;
  readonly revision: number;
  readonly onBack: () => void;
  readonly onOpen: (memo: MemoFile) => void;
};

export function SavedMemosPanel({ directory, revision, onBack, onOpen }: SavedMemosPanelProps) {
  useUiLanguage();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    readonly requestKey: string;
    readonly memos: readonly MemoFile[];
    readonly error: string | null;
  } | null>(null);
  const normalizedQuery = query.trim();
  const requestKey = JSON.stringify([directory, revision, normalizedQuery]);
  const currentResult = result?.requestKey === requestKey ? result : null;

  useEffect(() => {
    let disposed = false;
    const timeoutId = window.setTimeout(() => {
      void searchSavedMemos(normalizedQuery).then(
        (memos) => {
          if (!disposed) {
            setResult({ requestKey, memos, error: null });
          }
        },
        (error: unknown) => {
          if (!disposed) {
            const message = error instanceof Error ? error.message : "保存したメモを検索できませんでした。";
            setResult({ requestKey, memos: [], error: message });
          }
        },
      );
    }, normalizedQuery === "" ? 0 : 150);
    return () => {
      disposed = true;
      window.clearTimeout(timeoutId);
    };
  }, [normalizedQuery, requestKey]);

  return (
    <section className="section section--menu menu-section" aria-label={t("保存したメモ")}>
      <div className="menu-section__stack-header">
        <button type="button" className="menu-section__back-button" onClick={onBack}>
          <MenuIcon name="arrow-left" />
          <span>{t("戻る")}</span>
        </button>
        <div className="menu-section__stack-title-block">
          <h2 className="menu-section__stack-title">{t("保存したメモ")}</h2>
        </div>
      </div>
      <div className="menu-section__search" role="search">
        <input
          type="search"
          className="menu-section__search-input"
          aria-label={t("メモのファイル名と本文を検索")}
          placeholder={t("ファイル名・本文を検索")}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </div>
      {currentResult === null ? (
        <p className="menu-section__empty" role="status">{t("検索中")}</p>
      ) : currentResult.error !== null ? (
        <p className="menu-section__empty" role="alert">{t(currentResult.error)}</p>
      ) : currentResult.memos.length === 0 ? (
        <p className="menu-section__empty">{t(normalizedQuery === "" ? "保存したメモなし" : "一致するメモなし")}</p>
      ) : (
        <ul className="menu-section__recent-list" aria-label={t("保存したメモ一覧")}>
          {currentResult.memos.map((memo) => (
            <li key={memo.filePath}>
              <button
                type="button"
                className="menu-section__recent-item"
                title={memo.filePath}
                onClick={() => onOpen(memo)}
              >
                <MenuIcon name="document" />
                <span className="menu-section__recent-item-text">
                  <span className="menu-section__recent-file-name">{memo.fileName}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
