import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { PresenterHighlightPayload, PresenterHighlightSettingsPayload } from "../../contracts/generated";
import { t } from "../../i18n";
import "./presenterEffects.css";

type Highlight = PresenterHighlightPayload;
type Effects = {
  readonly highlight: Highlight | null;
  readonly draft: Highlight | null;
  readonly settings: PresenterHighlightSettingsPayload;
  readonly laser: { x: number; y: number; color: string; size: number } | null;
};

type Props = Effects & { audience: boolean; children: ReactNode };
const easing = "cubic-bezier(0.22, 1, 0.36, 1)";

// All input is relative to the sheet, including when only a scrolled slice
// is on screen. Measure both axes in CSS pixels before inscribing a circle.
function selection(sheet: DOMRect, area: Highlight) {
  const cx = sheet.left + (area.x + area.width / 2) * sheet.width;
  const cy = sheet.top + (area.y + area.height / 2) * sheet.height;
  let width = area.width * sheet.width;
  let height = area.height * sheet.height;
  if (area.shape === "circle") width = height = Math.min(width, height);
  return { cx, cy, width, height };
}

function zoomTransform(view: DOMRect, sheet: DOMRect, area: Highlight, margin: number) {
  const { cx, cy, width, height } = selection(sheet, area);
  if (width <= 0 || height <= 0 || !view.width || !view.height) return "none";
  const scale = Math.min(view.width / width, view.height / height) * (1 - margin / 100);
  // Don't clamp the translation at page edges. The selected center always
  // reaches the viewport center, even when this exposes the surrounding black.
  const dx = view.left + view.width / 2 - sheet.left - (cx - sheet.left) * scale;
  const dy = view.top + view.height / 2 - sheet.top - (cy - sheet.top) * scale;
  return `translate(${dx}px, ${dy}px) scale(${scale})`;
}

function sameFrame(a: Highlight | null, b: Highlight | null) {
  return a === b || (a !== null && b !== null && a.width === b.width &&
    a.height === b.height && a.shape === b.shape);
}

function reducedMotion(settings: PresenterHighlightSettingsPayload) {
  return settings.respectReducedMotion && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The fitted sheet stays mounted. Animate its outer box, leaving Markdown,
 * player state, 3D canvases and the inner paper scale entirely untouched. */
function attachEffects(root: HTMLDivElement, sheet: HTMLElement, viewport: HTMLElement) {
  const mask = root.querySelector<SVGSVGElement>(":scope > .presenter-highlight-mask")!;
  const cutout = mask.querySelector(".presenter-highlight-cutout")!;
  const outline = mask.querySelector(".presenter-selection")!;
  let state: Effects;
  let dot: HTMLElement | null = null;
  let area: Highlight | null = null;
  let layout: { view: DOMRect; paper: DOMRect } | undefined;
  let pan: { x: number; y: number; time: number } | undefined;
  let savedScroll: { top: number; left: number } | null = null;
  let motion: Animation | undefined;
  let startTransform = "none";
  let fade: Animation | undefined;
  let frame = 0;

  // The SVG and laser live in viewport space. Their line weight and dot size
  // therefore remain constant throughout the easing curve.
  function paint(redrawRegion = true) {
    const region = area ?? state.draft;
    if (!(region && redrawRegion) && !state.laser) return;
    const page = sheet.getBoundingClientRect();
    const view = root.getBoundingClientRect();
    if (region && redrawRegion) {
      const { cx, cy, width, height } = selection(page, region);
      for (const shape of [cutout, outline]) {
        shape.setAttribute("x", String(cx - view.left - width / 2));
        shape.setAttribute("y", String(cy - view.top - height / 2));
        shape.setAttribute("width", String(width));
        shape.setAttribute("height", String(height));
        shape.setAttribute("rx", String(region.shape === "rectangle" ? 0 : width / 2));
        shape.setAttribute("ry", String(region.shape === "rectangle" ? 0 : height / 2));
      }
    }
    if (state.laser && dot) {
      const x = page.left - view.left + page.width * state.laser.x;
      const y = page.top - view.top + page.height * state.laser.y;
      dot.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
  }

  function trackMotion() {
    paint();
    if (motion) frame = requestAnimationFrame(trackMotion);
  }

  function cancel() {
    cancelAnimationFrame(frame);
    pan = undefined;
    if (motion) motion.onfinish = null;
    motion?.cancel();
    fade?.cancel();
    motion = fade = undefined;
  }

  function restoreScroll() {
    if (savedScroll) viewport.scrollTo(savedScroll.left, savedScroll.top);
  }

  function unlock() {
    root.dataset.phase = "idle";
    root.style.removeProperty("--presenter-gutter");
    sheet.style.removeProperty("transform");
    restoreScroll();
    savedScroll = null;
    layout = undefined;
    area = null;
  }

  function keyframes() {
    return [{ transform: startTransform }, { transform: sheet.style.transform || "none" }];
  }

  function position() {
    // Measure the untransformed page. Replacing keyframes keeps elapsed time
    // when a docking resize changes the destination during the animation.
    const effect = motion?.effect;
    if (effect instanceof KeyframeEffect) effect.setKeyframes([]);
    sheet.style.removeProperty("transform");
    if (state.highlight && area) {
      layout = { view: root.getBoundingClientRect(), paper: sheet.getBoundingClientRect() };
      sheet.style.transform = zoomTransform(layout.view, layout.paper, area, state.settings.margin);
    }
    if (effect instanceof KeyframeEffect) effect.setKeyframes(keyframes());
  }

  // Two cascaded low-pass filters with a 28ms time constant. The exact
  // time step preserves velocity on new input and never overshoots the paper.
  // Only the sheet moves, so the mask and its border need no frame updates.
  function followPan(now: number) {
    const target = state.highlight;
    if (!pan || !area || !target || !layout) return;
    const dt = Math.max(0, now - pan.time) / 28;
    const decay = Math.exp(-dt);
    const dx = pan.x - target.x;
    const dy = pan.y - target.y;
    const x = target.x + (area.x - target.x + dx * dt) * decay;
    const y = target.y + (area.y - target.y + dy * dt) * decay;
    pan = { x: target.x + dx * decay, y: target.y + dy * decay, time: now };
    const settled = Math.abs(x - target.x) < target.width * .0001 &&
      Math.abs(y - target.y) < target.height * .0001;
    area = settled ? target : { ...target, x, y };
    sheet.style.transform = zoomTransform(layout.view, layout.paper, area, state.settings.margin);
    paint(false);
    if (settled) pan = undefined;
    else frame = requestAnimationFrame(followPan);
  }

  function panTo(target: Highlight) {
    if (motion || !area || !layout || reducedMotion(state.settings) || document.hidden) {
      if (pan) cancel();
      area = target;
      position();
      paint();
    } else if (!pan) {
      pan = { x: area.x, y: area.y, time: performance.now() };
      frame = requestAnimationFrame(followPan);
    }
  }

  function settle() {
    cancel();
    if (state.highlight) {
      root.dataset.phase = "zoomed";
      position();
    } else unlock();
    paint();
  }

  function transition() {
    // Read the interpolated values *before* cancelling a partial zoom.
    startTransform = getComputedStyle(sheet).transform;
    const alpha = motion ? getComputedStyle(mask).opacity : state.highlight ? "0" : "1";
    cancel();
    if (state.highlight) {
      if (!savedScroll) {
        savedScroll = { top: viewport.scrollTop, left: viewport.scrollLeft };
        root.style.setProperty("--presenter-gutter", `${viewport.offsetWidth - viewport.clientWidth}px`);
      }
      area = state.highlight;
    }
    root.dataset.phase = state.highlight ? "zooming" : "returning";
    const { durationMs: duration } = state.settings;
    if (duration <= 0 || reducedMotion(state.settings)) {
      settle();
      return;
    }
    position();
    motion = sheet.animate(keyframes(), { duration, easing });
    fade = mask.animate([{ opacity: alpha }, { opacity: state.highlight ? 1 : 0 }], { duration, easing, fill: "both" });
    motion.onfinish = settle;
    trackMotion();
  }

  function scroll() {
    restoreScroll();
    paint();
  }

  const observer = new ResizeObserver(() => {
    if (state.highlight) position();
    paint();
  });
  observer.observe(root);
  observer.observe(sheet);
  viewport.addEventListener("scroll", scroll);
  root.dataset.phase = "idle";
  return {
    sheet,
    update(next: Effects, laserElement: HTMLElement | null) {
      const previous = state;
      state = next;
      dot = laserElement;
      const last = previous?.highlight ?? null;
      if (!sameFrame(last, next.highlight)) transition();
      else if (last && next.highlight && (last.x !== next.highlight.x || last.y !== next.highlight.y)) {
        panTo(next.highlight);
      } else if (next.highlight && previous?.settings.margin !== next.settings.margin) {
        position();
        paint();
      } else if (next.draft) paint();
      else if (next.laser) paint(false);
    },
    dispose() {
      observer.disconnect();
      viewport.removeEventListener("scroll", scroll);
      cancel();
      unlock();
    },
  };
}

export function PresenterEffects({ audience, children, highlight, draft, settings, laser }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof attachEffects> | undefined>(undefined);
  const id = "presenter-mask-" + useId();
  useLayoutEffect(() => {
    const host = root.current!;
    const sheet = host.querySelector<HTMLElement>(".preview-section__page-scale");
    if (sheet !== scene.current?.sheet) {
      scene.current?.dispose();
      const viewport = sheet?.closest<HTMLElement>(".preview-section__body");
      scene.current = sheet && viewport ? attachEffects(host, sheet, viewport) : undefined;
    }
    scene.current?.update({ highlight, settings, draft, laser }, dot.current);
  });
  useLayoutEffect(() => () => {
    scene.current?.dispose();
    scene.current = undefined;
  }, []);

  return <div ref={root} className="presenter-effects" data-selecting={!!draft && !highlight}>
    {children}
    <svg className="presenter-highlight-mask" aria-hidden="true" width="100%" height="100%">
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <rect width="100%" height="100%" fill="white" />
          <rect className="presenter-highlight-cutout" fill="black" />
        </mask>
      </defs>
      <rect className="presenter-dimmer" width="100%" height="100%" fill="black"
        opacity={settings.darkness / 100} mask={`url(#${id})`} />
      <rect className="presenter-selection" />
    </svg>
    {!audience && highlight && <span className="presenter-zoom-hint">{t("右クリック または Esc で戻る")}</span>}
    {laser && <div ref={dot} className="presenter-laser presenter-laser-dot" aria-hidden="true" style={{
      "--laser-color": laser.color, "--laser-size": laser.size + "px",
    } as CSSProperties} />}
  </div>;
}
