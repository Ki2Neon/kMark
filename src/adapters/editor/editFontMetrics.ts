import { editWidthSampleWithWasmSync } from "../../wasm/kmarkWeb";

// Measurements belong to this WebView. They are never part of the Markdown
// document, editor preferences or undo history.
const profiles = new Map<string, EditFontMetrics>();
let sample: string | undefined;
const priority = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("")
  + "あア漢字Ａｱﾞﾟ●■○□◆◇▲▼※→─│Ωα♥☆★";

export class EditFontMetrics {
  private readonly widths = new Map<string, number>();
  private offset = 0;
  private timer?: number;

  constructor(private readonly context: CanvasRenderingContext2D) {
    this.measureCharacters(priority);
  }

  get space() {
    return this.width(" ");
  }

  private width(text: string): number {
    const cached = this.widths.get(text);
    if (cached !== undefined) return cached;
    const width = this.context.measureText(text).width;
    if (text.length <= 16 && this.widths.size < 8192) this.widths.set(text, width);
    return width;
  }

  measureCharacters(text: string) {
    for (const ch of text) if (!this.widths.has(ch)) this.width(ch);
  }

  /** Estimate offscreen rows. The DOM replaces the estimate once they enter the viewport. */
  cellWidth(text: string, start: number, tabs: readonly [number, number][]): number {
    if (text.includes("\t")) {
      let width = 0;
      let offset = 0;
      for (const [position, cells] of tabs) {
        if (position < start) continue;
        if (position >= start + text.length) break;
        width += this.width(text.slice(offset, position - start)) + cells * this.space;
        offset = position - start + 1;
      }
      return width + this.width(text.slice(offset));
    }
    // Preserve shaping for combining marks, emoji sequences and complex scripts.
    if (!/^[ -~\u3000-\u303f\u3041-\u3096\u30a1-\u30fa\u4e00-\u9fff\u2500-\u25ff]*$/u.test(text)) {
      return this.width(text);
    }
    let width = 0;
    for (const ch of text) width += this.width(ch);
    return width;
  }

  warm() {
    const characters = sample ??= editWidthSampleWithWasmSync();
    if (this.timer !== undefined || this.offset >= characters.length) return;
    const chunk = () => {
      this.timer = undefined;
      const stop = Math.min(this.offset + 96, characters.length);
      for (; this.offset < stop; this.offset++) this.width(characters[this.offset]);
      if (this.offset < characters.length) this.timer = window.setTimeout(chunk, 16);
    };
    this.timer = window.setTimeout(chunk, 16);
  }

  pause() {
    window.clearTimeout(this.timer);
    this.timer = undefined;
  }
}

export function editFontMetrics(style: CSSStyleDeclaration, language: string): EditFontMetrics | null {
  const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
  const key = JSON.stringify([font, window.devicePixelRatio, window.visualViewport?.scale, language]);
  let metrics = profiles.get(key);
  if (!metrics) {
    const canvas = document.createElement("canvas");
    canvas.lang = language;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fontKerning = "none";
    context.font = font;
    metrics = new EditFontMetrics(context);
  }
  profiles.delete(key);
  profiles.set(key, metrics);
  if (profiles.size > 8) {
    const oldest = profiles.keys().next().value!;
    profiles.get(oldest)?.pause();
    profiles.delete(oldest);
  }
  return metrics;
}

export function clearEditFontMetrics() {
  for (const metrics of profiles.values()) metrics.pause();
  profiles.clear();
}
