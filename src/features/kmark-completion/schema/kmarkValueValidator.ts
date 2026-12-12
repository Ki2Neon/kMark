/** The host binds the native value parser once per WASM runtime. This module
 * deliberately has no schema imports so preview workers do not load editor data.
 */
export type KmarkValueValidator = (name: string, decoded: string) => boolean;

export let coreValueValidator: KmarkValueValidator | undefined;

export function bindKmarkValueValidator(validator: KmarkValueValidator): void {
  coreValueValidator = validator;
}

type RatioWarning = Readonly<{ start: number; end: number; expected: number; actual: number }>;
export let coreRatioWarnings: ((markdown: string) => readonly RatioWarning[]) | undefined;

/** Reuse the same Rust block index and UTF-16 offsets as the toolbar. */
export function bindKmarkRatioWarnings(query: (markdown: string, request: string) => string): void {
  const request = JSON.stringify({ action: "ratioWarnings", ranges: [], mainIndex: 0 });
  coreRatioWarnings = markdown => JSON.parse(query(markdown, request)) as RatioWarning[];
}
