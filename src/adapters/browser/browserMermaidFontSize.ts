const fontSize = /^\s*(\d+(?:\.\d+)?|\.\d+)(px|pt|pc|mm|cm|in|em|rem|%|vh|vw|vmin|vmax)?\s*$/iu;

function rootPx() {
  if (typeof document === "undefined") return 16;
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

/** Gantt measures text before the HTML template is mounted. Resolve relative
 * font sizes against the containing kMark styles without attaching user HTML. */
function inheritedPx(block?: HTMLElement): number {
  let size = rootPx();
  const parents: HTMLElement[] = [];
  for (let node = block; node; node = node.parentElement ?? undefined) {
    if (node.isConnected) {
      size = Number.parseFloat(getComputedStyle(node).fontSize) || size;
      break;
    }
    if (node.style.fontSize) parents.push(node);
  }
  for (const node of parents.reverse()) {
    size = parseSize(node.style.fontSize, () => size) ?? size;
  }
  return size;
}

function parseSize(value: string, inherited: () => number): number | undefined {
  const match = fontSize.exec(value);
  if (!match) return undefined;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  switch (match[2]?.toLowerCase()) {
    case "pt": return n * (96 / 72);
    case "pc": return n * 16;
    case "in": return n * 96;
    case "mm": return n * (96 / 25.4);
    case "cm": return n * (96 / 2.54);
    case "rem": return n * rootPx();
    case "em": return n * inherited();
    case "%": return n * inherited() / 100;
    case "vw": return n * window.innerWidth / 100;
    case "vh": return n * window.innerHeight / 100;
    case "vmin": return n * Math.min(window.innerWidth, window.innerHeight) / 100;
    case "vmax": return n * Math.max(window.innerWidth, window.innerHeight) / 100;
    default: return n;
  }
}

/** Mermaid's Gantt config takes numbers in CSS pixels even though its theme
 * variables and kMark font fields accept lengths. */
export function parseMermaidFontSizeNumber(value: unknown, block?: HTMLElement): number | undefined {
  const px = typeof value === "string" ? parseSize(value, () => inheritedPx(block)) : value;
  return typeof px === "number" && Number.isFinite(px) && px > 0 ? px : undefined;
}
