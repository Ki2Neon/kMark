import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { copyHelpExample, renderHelpContent } from "../../adapters/browser/browserHelpContent";
import { collectKmarkDirectiveOccurrences, parseKmarkBody } from "../../domain/kmarkScopeSyntax";
import { COMMANDS, commandLabel, resolveShortcuts, type ShortcutOverrides } from "../../domain/shortcuts";
import { exampleId } from "../../features/help/catalog";
import type { HelpExample, HelpLanguage, HelpTopic } from "../../features/help/types";
import { t } from "../../i18n";
import { topicFor } from "./helpNavigation";
import { helpLabels } from "./helpLabels";
import { scopeLabels, shortcutText } from "../components/ShortcutDialog";

const glyphs = {
  book: "M10 5C7 3 4 3 2 4v12c2-1 5-1 8 1 3-2 6-2 8-1V4c-2-1-5-1-8 1v12",
  back: "M9 4l-6 6 6 6M3 10h14",
  forward: "M11 4l6 6-6 6M17 10H3",
  home: "M2 9l8-7 8 7M4 8v9h4v-5h4v5h4V8",
  menu: "M2 5h16M2 10h16M2 15h16",
  next: "M8 5l5 5-5 5",
  search: "M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0M12.5 12.5L18 18",
  close: "M5 5l10 10M15 5L5 15",
  copy: "M7 7h10v11H7zM3 14V3h10",
  insert: "M10 2v11M6 9l4 4 4-4M3 13v4h14v-4",
  check: "M3 10l5 5 9-10",
};

export function HelpIcon({ name }: { name: keyof typeof glyphs }) {
  return <svg aria-hidden="true" className="help-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

export function HelpMarkdown({ source, onNavigate, preview = false }: {
  source: string; onNavigate: (id: string) => void; preview?: boolean;
}) {
  const [rendered, setRendered] = useState<{ source: string; html: string | null }>();
  useEffect(() => {
    let current = true;
    renderHelpContent(source).then(html => {
      if (current) setRendered({ source, html });
    }, () => {
      if (current) setRendered({ source, html: null });
    });
    return () => { current = false; };
  }, [source]);
  if (rendered?.source !== source) return <div aria-busy="true" />;
  if (!rendered.html) return preview ? null : <p>{source}</p>;
  return (
    <div className={"markdown-body " + (preview ? "help-demonstration" : "help-prose")}
      onClick={event => {
        const link = event.target instanceof Element && event.target.closest("a");
        if (!link) return;
        event.preventDefault();
        const id = link.getAttribute("href")?.slice(1);
        if (id && topicFor(id)) onNavigate(id);
      }}
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  );
}

function highlightedCode(code: string) {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const item of collectKmarkDirectiveOccurrences(code)) {
    if (!item.executable) continue;
    parts.push(code.slice(from, item.commentStart));
    const ranges = parseKmarkBody(item.directiveText).nodes.map(node => ({
      start: item.rangeStart + node.nameStart, end: item.rangeStart + node.nameEnd,
    }));
    let offset = item.commentStart;
    const body: ReactNode[] = [];
    for (const { start, end } of ranges) {
      body.push(code.slice(offset, start), <b key={start}>{code.slice(start, end)}</b>);
      offset = end;
    }
    body.push(code.slice(offset, item.commentEnd));
    parts.push(<span key={item.commentStart}>{body}</span>);
    from = item.commentEnd;
  }
  parts.push(code.slice(from));
  return parts;
}

export type HelpActions = {
  connected: boolean;
  onInsert: (id: string) => Promise<boolean>;
  onNavigate: (id: string) => void;
  language: HelpLanguage;
};

function HelpSample({ example, id, language, connected, onInsert, onNavigate }: HelpActions & {
  example: HelpExample; id: string;
}) {
  const labels = helpLabels[language];
  const [status, setStatus] = useState<"idle" | "busy" | "copied" | "inserted" | "copyFailure" | "insertFailure">("idle");
  const source = useMemo(() => highlightedCode(example.code), [example.code]);
  const busy = status === "busy";
  const run = async (insert: boolean) => {
    if (busy || (insert && !connected)) return;
    setStatus("busy");
    try {
      const success = await (insert ? onInsert(id) : copyHelpExample(example.code));
      setStatus(insert ? (success ? "inserted" : "insertFailure") : (success ? "copied" : "copyFailure"));
    } catch {
      setStatus(insert ? "insertFailure" : "copyFailure");
    }
  };
  useEffect(() => {
    if (status !== "inserted" && status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2400);
    return () => window.clearTimeout(timer);
  }, [status]);
  return (
    <section className="help-sample">
      <div className="help-sample__tools">
        <strong>{labels.example}</strong>
        <button type="button" onClick={() => void run(false)} disabled={busy} data-help-copy={id}>
          <HelpIcon name={status === "copied" ? "check" : "copy"} />
          {status === "copied" ? labels.copied : labels.copy}
        </button>
        <button type="button" onClick={() => void run(true)} disabled={busy || !connected} data-help-insert={id}>
          <HelpIcon name={status === "inserted" ? "check" : "insert"} />
          {status === "inserted" ? labels.inserted : labels.insert}
        </button>
      </div>
      <pre tabIndex={0}><code>{source}</code></pre>
      <div role="status" className="help-sample__notice">
        {status === "copyFailure" ? labels.copyFailure
          : status === "insertFailure" ? labels.insertFailure
          : !connected ? labels.offline
          : null}
      </div>
      <div className="help-sample__result">
        <strong>{labels.result}</strong>
        <p>{example.result[language]}</p>
        {example.render !== false && <HelpMarkdown source={example.code} preview onNavigate={onNavigate} />}
      </div>
    </section>
  );
}

export function HelpSamples({ topic, ...actions }: HelpActions & { topic: HelpTopic }) {
  return topic.examples?.map((example, index) => {
    const id = exampleId(topic.id, index);
    return <HelpSample {...actions} key={id} example={example} id={id} />;
  });
}

export function HelpShortcuts({ language, overrides }: { language: HelpLanguage; overrides: ShortcutOverrides }) {
  const labels = helpLabels[language];
  const shortcuts = resolveShortcuts(overrides);
  const mac = /Mac|iPhone|iPad/u.test(navigator.platform);
  return (
    <table className="help-shortcuts">
      <thead><tr>
        <th>{labels.action}</th>
        <th>{labels.scope}</th>
        <th>{labels.current}</th>
      </tr></thead>
      <tbody>
        {COMMANDS.map(command => (
          <tr key={command.id} data-help-command={command.id}>
            <th scope="row">{commandLabel(command, language)}</th>
            <td>{t(scopeLabels[command.scope], language)}</td>
            <td>
              {!shortcuts[command.id].length && <span>{labels.unassigned}</span>}
              {shortcuts[command.id].map((sequence, index) => (
                <Fragment key={sequence}>
                  {index > 0 && <span>{labels.or}</span>}
                  <kbd>{shortcutText(sequence, mac)}</kbd>
                </Fragment>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
