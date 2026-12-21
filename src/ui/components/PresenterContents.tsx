import {
  memo, useCallback, useId, useLayoutEffect, useRef, useState,
  type MouseEvent, type ReactNode,
} from "react";
import { canTogglePanel, defaultDock, isPanelVisible, PRESENTER_PANELS, toggleDock } from "../../adapters/browser/presenterDock";
import {
  hasKmarkModelViewers, resetAllKmarkModelViewerCameras, resetKmarkModelViewerCamera,
} from "../../adapters/browser/browserModelRenderer";
import type {
  PresentationActionPayload, PresentationStatePayload, PresenterPreferencesPayload,
} from "../../contracts/generated";
import type { PresenterPage } from "../../domain/presenter";
import { t, useUiLanguage } from "../../i18n";
import { MenuIcon } from "./MenuIcon";
import { PresenterDock } from "./PresenterDock";
import { PresenterPageView } from "./PresenterPages";
import { PresenterSettings, settingsLabels, type SettingsKind } from "./PresenterSettings";
import "./presenterContents.css";

export type PresenterContentsProps = {
  readonly title: string;
  readonly pages: readonly PresenterPage[];
  readonly state: PresentationStatePayload;
  readonly preferences: PresenterPreferencesPayload;
  readonly update: (patch: Partial<PresenterPreferencesPayload>) => void;
  readonly dispatch: (action: PresentationActionPayload) => void;
  readonly current: ReactNode;
  readonly comments: readonly string[];
  readonly monitors: readonly { index: number; name: string }[] | null;
  readonly monitor: number | null;
  readonly onMonitor: (monitor: number | null) => void;
  readonly onProject: () => void;
  readonly busy: boolean;
};

type Menu = "view" | "slides" | "timer" | "current";
type Popup = {
  readonly kind: Menu;
  readonly x: number;
  readonly y: number;
  readonly trigger?: HTMLElement;
  readonly model?: HTMLElement | null;
  readonly hasModels?: boolean;
};
type OpenMenu = (event: MouseEvent<HTMLElement>, kind: Menu) => void;

function PopupMenu({ anchor, title, close, children }: {
  anchor: Popup; title: string; close: () => void; children: ReactNode;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = menu.current!;
    const { width, height } = node.getBoundingClientRect();
    node.style.left = Math.max(6, Math.min(anchor.x, window.innerWidth - width - 6)) + "px";
    node.style.top = Math.max(6, Math.min(anchor.y, window.innerHeight - height - 6)) + "px";
    const previous = document.activeElement;
    node.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true });
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !node.contains(event.target) && !anchor.trigger?.contains(event.target)) close();
    };
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("resize", close);
      if (node.contains(document.activeElement) && previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [anchor, close]);
  return <div ref={menu} className="presenter-popup" role="menu" aria-label={title}
    onContextMenu={event => event.preventDefault()}
    onClick={event => { if ((event.target as Element).closest("button")) close(); }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === "Tab" || event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
      const index = items.indexOf(event.target as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1
        : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
      if (next !== null && items.length) {
        event.preventDefault();
        items[(next + items.length) % items.length].focus();
      }
    }}>{children}</div>;
}

function Item({ label, checked, disabled, checkbox, run }: {
  label: string; checked?: boolean; disabled?: boolean; checkbox?: boolean; run: () => void;
}) {
  return <button type="button" role={checked === undefined ? "menuitem" : checkbox ? "menuitemcheckbox" : "menuitemradio"}
    aria-checked={checked} disabled={disabled} onClick={run}>
    {checked ? <MenuIcon name="check" /> : <span />}{label}
  </button>;
}

type SlidesProps = Pick<PresenterContentsProps, "pages" | "dispatch"> &
  Pick<PresenterPreferencesPayload, "listLayout" | "listMode" | "size"> & {
    index: number; locked: boolean; openMenu: OpenMenu;
  };

// Keep the inexpensive list slots in document order. Only nearby slots mount paper content.
const Slides = memo(function Slides({ pages, index, locked, dispatch, listLayout, listMode, size, openMenu }: SlidesProps) {
  useUiLanguage();
  const list = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const [visible, setVisible] = useState<ReadonlySet<number>>(new Set());
  useLayoutEffect(() => {
    const node = list.current!;
    if (listMode === "numbers") return;
    const observer = new IntersectionObserver(entries => {
      setVisible(previous => {
        const next = new Set(previous);
        for (const entry of entries) {
          const i = Number((entry.target as HTMLElement).dataset.slide);
          if (entry.isIntersecting) next.add(i);
          else next.delete(i);
        }
        return next;
      });
    }, { root: node, rootMargin: "180px" });
    for (const child of node.children) observer.observe(child);
    return () => observer.disconnect();
  }, [pages.length, listMode]);
  useLayoutEffect(() => {
    const node = list.current!;
    const selected = node.children[index] as HTMLElement | undefined;
    if (!selected) return;
    let frame = 0;
    const center = () => {
      frame = 0;
      // Equal edge space lets the first, last and only sheet reach the center.
      const horizontal = listLayout === "horizontal";
      const rail = node.parentElement!;
      const edge = horizontal ? (rail.clientWidth - selected.offsetWidth) / 2
        : (rail.clientHeight - selected.offsetHeight) / 2;
      node.style.setProperty("--edge-space", Math.max(0, edge) + "px");
      node.scrollTo(horizontal ? selected.offsetLeft - edge : 0, horizontal ? 0 : selected.offsetTop - edge);
    };
    center();
    const observer = new ResizeObserver(() => { if (!frame) frame = requestAnimationFrame(center); });
    observer.observe(node.parentElement!);
    observer.observe(selected);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      node.style.removeProperty("--edge-space");
    };
  }, [index, listLayout, listMode, size, pages.length]);

  return <div ref={list} className="presenter-slides" data-layout={listLayout} data-mode={listMode} data-size={size}
    onContextMenu={event => openMenu(event, "slides")} tabIndex={0} role="listbox" aria-label={t("スライド一覧")}
    aria-orientation={listLayout === "horizontal" ? "horizontal" : "vertical"}
    aria-disabled={locked} aria-activedescendant={pages.length ? prefix + index : undefined}>
    {pages.map((page, i) => <div id={prefix + i} key={i} role="option" data-slide={i} aria-selected={i === index}
      aria-label={t("スライド {n}").replace("{n}", String(i + 1))}
      onClick={locked ? undefined : () => dispatch({ type: "select", index: i })}>
      {listMode === "thumbnails" && <div className="presenter-slide-thumb" inert>
        {(i === index || visible.has(i)) && <PresenterPageView page={page} fit="page" thumbnail />}
      </div>}
      <span>{i + 1}</span>
    </div>)}
  </div>;
});

function durationText(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return parts.map(n => String(n).padStart(2, "0")).join(":");
}

function DurationDialog({ duration, save, close }: {
  duration: number; save: (duration: number) => void; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(durationText(duration));
  // Accept 90:00 as well as 1:30:00. In the three-field form minutes must be below 60.
  const parts = text.trim().split(":");
  const valid = (parts.length === 2 || parts.length === 3) &&
    parts.every((value, i) => /^\d+$/u.test(value) && (!i || Number(value) < 60));
  const seconds = valid ? parts.reduce((sum, value) => sum * 60 + Number(value), 0) : 0;
  const canSave = seconds >= 1 && seconds <= 359999;
  useLayoutEffect(() => {
    const node = ref.current!;
    node.showModal();
    node.querySelector("input")?.select();
    return () => node.close();
  }, []);
  return <dialog ref={ref} className="presenter-duration" aria-label={t("カウントダウン時間")}
    onCancel={close} onKeyDown={event => {
      event.stopPropagation();
      if (event.key === "Escape" && !event.nativeEvent.isComposing) { event.preventDefault(); close(); }
    }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (canSave) { save(seconds); close(); }
    }}>
      <label>{t("カウントダウン時間")}
        <input type="text" value={text} aria-describedby="presenter-time-hint" aria-invalid={!canSave}
          onChange={event => setText(event.currentTarget.value)} autoComplete="off" />
      </label>
      <div id="presenter-time-hint">{t("分:秒 または 時:分:秒（1秒〜99:59:59）")}</div>
      <footer>
        <button type="button" onClick={close}>{t("キャンセル")}</button>
        <button type="submit" disabled={!canSave}>{t("保存")}</button>
      </footer>
    </form>
  </dialog>;
}

function Timer({ state: { timer, projecting }, dispatch, openMenu }: Pick<PresenterContentsProps, "state" | "dispatch"> & {
  openMenu: OpenMenu;
}) {
  const elapsed = Math.floor(timer.elapsedMs / 1000);
  const down = timer.mode === "down";
  const seconds = down ? Math.max(0, timer.duration - elapsed) : elapsed;
  const expired = down && seconds === 0;
  const running = timer.startedAtMs !== null;
  const started = timer.elapsedMs > 0;
  const status = expired ? "時間終了" : running ? "計測中" : timer.autoStart ? "ページ移動で開始"
    : started ? "一時停止中" : "待機中";
  const startLabel = t(running ? "一時停止" : started && !expired ? "再開" : "開始");
  return <div className="presenter-clock" data-expired={expired} data-running={running}
    onContextMenu={event => openMenu(event, "timer")}>
    <div className="presenter-clock-inner">
      <button type="button" className="presenter-clock-mode" aria-haspopup="menu"
        onClick={event => openMenu(event, "timer")}>
        {t(down ? "カウントダウン" : "カウントアップ")}<Chevron />
      </button>
      <div className="presenter-clock-value" data-hours={seconds >= 3600} role="timer">{durationText(seconds)}</div>
      <div role="status" className="presenter-clock-status">{t(status)}</div>
      <div className="presenter-clock-actions">
        <button type="button" disabled={!projecting || expired} aria-label={startLabel} title={startLabel}
          onClick={() => dispatch({ type: running ? "pause" : "start" })}>
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
            <path d={running ? "M3 2h3.5v12H3zM9.5 2H13v12H9.5z" : "M4 2v12l10-6z"} />
          </svg><span>{startLabel}</span>
        </button>
        <button type="button" aria-label={t("リセット")} title={t("リセット")} onClick={() => dispatch({ type: "reset" })}>
          <MenuIcon name="reset" /><span>{t("リセット")}</span>
        </button>
      </div>
    </div>
  </div>;
}

function Chevron() {
  return <svg className="presenter-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
    <path d="m2.5 4.25 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>;
}

export function PresenterContents({
  title, pages, state, preferences, update, dispatch, current, comments, monitors, monitor, onMonitor, onProject, busy,
}: PresenterContentsProps) {
  useUiLanguage();
  const [popup, setPopup] = useState<Popup | null>(null);
  const [durationOpen, setDurationOpen] = useState(false);
  const [settings, setSettings] = useState<SettingsKind | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setPopup(null), []);
  const openMenu = useCallback<OpenMenu>((event, kind) => {
    event.preventDefault();
    const trigger = event.currentTarget;
    if (event.type === "click") {
      const rect = trigger.getBoundingClientRect();
      setPopup(old => old?.trigger === trigger ? null : { kind, trigger, x: rect.left, y: rect.bottom + 4 });
    } else {
      const model = (event.target as Element).closest<HTMLElement>(".kmark-model-viewer");
      const hasModels = kind === "current" && hasKmarkModelViewers(trigger);
      setPopup({ kind, model, hasModels, x: event.clientX, y: event.clientY });
    }
  }, []);
  const labels = {
    view: t("表示"), slides: t("スライド一覧"), current: t("現在スライド"), timer: t("カウンター"), comments: t("コメント"),
  };
  const { layout, listMode, listLayout, size, fit } = preferences;
  const { index, projecting } = state;
  const locked = state.highlight !== null;
  const projectLabel = t(projecting ? "プレゼン終了" : "プレゼン開始");
  return <div className="presenter-contents">
    <header className="presenter-tools">
      <button type="button" aria-haspopup="menu" aria-expanded={popup?.kind === "view"}
        onClick={event => openMenu(event, "view")}>
        <MenuIcon name="templates" />{labels.view}<Chevron />
      </button>
      {monitors !== null && <label className="presenter-output">
        <span>{t("投影先")}</span>
        <select aria-label={t("投影先")} value={monitor ?? ""} disabled={busy}
          onChange={event => onMonitor(event.target.value === "" ? null : Number(event.target.value))}>
          <option value="">{t("自動")}</option>
          {monitors.map(item => <option key={item.index} value={item.index}>{item.name}</option>)}
        </select>
      </label>}
      <span className="presenter-title" title={title}>{title}</span>
      <div className="presenter-move">
        <button type="button" disabled={locked || index === 0} aria-label={t("前のページ")} title={t("前のページ")}
          onClick={() => dispatch({ type: "step", delta: -1 })}><Chevron /></button>
        <span aria-live="polite">{pages.length ? index + 1 : 0} <span>/</span> {pages.length}</span>
        <button type="button" disabled={locked || index + 1 >= pages.length} aria-label={t("次のページ")} title={t("次のページ")}
          onClick={() => dispatch({ type: "step", delta: 1 })}><Chevron /></button>
      </div>
      <button type="button" className="presenter-project" data-projecting={projecting}
        aria-label={projectLabel} title={projectLabel + (projecting ? " (Esc)" : " (F5)")}
        disabled={busy || (!projecting && !pages.length)} onClick={onProject}>
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M2 3h16v11H2zM10 14v3m-4 0h8" stroke="currentColor" strokeWidth="1.5" />
          <path d={projecting ? "M7.5 6h5v5h-5z" : "M8 5.5v6l5-3z"} fill="currentColor" />
        </svg><span>{projectLabel}</span>
      </button>
    </header>
    <PresenterDock layout={layout} labels={labels} onChange={next => update({ layout: next })} panels={{
      slides: <div className="presenter-slide-rail">
        <Slides {...{ pages, index, locked, listMode, listLayout, size, dispatch, openMenu }} />
      </div>,
      current: <div ref={preview} className="presenter-current" onContextMenu={event => openMenu(event, "current")}>
        {current}
      </div>,
      timer: <Timer {...{ state, dispatch, openMenu }} />,
      comments: <div key={index} className="presenter-comments" tabIndex={0}>
        {comments.length ? comments.map((text, i) => <p key={i}>{text}</p>)
          : <span>{t("このページにコメントはありません")}</span>}
      </div>,
    }} />
    {popup && <PopupMenu anchor={popup} close={close} title={labels[popup.kind]}>
      {popup.kind === "view" && <>
        {PRESENTER_PANELS.map(panel => <Item key={panel} label={labels[panel]} checkbox checked={isPanelVisible(layout, panel)}
          disabled={!canTogglePanel(layout, panel)} run={() => update({ layout: toggleDock(layout, panel) })} />)}
        <hr />
        <Item label={t("配置を初期化")} run={() => update({ layout: defaultDock() })} />
      </>}
      {popup.kind === "slides" && <>
        <Item label={t("サムネイル")} checked={listMode === "thumbnails"} run={() => update({ listMode: "thumbnails" })} />
        <Item label={t("ページ番号のみ")} checked={listMode === "numbers"} run={() => update({ listMode: "numbers" })} />
        <hr /><div>{t("並び方")}</div>
        {(["vertical", "horizontal", "grid"] as const).map((value, i) =>
          <Item key={value} label={t(["縦並び", "横並び", "グリッド"][i])} checked={listLayout === value}
            run={() => update({ listLayout: value })} />)}
        <hr /><div>{t("サムネイルの大きさ")}</div>
        {(["small", "medium", "large"] as const).map((value, i) =>
          <Item key={value} label={t(["小", "中", "大"][i])} checked={size === value} disabled={listMode === "numbers"}
            run={() => update({ size: value })} />)}
      </>}
      {popup.kind === "timer" && <>
        <Item label={t("カウントアップ")} checked={preferences.mode === "up"} run={() => update({ mode: "up" })} />
        <Item label={t("カウントダウン")} checked={preferences.mode === "down"} run={() => update({ mode: "down" })} />
        <hr />
        <Item label={t("カウントダウン時間を設定…")} run={() => setDurationOpen(true)} />
      </>}
      {popup.kind === "current" && <>
        <Item label={t("全体表示")} checked={fit === "page"} run={() => update({ fit: "page" })} />
        <Item label={t("横幅に合わせる")} checked={fit === "width"} run={() => update({ fit: "width" })} />
        <hr />
        {(["highlight", "laser", "bindings"] as const).map(kind =>
          <Item key={kind} label={t(settingsLabels[kind])} run={() => setSettings(kind)} />)}
        {(popup.model || popup.hasModels) && <hr />}
        {popup.model && <Item label={t("3Dの視点をリセット")} run={() => popup.model && resetKmarkModelViewerCamera(popup.model)} />}
        {popup.hasModels &&
          <Item label={t("すべての3Dの視点をリセット")} run={() => preview.current && resetAllKmarkModelViewerCameras(preview.current)} />}
      </>}
    </PopupMenu>}
    {durationOpen && <DurationDialog duration={preferences.duration}
      save={duration => update({ duration, mode: "down" })} close={() => setDurationOpen(false)} />}
    {settings && <PresenterSettings kind={settings} preferences={preferences} update={update} close={() => setSettings(null)} />}
  </div>;
}
