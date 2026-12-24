import { resolveA4PageFitAvailableSize, type A4PageFitRect } from "../../domain/a4PageFit";

export const PAGE_COLUMN = '[data-kmark-ratio="column"]';
const boundedRoot = `:is(${PAGE_COLUMN}, [data-kmark-ratio="row"][data-kmark-ratio-height])`;
// A nested row inherits both dimensions even without an authored height.
export const BOUNDED_GRID = `:is(${boundedRoot}, ${boundedRoot} [data-kmark-ratio="row"])`;
export const BOUNDED_SLOT = `${BOUNDED_GRID} > .kmark-ratio-slot`;
const SHRINK = "--kmark-ratio-shrink";

/** Rust supplies validated CSS tracks. Only the available box is page-specific. */
function sizeColumn(grid: HTMLElement, bounds: A4PageFitRect, scale: number): boolean {
  const slot = grid.parentElement?.closest(BOUNDED_SLOT);
  const style = grid.ownerDocument.defaultView!.getComputedStyle(grid);
  const rect = grid.getBoundingClientRect();
  const area = slot?.getBoundingClientRect() ?? bounds;
  const available = resolveA4PageFitAvailableSize(
    area, slot && grid.style.marginTop === "auto" ? area : rect,
    scale, 0, grid.style.marginBottom === "auto" ? 0 : parseFloat(style.marginBottom) || 0,
  ).height;
  const insets = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
    + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  // A zero-height grid would disappear from overflow measurement. Chromium lays out in 1/64px.
  if (available - insets < 1 / 64) return !slot;

  const explicit = grid.dataset.kmarkRatioHeight;
  // A nested percentage uses the full slot. Its margins limit the result,
  // whereas a top-level column divides only the remaining page height.
  const basis = slot ? (area.bottom - area.top) / scale : available;
  const limit = explicit?.endsWith("%") ? basis * parseFloat(explicit) / 100 : rect.height / scale;
  let height = Math.max(0, (explicit ? Math.min(available, limit) : available) - insets);
  const tracks = grid.dataset.kmarkTracks?.split(/[:,]/u).length ?? grid.childElementCount;
  const gap = (parseFloat(style.rowGap) || 0) * (style.rowGap.endsWith("%") ? height / 100 : 1);
  const reserved = Number(grid.dataset.kmarkStaticHeight ?? 0) + gap * Math.max(0, tracks - 1);
  const fixed = grid.dataset.kmarkRatioFixed === "true";
  // Standalone fixed tracks may leave room for following paragraphs.
  // Inside a slot, they determine the tracks only, not the layout box.
  if (fixed && !explicit && !slot) height = Math.min(height, reserved);

  if (reserved >= height && reserved > 0) {
    // When fixed tracks and gaps alone exhaust the budget, measure the unconstrained
    // grid to leave space for fractional tracks instead of collapsing them to zero.
    grid.style.height = "auto";
    const natural = fixed ? reserved : Math.max(reserved, grid.getBoundingClientRect().height / scale - insets);
    grid.style.setProperty(SHRINK, String(height / natural));
  }
  grid.style.height = `${height + insets}px`;
  return false;
}

/** Re-measure from authored sizes even when the input is serialized preview HTML. */
export function sizePageGrids(body: HTMLElement, bounds: A4PageFitRect, scale: number): boolean {
  const grids = body.querySelectorAll<HTMLElement>(PAGE_COLUMN);
  for (const grid of grids) {
    grid.style.height = grid.dataset.kmarkRatioHeight || "auto";
    grid.style.setProperty(SHRINK, "1");
  }
  for (const slot of body.querySelectorAll<HTMLElement>(BOUNDED_SLOT)) {
    // Transforms keep the pre-scale scroll area. Isolate it from page overflow checks.
    slot.style.overflow = "clip";
    const style = (slot.firstElementChild as HTMLElement | null)?.style;
    style?.removeProperty("transform");
    style?.removeProperty("transform-origin");
  }
  let unplaced = false;
  for (const grid of grids) {
    // Document order assigns the parent slot before any nested column is measured.
    if (sizeColumn(grid, bounds, scale)) unplaced = true;
  }
  return unplaced;
}

/** CSS assigns free space to auto margins before grid alignment. Keep that
 * order when shrinking a whole wrapper introduces additional free space. */
function placementShare(position?: string, start?: string, end?: string): number {
  if (start === "auto") return end === "auto" ? 0.5 : 1;
  if (end === "auto") return 0;
  return position === "center" ? 0.5 : position === "end" ? 1 : 0;
}

/** Preserve the laid-out content and aspect ratio. Scale the dedicated wrapper
 * only after any fitted images and generated diagrams have received local bounds. */
export function fitPageGridContents(body: HTMLElement, scale: number): void {
  const slots = body.querySelectorAll<HTMLElement>(BOUNDED_SLOT);
  for (const slot of Array.from(slots).reverse()) {
    const content = slot.firstElementChild as HTMLElement | null;
    if (!content) continue;
    const box = slot.getBoundingClientRect();
    const rect = content.getBoundingClientRect();
    // scrollWidth/Height are integer CSS pixels, unlike the fractional layout box.
    const width = content.scrollWidth > Math.round(rect.width / scale) ? content.scrollWidth * scale : rect.width;
    const height = content.scrollHeight > Math.round(rect.height / scale) ? content.scrollHeight * scale : rect.height;
    const factor = Math.min(1, width ? box.width / width : 1, height ? box.height / height : 1);
    if (factor < 1) {
      // CSS already placed the unscaled wrapper. Translate only the difference
      // between that origin and the scaled box's anchor, in local CSS pixels.
      const item = content.firstElementChild as HTMLElement | null;
      const linkedImage = item?.matches("a") ? item.querySelector<HTMLImageElement>(":scope > img:only-child") : null;
      const style = (linkedImage ?? item)?.style;
      const freeX = Math.max(0, box.width - factor * width);
      const freeY = Math.max(0, box.height - factor * height);
      const horizontal = placementShare(style?.getPropertyValue("--kmark-slot-x"), style?.marginLeft, style?.marginRight);
      const vertical = placementShare(style?.getPropertyValue("--kmark-slot-y"), style?.marginTop, style?.marginBottom);
      const x = (freeX * horizontal + box.left - rect.left) / scale;
      const y = (freeY * vertical + box.top - rect.top) / scale;
      content.style.transformOrigin = "top left";
      content.style.transform = `translate(${x}px, ${y}px) scale(${factor})`;
    }
  }
}
