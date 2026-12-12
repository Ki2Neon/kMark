import { useEffect, useMemo, useRef } from "react";
import type { PortableExportReview } from "../../adapters/tauri/portableExport";
import { t, useUiLanguage } from "../../i18n";
import type { ExportDialogState } from "../hooks/usePortableExport";
import "./PortableExportDialog.css";

type PortableExportDialogProps = {
  readonly state: ExportDialogState;
  readonly onCancel: () => void;
  readonly onSave: () => void;
};

const KIND_LABELS: Record<string, string> = {
  image: "画像",
  video: "動画",
  model: "3Dモデル",
  poster: "ポスター",
  diagram: "図",
  attachment: "添付",
};

function AssetSource({ entry }: { entry: PortableExportReview["entries"][number] }) {
  let { name, origin, location, issue } = entry;
  // Only translate synthetic source labels supplied by the export resolver.
  // File names and paths may themselves be identical to UI messages.
  if (origin === "文書内データ" && name === "埋め込み素材") {
    name = t("埋め込み素材");
    origin = t("文書内データ");
  } else if (origin === "文書内の図" && entry.kind === "diagram") {
    origin = t("文書内の図");
    name = name.replace(/^図(?= \d+$|$)/u, t("図"));
  } else if (origin === "参照先不明" && issue) {
    origin = t("参照先不明");
  }
  if (location && /^\d+行$/u.test(location)) {
    location = t("{line}行").replace("{line}", location.slice(0, -1));
  }
  if (issue) {
    issue = issue.startsWith("取得失敗 HTTP ")
      ? issue.replace("取得失敗", t("取得失敗"))
      : t(issue);
  }
  return (
    <td>
      {name}
      <small>{[origin, location].filter(Boolean).join(" · ")}</small>
      {issue && <span className="portable-export__issue">{issue}</span>}
    </td>
  );
}

function sizeLabel(bytes: number, decimal: Intl.NumberFormat): string {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${decimal.format(bytes / 1_000)} KB`;
  return `${decimal.format(bytes / 1_000_000)} MB`;
}

export function PortableExportDialog({ state, onCancel, onSave }: PortableExportDialogProps) {
  const language = useUiLanguage();
  const decimal = useMemo(() => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }), [language]);
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = state.phase === "saving";
  const review = "review" in state ? state.review : null;
  const missing = review?.entries.filter((entry) => entry.issue !== null).length ?? 0;
  const error = "error" in state ? state.error : null;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      className="portable-export"
      aria-labelledby="portable-export-title"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onCancel();
      }}
    >
      <h2 id="portable-export-title">{t("ポータブルHTMLを書き出す")}</h2>
      {state.phase === "preparing" ? <p role="status">{t("図と同梱ファイルを準備中…")}</p> : null}
      {review ? (
        <>
          <div className="portable-export__sizes">
            <span>{t("素材合計（重複を除く）")} <strong>{sizeLabel(review.totalBytes, decimal)}</strong></span>
            <span>{t("推定HTMLサイズ")} <strong>{sizeLabel(review.estimatedHtmlBytes, decimal)}</strong></span>
          </div>
          {review.entries.length > 0 ? (
            <div className="portable-export__inventory" tabIndex={0}>
              <table aria-label={t("同梱ファイルと不足箇所")}>
                <thead>
                  <tr><th>{t("種類")}</th><th>{t("ファイル名・取得元")}</th><th>{t("容量")}</th></tr>
                </thead>
                <tbody>
                  {review.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{KIND_LABELS[entry.kind] ? t(KIND_LABELS[entry.kind]) : entry.kind}</td>
                      <AssetSource entry={entry} />
                      <td>{entry.size === null ? "—" : sizeLabel(entry.size, decimal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p>{t("同梱する素材はありません。")}</p>}
          {review.large && (
            <p role="alert" className="portable-export__issue">
              {t("素材が100 MBを超えています（{bytes} B）。開くときに時間がかかる場合があります。").replace("{bytes}", decimal.format(review.totalBytes))}
            </p>
          )}
          {missing > 0 && (
            <p role="alert" className="portable-export__issue">
              {t("同梱できない項目が{count}件あります。保存すると該当箇所に代替表示を入れます。").replace("{count}", String(missing))}
            </p>
          )}
        </>
      ) : null}
      {error && <p role="alert" className="portable-export__issue">{t(error)}</p>}
      <div className="portable-export__actions">
        <button type="button" disabled={saving} onClick={onCancel}>
          {t(state.phase === "failed" ? "閉じる" : "中止")}
        </button>
        {review && (
          <button type="button" disabled={saving} onClick={onSave}>
            {t(saving ? "保存中…" : missing > 0 ? "代替表示付きで保存" : review.large ? "続行して保存" : "保存先を選択")}
          </button>
        )}
      </div>
    </dialog>
  );
}
