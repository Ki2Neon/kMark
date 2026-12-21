import {
  useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent, type ReactNode,
} from "react";
import {
  canTogglePanel, PRESENTER_PANELS, reduceDock, toggleDock, type PanelId, type PresenterDockPayload,
} from "../../adapters/browser/presenterDock";
import { t } from "../../i18n";
import {
  computeDockGeometry, findDockTarget, resizeAction, TAB_HEIGHT,
  type Bounds, type Divider, type DockGroup,
} from "./presenterDockGeometry";
import "./presenterDock.css";

type PresenterDockProps = {
  layout: PresenterDockPayload;
  onChange: (layout: PresenterDockPayload) => void;
  panels: Record<PanelId, ReactNode>;
  labels: Record<PanelId, string>;
};

type Point = { x: number; y: number };
type Drag = {
  id: number;
  origin: Point;
  anchor: HTMLElement;
  moved: boolean;
} & ({ kind: "tab"; panel: PanelId } | { kind: "divider"; divider: Divider });

function resizePosition(drag: Drag & { kind: "divider" }, { x, y }: Point) {
  const { divider, origin } = drag;
  const delta = divider.horizontal ? x - origin.x : y - origin.y;
  return divider.position + delta;
}

function targetAt(canvas: HTMLElement, geometry: ReturnType<typeof computeDockGeometry>, panel: PanelId, point: Point) {
  const { left, top } = canvas.getBoundingClientRect();
  const hit = document.elementFromPoint(point.x, point.y);
  if (!hit || !canvas.contains(hit)) return null;
  const tab = hit.closest<HTMLElement>("[data-dock-tab]");
  const rect = tab?.getBoundingClientRect();
  return findDockTarget(geometry, panel, point.x - left, point.y - top, tab && rect
    ? { panel: tab.dataset.dockTab as PanelId, rect: {
      left: rect.left - left, top: rect.top - top, width: rect.width, height: rect.height,
    } }
    : null);
}

export function PresenterDock({ layout, onChange, panels, labels }: PresenterDockProps) {
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const frame = useRef<number | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [preview, setPreview] = useState<Bounds | null>(null);
  const [draft, setDraft] = useState<PresenterDockPayload | null>(null);
  const geometry = useMemo(() => computeDockGeometry(draft ?? layout, viewport), [draft, layout, viewport]);

  useLayoutEffect(() => {
    const element = host.current!;
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  function cancel() {
    const current = drag.current;
    drag.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (current?.anchor.hasPointerCapture(current.id)) current.anchor.releasePointerCapture(current.id);
    setPreview(null);
    setDraft(null);
  }

  useEffect(() => {
    const cancelOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && drag.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
      }
    };
    window.addEventListener("keydown", cancelOnEscape, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", cancelOnEscape, true);
      window.removeEventListener("blur", cancel);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, []);

  function begin(event: PointerEvent<HTMLElement>, item: PanelId | Divider) {
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId, anchor: event.currentTarget,
      origin: { x: event.clientX, y: event.clientY }, moved: false,
      ...(typeof item === "string" ? { kind: "tab", panel: item } : { kind: "divider", divider: item }),
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    const canvas = event.currentTarget;
    const point = { x: event.clientX, y: event.clientY };
    if (!current.moved && Math.hypot(point.x - current.origin.x, point.y - current.origin.y) < 4) return;
    current.moved = true;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (current.kind === "divider") {
        const action = resizeAction(current.divider, resizePosition(current, point));
        setDraft(action ? reduceDock(layout, action) : null);
        return;
      }
      const target = targetAt(canvas, geometry, current.panel, point);
      if (!target || target.marker) {
        setPreview(target?.marker ?? null);
        return;
      }
      // Removing the source can collapse a split. Use the proposed layout
      // to show the actual destination bounds without moving any content.
      const next = computeDockGeometry(reduceDock(layout, target.action), viewport);
      setPreview(next.groups.find(group => group.active === current.panel)?.rect ?? null);
    });
  }

  function select(panel: PanelId) {
    if (!geometry.groups.some(group => group.active === panel)) {
      onChange(reduceDock(layout, { type: "select", panel }));
    }
  }

  function resize(divider: Divider, position: number) {
    const action = resizeAction(divider, position);
    if (action) onChange(reduceDock(layout, action));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    cancel();
    if (event.type !== "pointerup") return;
    const point = { x: event.clientX, y: event.clientY };
    if (current.kind === "divider") {
      if (current.moved) resize(current.divider, resizePosition(current, point));
    } else if (current.moved) {
      const target = targetAt(event.currentTarget, geometry, current.panel, point);
      if (target) onChange(reduceDock(layout, target.action));
    } else {
      select(current.panel);
    }
  }

  function tabKey(event: KeyboardEvent, group: DockGroup, panel: PanelId) {
    const delta = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (delta === 0 && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    event.stopPropagation();
    const tabs = group.tabs;
    const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (tabs.indexOf(panel) + delta + tabs.length) % tabs.length;
    const target = tabs[index];
    if (target === panel) return;
    if (event.shiftKey) {
      const zone = index < tabs.indexOf(panel) ? "before" : "after";
      onChange(reduceDock(layout, { type: "place", panel, target, zone }));
    } else {
      select(target);
      document.getElementById(id + "-tab-" + target)?.focus();
    }
  }

  function dividerKey(event: KeyboardEvent, divider: Divider) {
    const { horizontal, min, max, length, position } = divider;
    const delta = event.key === (horizontal ? "ArrowLeft" : "ArrowUp") ? -1
      : event.key === (horizontal ? "ArrowRight" : "ArrowDown") ? 1 : 0;
    if (!delta && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === "Home" ? min : event.key === "End" ? max : position + length * 0.05 * delta;
    resize(divider, next);
  }

  return <div ref={host} className="presenter-dock">
    <div className="presenter-dock__canvas" style={geometry.extent}
      onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      {geometry.groups.map(group => <div className="presenter-dock__bar" role="tablist"
        key={group.tabs.slice().sort().join("-")} style={{ ...group.rect, height: TAB_HEIGHT }}>
        {group.tabs.map(panel => <div key={panel} className="presenter-dock__tab"
          data-dock-tab={panel} data-selected={panel === group.active}>
          <button type="button" role="tab" aria-selected={panel === group.active}
            tabIndex={panel === group.active ? 0 : -1} id={id + "-tab-" + panel}
            aria-controls={id + "-panel-" + panel} title={labels[panel]}
            onPointerDown={event => begin(event, panel)}
            onKeyDown={event => tabKey(event, group, panel)}
            onClick={event => {
              // Pointer clicks commit via finish(). Only synthesize keyboard/AT activation here.
              if (!event.detail) select(panel);
            }}>
            <span>{labels[panel]}</span>
          </button>
          <button type="button" className="presenter-dock__close"
            aria-label={t("非表示") + " " + labels[panel]} title={t("非表示")}
            disabled={!canTogglePanel(layout, panel)} onClick={() => onChange(toggleDock(layout, panel))}>×</button>
        </div>)}
      </div>)}
      {/* Stable siblings retain the same video/3D DOM nodes when a tab is moved or hidden. */}
      {PRESENTER_PANELS.map(panel => {
        const group = geometry.groups.find(item => item.tabs.includes(panel));
        const selected = group?.active === panel;
        const rect = group?.rect ?? geometry.extent;
        return <div key={panel} className="presenter-dock__panel" data-panel={panel}
          role="tabpanel" id={id + "-panel-" + panel} aria-label={labels[panel]}
          inert={!selected} aria-hidden={!selected}
          style={{
            ...rect, top: rect.top + TAB_HEIGHT, height: rect.height - TAB_HEIGHT,
            visibility: selected ? "visible" : "hidden",
          }}>{panels[panel]}</div>;
      })}
      {geometry.dividers.map(divider => <div
        key={divider.before + "-" + divider.after}
        className="presenter-dock__divider" role="separator" tabIndex={0}
        aria-label={labels[divider.before] + " / " + labels[divider.after]}
        aria-orientation={divider.horizontal ? "vertical" : "horizontal"}
        aria-valuemin={Math.round(divider.min * 100 / divider.length)}
        aria-valuemax={Math.round(divider.max * 100 / divider.length)}
        aria-valuenow={Math.round(divider.position * 100 / divider.length)}
        style={divider.rect}
        onPointerDown={event => begin(event, divider)}
        onKeyDown={event => dividerKey(event, divider)}
        onDoubleClick={() => resize(divider, divider.length / 2)}
      />)}
      {preview && <div aria-hidden="true" className="presenter-dock__drop" style={preview} />}
    </div>
  </div>;
}
