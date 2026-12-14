import { resolveA4PageFitAvailableSize, type A4PageFitRect } from "../../domain/a4PageFit";

export const PAGE_COLUMN = '[data-kmark-ratio="column"]';
export const PAGE_COLUMN_SLOT = `${PAGE_COLUMN} > .kmark-ratio-slot`;
const BOUNDED_SLOT = `${PAGE_COLUMN_SLOT}, [data-kmark-ratio="row"][data-kmark-ratio-height] > .kmark-ratio-slot`;
const SHRINK = "--kmark-ratio-shrink";

/** Rust supplies validated CSS tracks. Only the available box is page-specific. */
function sizeColumn(grid: HTMLElement, bounds: A4PageFitRect, scale: number): boolean {
  const slot = grid.parentElement?.closest(BOUNDED_SLOT);
  const style = grid.ownerDocument.defaultView!.getComputedStyle(grid);
  const rect = grid.getBoundingClientRect();
  const available = resolveA4PageFitAvailableSize(
    slot?.getBoundingClientRect() ?? bounds, rect, scale, 0, parseFloat(style.marginBottom) || 0,
  ).height;
  const insets = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
    + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  // A zero-height grid would disappear from overflow measurement. Chromium lays out in 1/64px.
  if (available - insets < 1 / 64) return !slot;

  const explicit = grid.dataset.kmarkRatioHeight;
  const limit = explicit?.endsWith("%") ? available * parseFloat(explicit) / 100 : rect.height / scale;
  let height = Math.max(0, (explicit ? Math.min(available, limit) : available) - insets);
  const tracks = grid.dataset.kmarkTracks?.split(/[:,]/u).length ?? grid.childElementCount;
  const gap = (parseFloat(style.rowGap) || 0) * (style.rowGap.endsWith("%") ? height / 100 : 1);
  const reserved = Number(grid.dataset.kmarkStaticHeight ?? 0) + gap * Math.max(0, tracks - 1);
  const fixed = grid.dataset.kmarkRatioFixed === "true";
  if (fixed && !explicit) height = Math.min(height, reserved);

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
export function sizePageColumns(body: HTMLElement, bounds: A4PageFitRect, scale: number): boolean {
  const grids = body.querySelectorAll<HTMLElement>(PAGE_COLUMN);
  if (grids.length === 0) return false;
  for (const grid of grids) {
    grid.style.height = grid.dataset.kmarkRatioHeight || "auto";
    grid.style.setProperty(SHRINK, "1");
  }
  for (const slot of body.querySelectorAll<HTMLElement>(PAGE_COLUMN_SLOT)) {
    // Transforms keep the pre-scale scroll area. Isolate it from page overflow checks.
    slot.style.overflow = "clip";
    (slot.firstElementChild as HTMLElement | null)?.style.removeProperty("transform");
  }
  let unplaced = false;
  for (const grid of grids) {
    // Document order assigns the parent slot before any nested column is measured.
    if (sizeColumn(grid, bounds, scale)) unplaced = true;
  }
  return unplaced;
}

/** Preserve the laid-out content and aspect ratio. Scale the dedicated wrapper
 * only after any fitted images and generated diagrams have received local bounds. */
export function fitPageColumnContents(body: HTMLElement, scale: number): void {
  const slots = body.querySelectorAll<HTMLElement>(PAGE_COLUMN_SLOT);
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
      const align = slot.parentElement?.style.justifyItems;
      const free = Math.max(0, box.width - factor * width) / scale;
      const offset = align === "center" ? free / 2 : align === "flex-end" || align === "end" ? free : 0;
      content.style.transformOrigin = "top left";
      content.style.transform = `translateX(${offset}px) scale(${factor})`;
    }
  }
}
