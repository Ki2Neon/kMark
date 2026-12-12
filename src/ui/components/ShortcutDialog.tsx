import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  COMMANDS, commandLabel, resolveShortcuts, shortcutMatch, shortcutSequencesConflict, shortcutStroke, validateShortcut,
  type CommandSpec, type ShortcutOverrides,
} from "../../domain/shortcuts";
import { t, useUiLanguage } from "../../i18n";

const groups: Record<string, string> = {
  file: "ファイル", view: "表示設定", edit: "編集", format: "書式", kmark: "kMark",
  table: "表", preview: "プレビュー", subwindow: "サブウィンドウ", help: "ヘルプ",
};
export const scopeLabels: Record<string, string> = {
  global: "全体", editor: "エディター", kmark: "kMark", table: "表内", preview: "プレビュー", subwindow: "サブウィンドウ",
};

export function shortcutText(sequence: string, mac: boolean) {
  return sequence.replace(/Mod\+/gu, mac ? "⌘+" : "Ctrl+").replace(/ /gu, " → ");
}

type Draft = { command: CommandSpec; keys: string[]; reset?: boolean };
type DialogProps = {
  readonly mac: boolean;
  readonly overrides: ShortcutOverrides;
  readonly onChange?: (overrides: ShortcutOverrides) => unknown;
  readonly close: () => void;
};

/** Capture stays local to the dialog. Only confirmed changes reach preferences. */
export function ShortcutDialog({ mac, overrides, onChange, close }: DialogProps) {
  const language = useUiLanguage();
  const name = (command: CommandSpec) => commandLabel(command, language);
  const describe = (template: string, command: CommandSpec, sequence = "") =>
    t(template).replace("{command}", name(command)).replace("{key}", label(sequence));
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const recorder = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [resetAll, setResetAll] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const keys = resolveShortcuts(overrides);
  const label = (key: string) => shortcutText(key, mac);
  const normalized = (value: string) => value.toLowerCase().replace(/[\s→+]/gu, "");
  const needle = normalized(query);
  const filtered = COMMANDS.filter(command =>
    (!group || command.group === group) &&
    [name(command), command.labelEn, command.id, t(groups[command.group]), t(scopeLabels[command.scope]),
      ...keys[command.id], ...keys[command.id].map(label)].some(value => value && normalized(value).includes(needle)));

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    search.current?.focus();
    return () => { element.close(); };
  }, []);
  useLayoutEffect(() => { if (draft && !draft.reset) recorder.current?.focus(); }, [draft]);

  const sequence = draft?.keys.join(" ") ?? "";
  const pending = draft?.reset ? draft.command.defaults : sequence ? [sequence] : [];
  const checks = draft ? pending.map(key => validateShortcut(draft.command.id, key, overrides, mac, language)) : [];
  const conflicts = new Set(checks.flatMap(check => check.conflicts));
  if (draft?.reset) conflicts.delete(draft.command.id);
  const duplicate = draft && !draft.reset && keys[draft.command.id].some(key =>
    shortcutMatch(key, mac) === shortcutMatch(sequence, mac));
  const error = duplicate ? t("この操作に割り当て済み") : checks.find(check => check.error)?.error;
  const warning = checks.find(check => check.warning)?.warning;
  const commit = async (next: ShortcutOverrides, status: string) => {
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await onChange?.(next);
      setDraft(null);
      setResetAll(false);
      setMessage(status);
    } catch (error) {
      setSaveError(t("ショートカットの保存に失敗") + "  " + String(error));
    } finally {
      setSaving(false);
    }
  };
  function apply() {
    if (!draft || error || (!draft.reset && !sequence)) return;
    const { command } = draft;
    const next = { ...overrides };
    for (const id of conflicts) {
      next[id] = keys[id].filter(value => !pending.some(key => shortcutSequencesConflict(key, value, mac)));
    }
    if (draft.reset) delete next[command.id];
    else next[command.id] = [...(next[command.id] ?? command.defaults), sequence];
    commit(next, describe(draft.reset ? "{command}を既定に戻した" : "{command}に {key} を追加", command, sequence));
  }
  function capture(event: KeyboardEvent<HTMLButtonElement>) {
    if (saving || !draft || draft.reset || event.key === "Escape" || event.nativeEvent.isComposing) return;
    // Tab is a possible table binding. Once captured, allow Tab to move to the action buttons.
    if (event.key === "Tab" && (draft.keys.length || !["table", "subwindow"].includes(draft.command.scope))) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const stroke = shortcutStroke(event.nativeEvent, mac);
    if (stroke) setDraft({ ...draft, keys: draft.keys.length === 1 ? [...draft.keys, stroke] : [stroke] });
  }
  function cancel() {
    setSaveError("");
    setDraft(null);
    setResetAll(false);
  }
  return (
    <dialog ref={dialog} className="shortcut-dialog" aria-label={t("キーボードショートカット")}
      onCancel={event => {
        event.preventDefault();
        if (saving) return;
        if (draft || resetAll) cancel();
        else close();
      }}>
      <header>
        <h2>{t("キーボードショートカット")}</h2>
        <button type="button" aria-label={t("ショートカット設定を閉じる")} disabled={saving} onClick={close}>×</button>
      </header>
      {saveError && <p role="alert" className="shortcut-warning">{saveError}</p>}
      {draft || resetAll ? <section className="shortcut-dialog__edit">
        <h3>{draft ? name(draft.command) : t("すべての割り当てを既定に戻す")}</h3>
        {draft && !draft.reset ? <>
          <p>{t("使うキーを押す。2段階の操作は続けて次のキーを押す。")}</p>
          <button type="button" className="shortcut-recorder" ref={recorder}
            aria-label={t("ショートカットを記録")} onKeyDown={capture}>
            {sequence ? <kbd>{label(sequence)}</kbd> : t("キー入力待ち")}
          </button>
          <button type="button" onClick={() => setDraft({ ...draft, keys: [] })}>{t("入力し直す")}</button>
        </> : <p>{resetAll ? t("追加したキーと解除した割り当てをすべてリセットする。") :
          t("既定の割り当て") + "  " + (pending.map(label).join(" / ") || t("なし"))}</p>}
        {error && <p role="alert" className="shortcut-warning">{error}</p>}
        {warning && <p className="shortcut-warning">{warning}</p>}
        {conflicts.size > 0 && <div role="alert" className="shortcut-warning">
          {t("次の割り当てと競合。再割り当てで該当するキーを解除")}
          <ul>{COMMANDS.filter(command => conflicts.has(command.id)).map(command =>
            <li key={command.id}>{name(command)}　{keys[command.id].filter(current =>
              pending.some(key => shortcutSequencesConflict(key, current, mac))).map(label).join(" / ")}</li>)}</ul>
        </div>}
        <footer>
          <button type="button" onClick={cancel} disabled={saving}>{t("キャンセル")}</button>
          <button type="button" className="shortcut-primary" disabled={saving || !!error || (!resetAll && !draft?.reset && !sequence)}
            onClick={() => resetAll ? commit({}, t("すべて既定に戻した")) : apply()}>
            {t(conflicts.size ? "再割り当て" : draft?.reset || resetAll ? "既定に戻す" : "割り当て")}
          </button>
        </footer>
      </section> : <>
        <div className="shortcut-dialog__filters">
          <input ref={search} value={query} type="search" placeholder={t("操作名・キーで検索")} aria-label={t("ショートカットを検索")}
            onChange={event => setQuery(event.target.value)} />
          <select value={group} aria-label={t("操作の分類")} onChange={event => setGroup(event.target.value)}>
            <option value="">{t("すべての操作")}</option>
            {Object.entries(groups).map(([key, name]) => <option value={key} key={key}>{t(name)}</option>)}
          </select>
        </div>
        <ul className="shortcut-dialog__list" inert={saving}>
          {filtered.map(command => <li key={command.id}>
            <div><strong>{name(command)}</strong><small>{t(scopeLabels[command.scope])}</small></div>
            <div className="shortcut-dialog__keys">
              {keys[command.id].map(sequence => <button type="button" key={sequence}
                aria-label={describe("{command} の {key} を解除", command, sequence)} title={t("割り当てを解除")}
                onClick={() => commit({ ...overrides, [command.id]: keys[command.id].filter(k => k !== sequence) },
                  describe("{command} から {key} を解除", command, sequence))}>
                <kbd>{label(sequence)}</kbd> ×
              </button>)}
              {!keys[command.id].length && <small>{t("未割当")}</small>}
            </div>
            <div>
              <button type="button" aria-label={describe("{command} に割り当てを追加", command)}
                onClick={() => setDraft({ command, keys: [] })}>{t("＋ 追加")}</button>
              <button type="button" aria-label={describe("{command} を既定に戻す", command)} disabled={!(command.id in overrides)}
                onClick={() => setDraft({ command, keys: [], reset: true })}>{t("既定")}</button>
            </div>
          </li>)}
          {!filtered.length && <li>{t("一致する操作なし")}</li>}
        </ul>
        <footer>
          <span role="status">{message || t("{count} 件").replace("{count}", String(filtered.length))}</span>
          <button type="button" disabled={saving || !Object.keys(overrides).length} onClick={() => setResetAll(true)}>
            {t("すべて既定に戻す")}
          </button>
        </footer>
      </>}
    </dialog>
  );
}
