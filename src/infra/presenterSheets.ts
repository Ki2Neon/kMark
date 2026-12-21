import type { PresenterMessagePayload, PresenterSheetPayload } from "../contracts/generated";
import type { PresenterPage } from "../domain/presenter";
import type { PageNumberConfig } from "../domain/preview";
import { toPageChromeRegionPayload } from "./subWindow";

export type DeckMessage = Extract<PresenterMessagePayload, {type: "deck"}>;
export type SlideMessage = Extract<PresenterMessagePayload, {type: "slide"}>;

export function encodeSheet({anchor, pageNumberText, tocPageNumberText, ...rest}: PresenterPage): PresenterSheetPayload {
  const { header, footer } = rest.pageChromeConfig;
  return {anchor, pageNumberText, tocPageNumberText, page: {
    ...rest, pageChromeConfig: {header: toPageChromeRegionPayload(header), footer: toPageChromeRegionPayload(footer)},
  }};
}

export function decodeSheet({page, ...sheet}: PresenterSheetPayload): PresenterPage {
  // Rust uses strings for normalized page position and style, just like the standard preview.
  return {...page, ...sheet, pageNumberConfig: page.pageNumberConfig as PageNumberConfig};
}

export function changedSheets(previous: readonly PresenterPage[], pages: readonly PresenterPage[]): DeckMessage["changed"] {
  const changed: DeckMessage["changed"] = [];
  pages.forEach((page, i) => {
    const old = previous[i];
    if (old === page) return;
    // Measurement can re-create the sheet wrapper without changing its content.
    if (old && old.html === page.html && old.anchor === page.anchor && old.pageNumberText === page.pageNumberText
        && old.tocPageNumberText === page.tocPageNumberText && old.pageStyle === page.pageStyle
        && old.textStyle === page.textStyle && old.pageChromeConfig === page.pageChromeConfig
        && old.pageNumberConfig === page.pageNumberConfig) return;
    changed.push([i, encodeSheet(page)]);
  });
  return changed;
}

export function applySheets(previous: readonly PresenterPage[], generation: number, patch: DeckMessage): PresenterPage[] | null {
  if (patch.base !== 0 && patch.base !== generation) return null;
  const pages = patch.base === 0 ? [] : previous.slice(0, patch.count);
  for (const [index, sheet] of patch.changed) {
    if (index < 0 || index >= patch.count) return null;
    pages[index] = decodeSheet(sheet);
  }
  // A sparse array skips holes during .every(). Reject incomplete decks.
  if (pages.length !== patch.count) return null;
  for (const page of pages) if (!page) return null;
  return pages;
}
