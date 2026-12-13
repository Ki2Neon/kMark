import { useRef, useState, useSyncExternalStore } from "react";
import { t, useUiLanguage } from "../../i18n";
import {
  getCodePreferences, setCodePreferences, subscribeCodePreferences,
} from "../../features/code/preferences";
import { changeIndent, importGrammar, matchingLanguages, updateGrammar } from "../../features/code/settings";
import { defaultIndent } from "../../features/code/regions";
import { hasCodeSnippets } from "../../features/code/support";
import { MenuIcon } from "./MenuIcon";
import "./codeSettingsPanel.css";

const controls = [
  ["autoIndent", "自動インデント"],
  ["closeBrackets", "括弧の自動補完"],
  ["autoComplete", "コードの入力候補"],
] as const;
const engines = { codemirror: "CodeMirror", shiki: "Shiki", builtin: "組み込み", custom: "TextMate" };
const saveError = "コード設定を保存できない。空き容量と保存権限を確認";

export function CodeSettingsPanel({ onBack }: { readonly onBack: () => void }) {
  useUiLanguage();
  const state = useSyncExternalStore(subscribeCodePreferences, getCodePreferences);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("javascript");
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const languages = matchingLanguages(query, state.grammars);
  const language = languages.find(item => item.id === selection) ?? languages[0];
  const id = language?.id;
  const grammar = state.grammars.find(item => item.id === id);
  const override = state.indents[id];
  const indent = override ?? defaultIndent(id ?? "");

  function change(apply: () => void) {
    try {
      apply();
      setRemoveId(null);
      setError("");
    } catch {
      setError(saveError);
    }
  }

  async function addGrammar(file: File) {
    setRemoveId(null);
    try {
      const added = await importGrammar(file);
      setQuery("");
      setSelection(added.id);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof DOMException) ? reason.message : saveError);
    }
  }

  return <section className="section section--menu menu-section code-settings" aria-label={t("コードブロック")}>
    <div className="menu-section__stack-header">
      <button type="button" className="menu-section__back-button" onClick={onBack}>
        <MenuIcon name="arrow-left" /><span>{t("戻る")}</span>
      </button>
      <h2 className="menu-section__stack-title">{t("コードブロック")}</h2>
    </div>
    {controls.map(([key, label]) =>
      <label key={key} className="code-settings__check">
        <input type="checkbox" checked={state[key]} onChange={event => {
          const enabled = event.currentTarget.checked;
          change(() => setCodePreferences({ ...state, [key]: enabled }));
        }} />
        {t(label)}
      </label>)}

    <div className="code-settings__import">
      <button type="button" onClick={() => picker.current?.click()}>{t("TextMate 文法を追加")}</button>
      <input ref={picker} type="file" hidden accept=".json,application/json" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void addGrammar(file);
      }} />
      <small>{t("ローカルの JSON ファイルのみ（最大 1 MiB）")}</small>
    </div>
    {error && <p role="alert" className="menu-section__field-error">{t(error)}</p>}
    <h3>{t("対応言語")} <span>{languages.length}</span></h3>
    <input type="search" className="menu-section__search-input" value={query}
      aria-label={t("言語を検索")} placeholder={t("名前・識別子・別名で検索")}
      onChange={event => { setQuery(event.currentTarget.value); setSelection(""); setRemoveId(null); }} />
    {language && <>
      <select size={5} aria-label={t("対応言語")} value={id}
        onChange={event => { setSelection(event.currentTarget.value); setRemoveId(null); }}>
        {languages.map(item => <option key={item.id} value={item.id}>
          {item.name} · {item.id}
          {item.engine === "custom" && state.grammars.some(g => g.id === item.id && !g.enabled) ? " · " + t("無効") : ""}
        </option>)}
      </select>
      <dl>
        <dt>{t("別名")}</dt><dd>{language.aliases.join(", ") || "—"}</dd>
        <dt>{t("色分け")}</dt><dd>{t(engines[language.engine])}</dd>
        <dt>{t("コードの入力支援")}</dt>
        <dd>{[t("識別子候補"), language.cm && t("構文解析"), hasCodeSnippets(id) && t("スニペット")].filter(Boolean).join(" · ")}</dd>
      </dl>
      <h3>{t("この言語のインデント")} <span>{id}</span></h3>
      <div className="code-settings__indent">
        <select aria-label={t("この言語のインデント")} value={indent.useTabs ? "tabs" : "spaces"}
          onChange={event => change(() => changeIndent(id, { ...indent, useTabs: event.currentTarget.value === "tabs" }))}>
          <option value="spaces">{t("スペース")}</option>
          <option value="tabs">{t("タブ")}</option>
        </select>
        <label>{t("インデント幅")}
          <select value={indent.width}
            onChange={event => change(() => changeIndent(id, { ...indent, width: Number(event.currentTarget.value) }))}>
            {Array.from({ length: 8 }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        {override ? <button type="button" onClick={() => change(() => changeIndent(id, null))}>
          {t("自動判定に戻す")}
        </button> : <small>{t("自動判定")}</small>}
      </div>
      {grammar && <div className="code-settings__import">
        <label className="code-settings__check">
          <input type="checkbox" checked={grammar.enabled}
            onChange={() => change(() => updateGrammar(id, !grammar.enabled))} />
          {t("この文法を有効にする")}
        </label>
        {removeId === id ? <>
          <span>{t("この文法とインデント設定を削除する")}</span>
          <button type="button" onClick={() => setRemoveId(null)}>{t("キャンセル")}</button>
          <button type="button" onClick={() => change(() => updateGrammar(id, null))}>{t("削除")}</button>
        </> : <button type="button" onClick={() => setRemoveId(id)}>{t("文法を削除")}</button>}
      </div>}
    </>}
  </section>;
}
