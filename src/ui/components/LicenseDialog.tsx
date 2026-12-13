import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t, useUiLanguage } from "../../i18n";
import "./licenseDialog.css";

type Entry = { readonly file: string; readonly title: string };
type Notice = Entry & { readonly text: string | null };
const sourceFiles = new Set(["plantuml-sources/AdaML.puml.txt", "plantuml-sources/example.puml.txt"]);

function isEntry(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const { file, title } = value as Partial<Entry>;
  return typeof file === "string" && (sourceFiles.has(file) || /^[a-z0-9_][a-z0-9_.-]*\.txt$/iu.test(file))
    && typeof title === "string" && !!title.trim();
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
  return Promise.all(files.map(async ({ file, title }) => {
    try {
      const text = await (await read(file)).text();
      return { file, title, text: text.trim() ? text : null };
    } catch {
      // Keep the other notices accessible after an incomplete installation.
      return { file, title, text: null };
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
  useUiLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLPreElement>(null);
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(0);
  const needle = query.trim();
  const { results, count } = useMemo(() => findNotices(notices ?? [], needle), [notices, needle]);
  const active = results.find(r => current >= r.first && current < r.first + r.positions.length);
  const start = active ? active.positions[current - active.first] : -1;
  const text = active?.notice.text;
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
    <div className="license-dialog__tools">
      <select value={active?.notice.file ?? ""} aria-label={t("ライセンス一覧")} disabled={!count}
        onChange={event => setCurrent(results[event.currentTarget.selectedIndex].first)}>
        {results.map(({ notice }) =>
          <option key={notice.file} value={notice.file}>{notice.title}</option>)}
      </select>
      <div className="license-dialog__find">
        <input type="search" ref={search} value={query}
          aria-label={t("名前とライセンス全文を検索")} placeholder={t("名前とライセンス全文を検索")}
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
    {!notices ? <p role="status">{t("読込中")}</p>
      : !notices.length || active?.notice.text === null ? <p role="alert">
        {t("同梱ライセンスを読み込めませんでした。")} {active?.notice.file}
        <button type="button" onClick={() => { setNotices(null); setCurrent(0); setReload(n => n + 1); }}>{t("再試行")}</button>
      </p>
      : !text ? <p role="status">{t("一致するライセンスなし")}</p>
      : <pre className="license-dialog__text" ref={body} tabIndex={0} aria-label={active?.notice.title}>
        {start < 0 ? text : <>{text.slice(0, start)}<mark>{text.slice(start, start + needle.length)}</mark>{text.slice(start + needle.length)}</>}
      </pre>}
  </dialog>;
}
