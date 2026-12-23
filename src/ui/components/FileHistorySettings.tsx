import { useEffect, useRef, useState } from "react";
import { getRecentFileLimit, observeFileHistory, setRecentFileLimit } from "../../adapters/tauri/tauriLibrary";
import type { RecentFileLimitPayload } from "../../contracts/generated";
import { t } from "../../i18n";

/** Commit only a complete number. Trimming on each keystroke would lose entries. */
export function FileHistorySettings() {
  const [limit, setLimit] = useState<RecentFileLimitPayload>();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    const stop = observeFileHistory(() => {
      const request = ++generation.current;
      void getRecentFileLimit().then(value => {
        if (!active || request !== generation.current) return;
        setLimit(value);
        setError("");
      }, () => {
        if (active && request === generation.current) setError("ファイル履歴の読込に失敗しました。");
      });
    });
    return () => { active = false; stop(); };
  }, []);

  function commit(input: HTMLInputElement) {
    if (!limit || draft === null || saving) return;
    setDraft(null);
    const next = input.valueAsNumber;
    if (!input.validity.valid || next === limit.value) return;
    const request = ++generation.current;
    setSaving(true);
    setError("");
    void setRecentFileLimit(next).then(value => {
      if (request === generation.current) setLimit(value);
    }, () => setError("ファイル履歴の保存に失敗しました。")).finally(() => setSaving(false));
  }

  return <div className="menu-section__group">
    <h2 className="menu-section__group-title">{t("ライブラリ")}</h2>
    <label className="menu-section__label">
      <span className="menu-section__field-label">{t("ファイル履歴の保存件数")}</span>
      <input className="menu-section__select" type="number" inputMode="numeric" required
        aria-label={t("ファイル履歴の保存件数")} disabled={!limit || saving}
        min={limit?.min} max={limit?.max} step={1} value={draft ?? limit?.value ?? ""}
        onChange={event => setDraft(event.currentTarget.value)}
        onBlur={event => commit(event.currentTarget)}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.stopPropagation();
            setDraft(null);
          }
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (event.currentTarget.reportValidity()) event.currentTarget.blur();
          }
        }} />
    </label>
    {limit && <small>{limit.min}–{limit.max} · {t("上限を超えた古い履歴は削除されます。")}</small>}
    {error && <p className="menu-section__field-error" role="alert">{t(error)}</p>}
  </div>;
}
