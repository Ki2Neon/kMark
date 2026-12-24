const MIN_PADDING_PX = 4;
const MIN_FONT_PERCENT = 74;
const OVERFLOW_TOLERANCE_PX = 1;

function availableWidth(table: HTMLTableElement, view: Window): number {
  for (let parent = table.parentElement; parent; parent = parent.parentElement) {
    const style = view.getComputedStyle(parent);
    // Incremental standard previews put a display:contents section between
    // the table and its containing block.
    if (style.display === "contents") continue;
    return parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  }
  return 0;
}

const cellSides = ["top", "right", "bottom", "left"] as const;

/** Keep the existing combined minimum on each axis, apportioned according
 * to the two original sides so compacting a cell preserves its asymmetry. */
function minimumScale(a: number, b: number): number {
  const budget = Math.min(MIN_PADDING_PX, a) + Math.min(MIN_PADDING_PX, b);
  return a + b > 0 ? budget / (a + b) : 1;
}

function fitTable(table: HTMLTableElement): void {
  for (const side of cellSides) table.style.removeProperty(`--preview-table-cell-padding-${side}`);
  table.style.removeProperty("--preview-table-font-size");
  delete table.dataset.kmarkTableScaled;

  const mode = table.dataset.kmarkTableFit;
  const view = table.ownerDocument.defaultView;
  const cell = table.querySelector("th,td");
  if (mode === "off" || !view || !cell) return;
  const width = availableWidth(table, view);
  if (width <= 0) return;
  const overflowing = () => table.scrollWidth > Math.min(width, table.clientWidth) + OVERFLOW_TOLERANCE_PX;
  if (mode !== "shrink" && !overflowing()) return;

  const cellStyle = view.getComputedStyle(cell);
  // Snapshot all four lengths before writing. getComputedStyle returns a live object.
  const original = cellSides.map(side => parseFloat(cellStyle.getPropertyValue("padding-" + side)));
  const [top, right, bottom, left] = original;
  const scaleX = minimumScale(left, right);
  const scaleY = minimumScale(top, bottom);
  const range = (left + right) * (1 - scaleX);
  const padding = (fraction: number) => {
    cellSides.forEach((side, i) => {
      const minimum = side === "left" || side === "right" ? scaleX : scaleY;
      const value = original[i] * (minimum + (1 - minimum) * fraction);
      table.style.setProperty("--preview-table-cell-padding-" + side, value + "px");
    });
  };
  padding(0);
  if (!overflowing()) {
    if (mode === "shrink") return;
    // Retain the largest fitting padding. Bound layout reads even on an
    // extremely large user-supplied length.
    let low = 0;
    let high = 1;
    for (let step = 0; step < 8 && (high - low) * range > 0.25; step += 1) {
      const mid = (low + high) / 2;
      padding(mid);
      if (overflowing()) high = mid;
      else low = mid;
    }
    padding(low);
    return;
  }

  // Read the original size (including inline font_size) after clearing our
  // own override. Never scale a previously fitted value on resize or print.
  const fontSize = parseFloat(view.getComputedStyle(table).fontSize);
  table.dataset.kmarkTableScaled = "";
  for (let percent = 98; percent >= MIN_FONT_PERCENT; percent -= 2) {
    table.style.setProperty("--preview-table-font-size", `${fontSize * percent / 100}px`);
    if (!overflowing()) break;
  }
}

/** Measure in the target document so preview, pagination and print use the same cells and fonts. */
export function fitPreviewTables(root: ParentNode): void {
  for (const table of root.querySelectorAll<HTMLTableElement>("table")) fitTable(table);
}
