import {
  useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState,
} from "react";
import { readHelpLanguage, writeHelpLanguage } from "../../adapters/browser/browserHelpContent";
import type { ShortcutOverrides } from "../../domain/shortcuts";
import { searchHelp } from "../../features/help/catalog";
import type { HelpLanguage, HelpTopic } from "../../features/help/types";
import { HelpIcon, HelpMarkdown, HelpSamples, HelpShortcuts } from "./HelpContent";
import { childTopics, homeTopic, initialNavigation, navigate, topicFor, topicPath } from "./helpNavigation";
import { helpLabels, helpLanguages, isHelpLanguage, languageNames } from "./helpLabels";
import "./helpScreen.css";

export type HelpScreenProps = {
  readonly initialTopic: string;
  readonly navigationVersion?: number;
  readonly initialLanguage?: HelpLanguage;
  readonly connected: boolean;
  readonly onInsert: (exampleId: string) => Promise<boolean>;
  readonly shortcutOverrides: ShortcutOverrides;
};

type TreeProps = {
  language: HelpLanguage;
  current: string;
  expanded: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
};

function TopicTree({ parent = "", ...tree }: TreeProps & { parent?: string }) {
  return (
    <ul className="help-tree">
      {childTopics(parent).map(topic => {
        const { id } = topic;
        const hasChildren = childTopics(id).length > 0;
        const expanded = tree.expanded.has(id);
        const title = topic.title[tree.language];
        const toggleLabel = helpLabels[tree.language].toggle(title, expanded);
        return (
          <li key={id}>
            <div className="help-tree__row" data-current={tree.current === id}>
              {hasChildren ? (
                <button type="button" aria-label={toggleLabel} aria-expanded={expanded} onClick={() => tree.onToggle(id)}>
                  <HelpIcon name="next" />
                </button>
              ) : <i aria-hidden="true" />}
              <button type="button" data-help-link={id} aria-current={tree.current === id ? "page" : undefined}
                onClick={() => tree.onOpen(id)} title={title}>
                {title}
              </button>
            </div>
            {hasChildren && expanded && <TopicTree parent={id} {...tree} />}
          </li>
        );
      })}
    </ul>
  );
}

function crosslinks(ids: readonly string[]) {
  return ids.flatMap(id => {
    const topic = topicFor(id);
    return topic ? [topic] : [];
  });
}

function TopicLinks({ title, topics, language, onOpen }: {
  title: string; topics: readonly HelpTopic[]; language: HelpLanguage; onOpen: (id: string) => void;
}) {
  if (!topics.length) return null;
  return (
    <nav className="help-links" aria-label={title}>
      <h2>{title}</h2>
      <div>
        {topics.map(topic => (
          <button type="button" key={topic.id} data-help-link={topic.id} onClick={() => onOpen(topic.id)}>
            {topic.title[language]}<HelpIcon name="next" />
          </button>
        ))}
      </div>
    </nav>
  );
}

function SearchResults({ results, current, language, onOpen }: {
  results: readonly HelpTopic[]; current: string; language: HelpLanguage; onOpen: (id: string) => void;
}) {
  const labels = helpLabels[language];
  return (
    <>
      <div role="status" className="help-index__label">
        {labels.count(results.length)}
      </div>
      {!results.length && <p className="help-index__empty">
        {labels.empty}
      </p>}
      <ul className="help-results">
        {results.map(topic => (
          <li key={topic.id}>
            <button type="button" aria-current={topic.id === current ? "page" : undefined}
              data-help-link={topic.id} onClick={() => onOpen(topic.id)}>
              <span>{topic.title[language]}</span>
              {topic.parent && <small>{topicFor(topic.parent)?.title[language]}</small>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** This viewer owns only navigation and display state. The editor validates
 * the opaque example ID and applies any requested insertion to its document. */
export function HelpScreen({
  initialTopic, navigationVersion, initialLanguage, onInsert, connected, shortcutOverrides,
}: HelpScreenProps) {
  const [language, setLanguage] = useState<HelpLanguage>(() => initialLanguage ?? readHelpLanguage());
  const [nav, dispatch] = useReducer(navigate, initialTopic, initialNavigation);
  const [query, setQuery] = useState("");
  const [showIndex, setShowIndex] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const index = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const labels = helpLabels[language];
  const { title, back, forward, home, contents, search: searchLabel } = labels;
  const current = nav.history[nav.position];
  const trail = topicPath(current);
  const hasQuery = Boolean(query.trim());
  const results = useMemo(() => query.trim() ? searchHelp(query.trim(), language) : [], [query, language]);
  const canBack = nav.position > 0;
  const canForward = nav.position < nav.history.length - 1;
  function chooseLanguage(language: HelpLanguage) {
    setLanguage(language);
    writeHelpLanguage(language);
  }
  const open = useCallback((id: string) => {
    dispatch({ type: "open", id });
    setShowIndex(false);
    article.current?.scrollTo(0, 0);
  }, []);
  const navigateTopic = useCallback((id: string) => {
    setQuery("");
    open(id);
  }, [open]);
  const move = useCallback((step: -1 | 1) => {
    setQuery("");
    setShowIndex(false);
    dispatch({ type: "move", step });
  }, []);

  useEffect(() => {
    navigateTopic(initialTopic);
  }, [initialTopic, navigationVersion, navigateTopic]);
  useEffect(() => {
    document.title = current.title[language] + " · " + title;
    document.documentElement.lang = language;
  }, [current, title, language]);
  useLayoutEffect(() => {
    article.current?.scrollTo(0, 0);
  }, [current]);
  useLayoutEffect(() => {
    if (!hasQuery) index.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [current, language, showIndex, hasQuery]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented) return;
      const key = event.key;
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "k") {
        event.preventDefault();
        setShowIndex(true);
        requestAnimationFrame(() => {
          search.current?.focus();
          search.current?.select();
        });
      } else if (event.altKey && (key === "ArrowLeft" || key === "ArrowRight")) {
        event.preventDefault();
        move(key === "ArrowLeft" ? -1 : 1);
      } else if (key === "Escape") {
        if (hasQuery) setQuery("");
        else setShowIndex(false);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [hasQuery, move]);

  const reference = trail[0].id === "reference";
  const children = childTopics(current.id);
  const chapterLinks = children.filter(child => !current.body[language].includes("(#" + child.id + ")"));
  const related = crosslinks(current.related ?? []).filter(item => !children.includes(item));
  return (
    <div className="help-screen" lang={language}>
      <div className="help-layout" data-show-index={showIndex}>
        <header className="help-header">
          <button type="button" className="help-header__menu" aria-label={contents} aria-expanded={showIndex}
            onClick={() => setShowIndex(value => !value)}>
            <HelpIcon name={showIndex ? "close" : "menu"} />
          </button>
          <div className="help-brand"><HelpIcon name="book" />{title}</div>
          <nav aria-label={labels.history} className="help-history">
            <button type="button" aria-label={back} title={back + " (Alt+←)"} disabled={!canBack} onClick={() => move(-1)}>
              <HelpIcon name="back" />
            </button>
            <button type="button" aria-label={forward} title={forward + " (Alt+→)"} disabled={!canForward} onClick={() => move(1)}>
              <HelpIcon name="forward" />
            </button>
            <button type="button" aria-label={home} title={home} onClick={() => navigateTopic(homeTopic.id)}>
              <HelpIcon name="home" />
            </button>
          </nav>
          <div className="help-language" role="group" aria-label={labels.language}>
            {helpLanguages.map(lang => (
              <button type="button" key={lang} data-help-language={lang} lang={lang}
                aria-pressed={language === lang} onClick={() => chooseLanguage(lang)}>
                {languageNames[lang]}
              </button>
            ))}
          </div>
          <select className="help-language-select" value={language} aria-label={labels.language}
            onChange={event => {
              const lang = event.currentTarget.value;
              if (isHelpLanguage(lang)) chooseLanguage(lang);
            }}>
            {helpLanguages.map(lang => <option key={lang} lang={lang} value={lang}>{languageNames[lang]}</option>)}
          </select>
        </header>

        <nav className="help-index" aria-label={contents}>
          <div className="help-search">
            <HelpIcon name="search" />
            <input ref={search} data-help-search="" type="search" aria-label={searchLabel} placeholder={searchLabel}
              autoComplete="off" spellCheck={false} value={query} onChange={event => {
                setQuery(event.currentTarget.value);
                index.current?.scrollTo(0, 0);
              }}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter" && results.length) open(results[0].id);
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  index.current?.querySelector<HTMLButtonElement>("[data-help-link]")?.focus();
                }
              }} />
            {query ? (
              <button type="button" aria-label={labels.clear} onClick={() => {
                setQuery("");
                search.current?.focus();
              }}><HelpIcon name="close" /></button>
            ) : <kbd>{/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>}
          </div>
          <div className="help-index__list" ref={index} onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            const links = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-help-link]"));
            const position = links.findIndex(item => item === event.target);
            if (position < 0) return;
            event.preventDefault();
            if (event.key === "ArrowUp" && position === 0) search.current?.focus();
            else links[position + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
          }}>
            {hasQuery ? <SearchResults results={results} current={current.id} language={language} onOpen={open} />
              : <>
                <div className="help-index__label">{contents}</div>
                <TopicTree current={current.id} expanded={nav.expanded} language={language}
                  onOpen={open} onToggle={id => dispatch({ type: "toggle", id })} />
              </>}
          </div>
        </nav>

        <main className="help-reader" ref={article}>
          <article data-help-topic={current.id}>
            <nav className="help-path" aria-label={labels.breadcrumbs}>
              <button type="button" onClick={() => navigateTopic(homeTopic.id)}>{title}</button>
              {trail.map(item => (
                <span key={item.id}>
                  <HelpIcon name="next" />
                  {item === current ? <span aria-current="page">{item.title[language]}</span> :
                    <button type="button" onClick={() => navigateTopic(item.id)}>{item.title[language]}</button>}
                </span>
              ))}
            </nav>
            <h1 aria-live="polite">{current.title[language]}</h1>
            <div className={reference ? "help-reference" : undefined}>
              <HelpMarkdown source={current.body[language]} onNavigate={navigateTopic} />
            </div>
            {current.id === "shortcuts" && <HelpShortcuts language={language} overrides={shortcutOverrides} />}
            <HelpSamples topic={current} language={language} onNavigate={navigateTopic} connected={connected} onInsert={onInsert} />
            <TopicLinks title={labels.children} topics={chapterLinks}
              language={language} onOpen={navigateTopic} />
            <TopicLinks title={labels.related} topics={related}
              language={language} onOpen={navigateTopic} />
          </article>
        </main>
      </div>
    </div>
  );
}
