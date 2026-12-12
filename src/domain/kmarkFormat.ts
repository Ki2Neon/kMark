/** CodeMirror offsets, in UTF-16 code units, relative to the same document snapshot. */
export type KmarkFormatRange = { readonly anchor: number; readonly head: number };
export type KmarkFormatInput = {
  readonly markdown: string;
  readonly ranges: readonly KmarkFormatRange[];
  readonly mainIndex: number;
};
export type KmarkFormatScope = "auto" | "inline" | "block" | "scope" | "page" | "section" | "document" | "selection";
export type KmarkFormatEdit = KmarkFormatInput & {
  readonly action: "set" | "toggle" | "clear" | "migrate" | "wrap" | "insert";
  readonly scope?: KmarkFormatScope;
  readonly values?: Readonly<Record<string, string>>;
  readonly keys?: readonly string[];
  readonly insert?: string;
};
export type KmarkFormatParam = {
  readonly value: string | null;
  readonly mixed: boolean;
  readonly source: "direct" | "scope" | "parent" | "preset" | "markdown" | "default" | "mixed";
  readonly applicable: boolean;
};
export type KmarkFormatInspection = {
  readonly target: string;
  readonly targets: readonly string[];
  readonly params: Readonly<Record<string, KmarkFormatParam>>;
  readonly presets: readonly string[];
  readonly hasPageScope: boolean;
  readonly canType: boolean;
  readonly protected: boolean;
};
export type KmarkFormatResult = {
  readonly changes: readonly { readonly from: number; readonly to: number; readonly insert: string }[];
  readonly ranges: readonly KmarkFormatRange[];
  readonly mainIndex: number;
  readonly error: string | null;
};
