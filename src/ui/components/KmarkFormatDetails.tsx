import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { KmarkFormatting } from "../../adapters/editor/codeMirrorKmarkFormatting";
import type { KmarkFormatInspection, KmarkFormatScope } from "../../domain/kmarkFormat";
import { findKmarkParamSpec } from "../../features/kmark-completion/schema/kmarkParamSpecs";
import { parameterLocale } from "../../features/help/parameterLocale";
import type { KmarkParamGroup, KmarkParamSpec } from "../../features/kmark-completion/core/types";
import { t, useUiLanguage } from "../../i18n";
import { FormatIcon } from "./KmarkFormatIcon";

const groups: Record<KmarkParamGroup, string> = {
  text: "文字", paragraph: "段落・枠・寸法", layout: "レイアウト", heading: "見出し番号",
  toc: "目次", table: "表", image: "画像", video: "動画", model: "3D モデル",
  mermaid: "Mermaid", page: "用紙・印刷", style: "スタイル", dummy: "ダミー",
};

/**
 * Panels that behave as a workbench: applying a parameter keeps them open so
 * further parameters can be set in a row. Every other panel closes on the first
 * applied edit. The set is keyed by the toolbar panel name.
 */
export const stickyPanels: ReadonlySet<string> = new Set(["details"]);

/** No group means that a search spans all categories. */
export type DetailsSelection = { group?: KmarkParamGroup; name: string; search: string };
export type FieldDraft = { value?: string; scope: KmarkFormatScope | "header" | "heading" };
export type RatioDraft = { axis: string; table?: string; layout?: string };
export type DetailsSession = {
  selection?: DetailsSelection;
  fields: Map<string, FieldDraft>;
  // Ratios depend on a particular table or layout. A revision or selection
  // change creates a new inspection, so stale drafts cannot mask its widths.
  ratios: WeakMap<KmarkFormatInspection, RatioDraft>;
  panelScroll: number;
  listScroll: number;
};

// The window's app root outlives the document and both toolbar mounts. The
// mobile helper itself is a portal in document.body, outside that root.
// Never retain editor handles, document contents or DOM references in drafts.
const sessions = new WeakMap<HTMLElement | KmarkFormatting, DetailsSession>();
export function detailsSession(anchor: HTMLElement, formatting: KmarkFormatting): DetailsSession {
  const owner = anchor.ownerDocument.getElementById("root") ?? formatting;
  let session = sessions.get(owner);
  if (!session) {
    session = { fields: new Map(), ratios: new WeakMap(), listScroll: 0, panelScroll: 0 };
    sessions.set(owner, session);
  }
  return session;
}

/** Only explicit edits and submitted values are remembered. An untouched
 * control reflects the current selection on every visit. */
export function useDetailDraft<T>(saved: T | undefined, current: T, store: (next?: T) => void) {
  const [draft, setDraft] = useState(saved);
  const update = (next?: T) => {
    store(next);
    setDraft(next);
  };
  return { draft: draft ?? current, update, reset: () => update() };
}

function moveButton(event: KeyboardEvent<HTMLElement>, vertical: boolean) {
  if (event.nativeEvent.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  const rowWidth = vertical ? 1 : buttons.filter(button => button.offsetTop === buttons[0].offsetTop).length;
  const columns = rowWidth === buttons.length ? 1 : rowWidth;
  const next = event.key === "ArrowDown" ? index + columns : event.key === "ArrowUp" ? index - columns
    : event.key === "ArrowLeft" && !vertical ? index - 1 : event.key === "ArrowRight" && !vertical ? index + 1
    : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : null;
  if (next === null) return;
  event.preventDefault();
  const button = buttons[Math.max(0, Math.min(next, buttons.length - 1))];
  button.click();
  button.focus();
}

export function DetailsCategories({ group, resultGroup, availableGroups, choose }: {
  group?: KmarkParamGroup;
  resultGroup?: KmarkParamGroup;
  availableGroups: readonly string[];
  choose: (group: KmarkParamGroup) => void;
}) {
  return <div className="kmark-details__groups" role="toolbar" aria-label={t("書式の分類")}
    onKeyDown={event => moveButton(event, false)}>
    {(Object.keys(groups) as KmarkParamGroup[]).map(key => {
      const unavailable = !availableGroups.includes(key);
      const label = t(groups[key]);
      return <button key={key} type="button" data-group={key} aria-pressed={key === group}
        aria-current={key === resultGroup || undefined}
        data-unavailable={unavailable || undefined} aria-description={unavailable ? t("対象外") : undefined}
        title={unavailable ? label + " · " + t("対象外") : label} aria-label={label}
        tabIndex={key === (group ?? resultGroup ?? "text") ? 0 : -1} onClick={() => choose(key)}>
        <FormatIcon name={key} />
      </button>;
    })}
  </div>;
}

type DetailOption = { spec: KmarkParamSpec; available: boolean };

/** Project the two ordered partitions onto the current category or localized search. */
export function detailOptions(details: KmarkFormatInspection["details"], group: KmarkParamGroup | undefined,
    matches?: (spec: KmarkParamSpec) => boolean): DetailOption[] {
  const options: DetailOption[] = [];
  const media = group === "image" || group === "video";
  for (const available of [true, false]) {
    for (const key of available ? details.available : details.unavailable) {
      const spec = findKmarkParamSpec(key);
      if (!spec || (matches && !matches(spec))) continue;
      // Placement edits the selected child, but is also discoverable under Layout.
      if (!group || spec.group === group || (group === "layout" && (key === "layout_align" || key === "layout_valign"))) {
        options.push({ spec, available });
      } else if (media && spec.group === "paragraph" && spec.contexts.includes(group)) {
        options.push({ spec, available: available && details.availableGroups.includes(group) });
      }
    }
    if (group === "table" && available === details.tableRatio) {
      const spec = findKmarkParamSpec("ratio")!;
      if (!matches || matches(spec)) options.push({ spec, available });
    }
  }
  return options;
}

export function DetailsList({ id, session, group, search, selected, options, choose }: {
  id: string;
  session: DetailsSession;
  group?: KmarkParamGroup;
  search: string;
  selected?: KmarkParamSpec;
  options: readonly DetailOption[];
  choose: (name: string) => void;
}) {
  const language = useUiLanguage();
  const listRef = useRef<HTMLDivElement>(null);
  const previous = useRef(session.selection);
  useLayoutEffect(() => {
    const list = listRef.current!;
    list.scrollTop = session.listScroll;
    return () => {
      session.listScroll = list.scrollTop;
    };
  }, [session]);

  useLayoutEffect(() => {
    const list = listRef.current!;
    const name = selected?.name ?? "";
    const prior = previous.current;
    const next = { group, search, name };
    previous.current = session.selection = next;
    if (prior && prior.group === group && prior.search === search && prior.name === name) return;
    if (!prior || prior.group !== group || prior.search !== search) list.scrollTop = 0;
    const active = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!active) return;
    const top = active.offsetTop;
    const bottom = top + active.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [group, search, selected, session]);

  return <div className="kmark-details__picker">
    <div className="kmark-details__category">
      <strong>{group ? t(groups[group]) : t("検索結果")}</strong>
      <span>{options.length}</span>
    </div>
    <div className="kmark-details__list" id={id} ref={listRef} role="listbox" aria-label={t("パラメータ")}
      onKeyDown={event => moveButton(event, true)}>
      {options.map(({ spec, available }) => {
        const active = spec.name === selected?.name;
        const label = parameterLocale(spec.name, language)?.label ?? spec.label;
        const unavailable = !available;
        return <button type="button" key={spec.name} role="option" aria-selected={active}
          data-parameter={spec.name} data-unavailable={unavailable || undefined}
          aria-description={unavailable ? t("対象外") : undefined}
          title={unavailable ? label + " · " + t("対象外") : label}
          tabIndex={active ? 0 : -1} onClick={() => choose(spec.name)}>
          <span>{label}</span><code>{spec.name}</code>
        </button>;
      })}
    </div>
    {!options.length && <span className="kmark-details__empty" role="status">{t("一致する項目なし")}</span>}
  </div>;
}
