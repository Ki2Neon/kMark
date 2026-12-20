import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t, useUiLanguage } from "../../i18n";
import "./licenseDialog.css";

const documentLanguages = {
  ja: "日本語", en: "English", "zh-CN": "简体中文", "zh-TW": "繁體中文", ko: "한국어",
  es: "Español", fr: "Français", de: "Deutsch", "pt-BR": "Português (Brasil)", ru: "Русский",
} as const;
type DocumentLanguage = keyof typeof documentLanguages;
type Policy = "terms" | "privacy";
type Entry = {
  readonly file: string;
  readonly title: string;
  readonly lang?: DocumentLanguage;
  readonly kind?: Policy;
};
type Notice = Entry & { readonly text: string | null };
const sourceFiles = new Set(["plantuml-sources/AdaML.puml.txt", "plantuml-sources/example.puml.txt"]);

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const { file, title, kind, lang } = value as Partial<Entry>;
  if (typeof file !== "string" || typeof title !== "string" || !title.trim()) return false;
  if (kind === undefined && lang === undefined) {
    return sourceFiles.has(file) || /^(?!(?:terms|privacy)-)[a-z0-9_][a-z0-9_.-]*\.txt$/iu.test(file);
  }
  return (kind === "terms" || kind === "privacy") && typeof lang === "string"
    && Object.prototype.hasOwnProperty.call(documentLanguages, lang) && file === `${kind}-${lang}.txt`;
}

/** Open only the local release's notice files. Neither upstream URLs nor
 * markup embedded in third-party terms are interpreted as instructions. */
async function readNotices(signal: AbortSignal): Promise<Notice[]> {
  const root = new URL(import.meta.env.BASE_URL + "licenses/", document.baseURI);
  if (root.origin !== window.location.origin) throw new Error("Expected a bundled asset");
  async function read(file: string) {
    const response = await fetch(new URL(file, root), { signal, redirect: "error" });
    if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw new Error(file);
    return response;
  }
  const index = await (await read("index.json")).json();
  const files: unknown = index?.files;
  if (!Array.isArray(files) || !files.every(isEntry) || new Set(files.map(entry => entry.file)).size !== files.length) {
    throw new Error("Invalid notice index");
  }
  return Promise.all(files.map(async ({ file, title, kind, lang }) => {
    try {
      const text = await (await read(file)).text();
      return { file, title, kind, lang, text: text.trim() ? text : null };
    } catch {
      // Keep the other notices accessible after an incomplete installation.
      return { file, title, kind, lang, text: null };
    }
  }));
}

/** Store only positions. Rendering every occurrence of a common word can
 * otherwise create tens of thousands of DOM nodes for a single notice. */
function findNotices(notices: readonly Notice[], query: string) {
  const results: { notice: Notice; positions: number[]; first: number }[] = [];
  const search = query ? new RegExp(query.replace(/[$.*+?^{}()|[\]\\]/gu, "\\$&"), "giu") : null;
  let count = 0;
  for (const notice of notices) {
    const positions: number[] = [];
    if (search && notice.text) {
      let match;
      while ((match = search.exec(notice.text))) positions.push(match.index);
    }
    if (!positions.length) {
      if (search && !search.test(notice.title + " " + notice.file)) continue;
      if (search) search.lastIndex = 0;
      positions.push(-1);
    }
    results.push({ notice, positions, first: count });
    count += positions.length;
  }
  return { results, count };
}

export function LicenseDialog({ onClose }: { readonly onClose: () => void }) {
  const uiLanguage = useUiLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLPreElement>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const [preferredLanguage, setPreferredLanguage] = useState<DocumentLanguage>();
  const needle = query.trim();
  const { results, count } = useMemo(() => findNotices(notices ?? [], needle), [notices, needle]);
  const active = results.find(r => current >= r.first && current < r.first + r.positions.length);
  const start = active ? active.positions[current - active.first] : -1;
  const text = active?.notice.text;
  // The visible search result takes precedence. This choice is local to this dialog.
  const kind = active?.notice.kind;
  const language = active?.notice.lang ?? preferredLanguage ?? (uiLanguage === "zh" ? "zh-CN" : uiLanguage === "vi" ? "en" : uiLanguage);
  const policyIndex = (policy: Policy, lang: DocumentLanguage) =>
    notices?.findIndex(item => item.kind === policy && item.lang === lang) ?? -1;
  const showPolicy = (policy: Policy, lang: DocumentLanguage) => {
    const index = policyIndex(policy, lang);
    if (index < 0) return;
    setPreferredLanguage(lang);
    // An unfiltered list has exactly one entry per document, in index order.
    setQuery("");
    setCurrent(index);
  };
  const move = (delta: number) => {
    if (count) setCurrent(previous => (previous + count + delta) % count);
  };

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    search.current?.focus();
    return () => element.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const publish = (items: Notice[]) => {
      if (!controller.signal.aborted) setNotices(items);
    };
    void readNotices(controller.signal).then(publish, () => publish([]));
    return () => controller.abort();
  }, [reload]);
  useLayoutEffect(() => {
    const container = body.current;
    if (!container) return;
    const mark = container.querySelector("mark");
    if (mark) mark.scrollIntoView({ block: "center" });
    else container.scrollTop = 0;
  }, [current, needle, notices]);

  return <dialog ref={dialog} className="license-dialog" aria-labelledby="license-title"
    onPointerDown={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        search.current?.select();
      }
    }}>
    <header>
      <h2 id="license-title">{t("著作権とライセンス")}</h2>
      <button type="button" aria-label={t("閉じる")} onClick={onClose}>×</button>
    </header>
    <p><strong>kMark · MIT</strong> {t("第三者の著作物にはそれぞれのライセンスを適用。")}</p>
    {notices?.some(item => item.kind) && <div className="license-dialog__policies" role="group"
      aria-label={t("利用規約とプライバシー")}>
      {(["terms", "privacy"] as const).map(policy =>
        <button type="button" key={policy} data-kind={policy} aria-pressed={kind === policy}
          disabled={policyIndex(policy, language) < 0} onClick={() => showPolicy(policy, language)}>
          {policy === "terms" ? t("利用規約と免責事項") : t("プライバシーポリシー")}
        </button>)}
      <label>
        <span>{t("文書の言語")}</span>
        <select className="license-dialog__language" value={language} onChange={event => {
          const lang = event.currentTarget.value as DocumentLanguage;
          if (kind) showPolicy(kind, lang);
          else setPreferredLanguage(lang);
        }}>
          {Object.entries(documentLanguages).map(([lang, name]) =>
            <option key={lang} value={lang} lang={lang}
              disabled={!notices.some(item => item.lang === lang && (!kind || item.kind === kind))}>{name}</option>)}
        </select>
      </label>
    </div>}
    <div className="license-dialog__tools">
      <select className="license-dialog__documents" value={active?.notice.file ?? ""}
        aria-label={t("文書一覧")} disabled={!count}
        onChange={event => {
          const result = results[event.currentTarget.selectedIndex];
          if (result.notice.lang) setPreferredLanguage(result.notice.lang);
          setCurrent(result.first);
        }}>
        {results.map(({ notice }) =>
          <option key={notice.file} value={notice.file} lang={notice.lang}>{notice.title}</option>)}
      </select>
      <div className="license-dialog__find">
        <input type="search" ref={search} value={query}
          aria-label={t("文書名と全文を検索")} placeholder={t("文書名と全文を検索")}
          onChange={event => { setCurrent(0); setQuery(event.currentTarget.value); }}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              move(event.shiftKey ? -1 : 1);
            }
          }} />
        <output>{count ? (current + 1) + " / " + count : "—"}</output>
        <button type="button" disabled={count < 2} onClick={() => move(-1)} aria-label={t("前へ")} title={t("前へ")}>↑</button>
        <button type="button" disabled={count < 2} onClick={() => move(1)} aria-label={t("次へ")} title={t("次へ")}>↓</button>
      </div>
    </div>
    <span className="visually-hidden" aria-live="polite" lang={active?.notice.lang}>{active?.notice.title}</span>
    {!notices ? <p role="status">{t("読込中")}</p>
      : !notices.length || active?.notice.text === null ? <p role="alert">
        {t("同梱文書を読み込めませんでした。")} {active?.notice.file}
        <button type="button" onClick={() => {
          search.current?.focus();
          setNotices(null);
          setReload(n => n + 1);
        }}>{t("再試行")}</button>
      </p>
      : !text ? <p role="status">{t("一致する文書なし")}</p>
      : <pre className="license-dialog__text" ref={body} tabIndex={0} aria-label={active?.notice.title} lang={active?.notice.lang}>
        {start < 0 ? text : <>{text.slice(0, start)}<mark>{text.slice(start, start + needle.length)}</mark>{text.slice(start + needle.length)}</>}
      </pre>}
  </dialog>;
}
