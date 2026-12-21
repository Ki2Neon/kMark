import type {
  PresenterHighlightPayload, PresenterHighlightShapePayload, PresenterMouseBindingsPayload, PresenterMouseActionPayload,
} from "../../contracts/generated";
import { preparePresenterModelButton } from "./browserModelRenderer";

type Point = { x: number; y: number };
type Options = {
  bindings: PresenterMouseBindingsPayload;
  shape: PresenterHighlightShapePayload;
  laserMode: "hold" | "toggle";
  readonly highlight: PresenterHighlightPayload | null;
  onSelect: (region: PresenterHighlightPayload | null) => void;
  onPan: (x: number, y: number) => void;
  onDraft: (region: PresenterHighlightPayload | null) => void;
  onLaser: (point: Point | null) => void;
};

type Press = {
  id: number;
  button: number;
  action: PresenterMouseActionPayload | "menu" | "return" | "pan" | "ignore";
  target: Element;
  x: number;
  y: number;
  dragging: boolean;
  pan?: { origin: Point; dx: number; dy: number };
};

const DRAG_THRESHOLD = 5;
const PAN_DEADBAND = 2;
const buttons = ["left", "middle", "right"] as const;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

function consume(event: Event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

function dragThresholdPassed(press: Press, event: PointerEvent) {
  return press.dragging || Math.hypot(event.clientX - press.x, event.clientY - press.y) >= DRAG_THRESHOLD;
}

/** The paper rect includes the current scroll, fit and animation transforms.
 * Construct circles in screen space before mapping to the two paper axes. */
function region(rect: DOMRect, press: Press, event: PointerEvent, shape: Options["shape"]): PresenterHighlightPayload | null {
  const x1 = clamp((press.x - rect.left) / rect.width);
  const y1 = clamp((press.y - rect.top) / rect.height);
  const x2 = clamp((event.clientX - rect.left) / rect.width);
  const y2 = clamp((event.clientY - rect.top) / rect.height);
  const w = Math.abs(x1 - x2) * rect.width;
  const h = Math.abs(y1 - y2) * rect.height;
  const side = Math.min(w, h);
  if (side < 1) return null;
  const width = (shape === "circle" ? side : w) / rect.width;
  const height = (shape === "circle" ? side : h) / rect.height;
  return { shape, x: clamp((x1 + x2 - width) / 2), y: clamp((y1 + y2 - height) / 2), width, height };
}

function seek(video: HTMLVideoElement, event: PointerEvent) {
  const bounds = video.getBoundingClientRect();
  if (bounds.width && Number.isFinite(video.duration)) {
    video.currentTime = video.duration * clamp((event.clientX - bounds.left) / bounds.width);
  }
}

/** Only installed on the presenter. Keep the button's meaning fixed from
 * pointerdown to pointerup, even if Shift or the zoom state changes meanwhile. */
export function connectPresenterPointers(root: HTMLElement, options: Options) {
  const listeners = new AbortController();
  const capture = { capture: true, signal: listeners.signal };
  let press: Press | null = null;
  let laserOn = false;
  let visible = false;
  let menu: MouseEvent | undefined;

  function paper() {
    const rect = root.querySelector(".preview-section__page-scale")?.getBoundingClientRect();
    return rect?.width && rect.height ? rect : null;
  }

  function laser(event?: PointerEvent) {
    if (event && laserOn) {
      const rect = paper();
      const viewport = root.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (rect && x >= Math.max(viewport.left, rect.left) && x <= Math.min(viewport.right, rect.right)
          && y >= Math.max(viewport.top, rect.top) && y <= Math.min(viewport.bottom, rect.bottom)) {
        visible = true;
        options.onLaser({ x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height });
        return;
      }
    }
    if (visible) options.onLaser(null);
    visible = false;
  }

  function down(event: PointerEvent) {
    if (event.pointerType === "touch" || press || !(event.target instanceof Element)) return;
    const { button, target, shiftKey } = event;
    const binding = options.bindings[buttons[button]];
    if (!binding) return;
    let action: Press["action"] = binding;
    if (button === 2) {
      if (options.highlight) {
        if (!shiftKey && action !== "select") action = "return";
      } else if (root.querySelector('.presenter-effects[data-phase="returning"]')) {
        action = "ignore";
      } else if (shiftKey) action = "menu";
    }
    if (options.highlight && action === "select") action = "pan";
    // The browser's native media controls require a real primary button.
    if (button === 0 && shiftKey && target instanceof HTMLVideoElement) return;
    if (action === "interact") {
      if (button === 0) return;
      if (target instanceof HTMLCanvasElement) {
        preparePresenterModelButton(target, event);
        event.preventDefault();
        return;
      }
    }
    consume(event);
    press = { id: event.pointerId, button, action, target, x: event.clientX, y: event.clientY, dragging: false };
    if (action === "pan" && options.highlight) press.pan = { origin: options.highlight, dx: 0, dy: 0 };
    if (event.isTrusted) root.setPointerCapture(event.pointerId);
    if (action === "laser" && options.laserMode === "hold") {
      laserOn = true;
      laser(event);
    }
  }

  // Measure against the press, never the moving paper edge or a delayed IPC
  // response. Reject small reversals independently on each screen axis.
  function pan(current: Press, event: PointerEvent) {
    const anchor = current.pan;
    if (!anchor || !options.highlight) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    const moveX = Math.abs(dx - anchor.dx) >= PAN_DEADBAND;
    const moveY = Math.abs(dy - anchor.dy) >= PAN_DEADBAND;
    if (!moveX && !moveY) return;
    const rect = paper();
    if (!rect) return;
    if (moveX) anchor.dx = dx;
    if (moveY) anchor.dy = dy;
    options.onPan(anchor.origin.x - anchor.dx / rect.width, anchor.origin.y - anchor.dy / rect.height);
  }

  function move(event: PointerEvent) {
    if (laserOn) laser(event);
    if (!press || event.pointerId !== press.id) return;
    consume(event);
    press.dragging = dragThresholdPassed(press, event);
    if (!press.dragging) return;
    if (press.action === "pan") {
      root.dataset.panning = "true";
      pan(press, event);
    } else if (press.action === "select") {
      const rect = paper();
      options.onDraft(rect ? region(rect, press, event, options.shape) : null);
    } else if (press.action === "interact" && press.target instanceof HTMLVideoElement) {
      seek(press.target, event);
    }
  }

  function up(event: PointerEvent) {
    if (!press || event.pointerId !== press.id) return;
    consume(event);
    const current = press;
    press = null;
    const { target, action, button } = current;
    const dragged = dragThresholdPassed(current, event);
    if (action === "pan" || action === "return") {
      delete root.dataset.panning;
      if (dragged && action === "pan") pan(current, event);
      if (!dragged && button === 2 && options.highlight) options.onSelect(null);
    } else if (action === "laser") {
      if (options.laserMode === "hold") laserOn = false;
      else if (!dragged) laserOn = !laserOn;
      laser(event);
    } else if (action === "select" && dragged) {
      options.onDraft(null);
      const rect = paper();
      const result = rect && region(rect, current, event, options.shape);
      if (result && !options.highlight) options.onSelect(result);
    } else if (!dragged && button === 2 && (action === "menu" || action === "select")) {
      // Browsers fire contextmenu on either side of pointerup. Use exactly
      // one synthetic menu after we can distinguish a click from a drag.
      menu = new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true, button, clientX: event.clientX, clientY: event.clientY,
      });
      (root.contains(target) ? target : root).dispatchEvent(menu);
      menu = undefined;
    } else if (action === "interact" && root.contains(target)) {
      if (target instanceof HTMLVideoElement) {
        if (dragged) seek(target, event);
        else if (target.paused) void target.play().catch(() => {});
        else target.pause();
      } else if (!dragged) {
        target.closest<HTMLElement>("a[href],button,input,select,summary,label")?.click();
      }
    }
  }

  function cancel() {
    if (press?.action === "pan") {
      press.action = "ignore";
      delete root.dataset.panning;
      return false; // Let Escape also exit the zoom.
    }
    if (press?.action !== "select") return false;
    // Keep capture until release so Escape doesn't turn into a context menu.
    press.action = "ignore";
    options.onDraft(null);
    return true;
  }

  function reset() {
    cancel();
    const id = press?.id;
    press = null;
    if (id !== undefined && root.hasPointerCapture(id)) root.releasePointerCapture(id);
    laserOn = false;
    laser();
  }

  function interrupt(event: PointerEvent) {
    if (event.pointerId === press?.id) reset();
  }

  function suppressMouse(event: MouseEvent) {
    if (event.button === 1 || event.button === 2) return consume(event);
    if (options.bindings.left === "interact") return;
    if (event.shiftKey && event.target instanceof HTMLVideoElement) return;
    if (event.type === "click" && event.detail === 0) return; // keyboard or remapped activation
    if (event instanceof PointerEvent && event.pointerType === "touch") return;
    consume(event);
  }

  root.addEventListener("pointerdown", down, capture);
  root.addEventListener("pointermove", move, capture);
  root.addEventListener("pointerup", up, capture);
  root.addEventListener("pointercancel", interrupt, capture);
  root.addEventListener("lostpointercapture", interrupt, capture);
  root.addEventListener("pointerenter", laser, { signal: listeners.signal });
  root.addEventListener("pointerleave", () => laser(), { signal: listeners.signal });
  root.addEventListener("contextmenu", event => {
    if (event !== menu && event.button === 2) consume(event);
  }, capture);
  for (const name of ["mousedown", "mouseup", "click", "auxclick", "dblclick"] as const) {
    root.addEventListener(name, suppressMouse, capture);
  }
  window.addEventListener("blur", reset, { signal: listeners.signal });

  return {
    cancel,
    dispose() {
      listeners.abort();
      reset();
    },
  };
}
