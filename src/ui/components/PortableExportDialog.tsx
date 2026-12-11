import { useEffect, useRef } from "react";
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

const decimal = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 2 });

function sizeLabel(bytes: number): string {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${decimal.format(bytes / 1_000)} KB`;
  return `${decimal.format(bytes / 1_000_000)} MB`;
}

export function PortableExportDialog({ state, onCancel, onSave }: PortableExportDialogProps) {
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
      <h2 id="portable-export-title">ポータブルHTMLを書き出す</h2>
      {state.phase === "preparing" ? <p role="status">図と同梱ファイルを準備中…</p> : null}
      {review ? (
        <>
          <div className="portable-export__sizes">
            <span>素材合計（重複を除く） <strong>{sizeLabel(review.totalBytes)}</strong></span>
            <span>推定HTMLサイズ <strong>{sizeLabel(review.estimatedHtmlBytes)}</strong></span>
          </div>
          {review.entries.length > 0 ? (
            <div className="portable-export__inventory" tabIndex={0}>
              <table aria-label="同梱ファイルと不足箇所">
                <thead>
                  <tr><th>種類</th><th>ファイル名・取得元</th><th>容量</th></tr>
                </thead>
                <tbody>
                  {review.entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{KIND_LABELS[entry.kind] ?? entry.kind}</td>
                      <td>
                        {entry.name}
                        <small>{[entry.origin, entry.location].filter(Boolean).join(" · ")}</small>
                        {entry.issue && <span className="portable-export__issue">{entry.issue}</span>}
                      </td>
                      <td>{entry.size === null ? "—" : sizeLabel(entry.size)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p>同梱する素材はありません。</p>}
          {review.large && (
            <p role="alert" className="portable-export__issue">
              素材が100 MBを超えています（{decimal.format(review.totalBytes)} B）。開くときに時間がかかる場合があります。
            </p>
          )}
          {missing > 0 && (
            <p role="alert" className="portable-export__issue">
              同梱できない項目が{missing}件あります。保存すると該当箇所に代替表示を入れます。
            </p>
          )}
        </>
      ) : null}
      {error && <p role="alert" className="portable-export__issue">{error}</p>}
      <div className="portable-export__actions">
        <button type="button" disabled={saving} onClick={onCancel}>
          {state.phase === "failed" ? "閉じる" : "中止"}
        </button>
        {review && (
          <button type="button" disabled={saving} onClick={onSave}>
            {saving ? "保存中…" : missing > 0 ? "代替表示付きで保存" : review.large ? "続行して保存" : "保存先を選択"}
          </button>
        )}
      </div>
    </dialog>
  );
}
