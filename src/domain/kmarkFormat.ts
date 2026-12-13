import type { MarkdownSyntax } from "./markdownSyntax";

/** CodeMirror offsets, in UTF-16 code units, relative to the same document snapshot. */
export type KmarkFormatRange = { readonly anchor: number; readonly head: number };
export type KmarkFormatInput = {
  readonly syntax?: MarkdownSyntax;
  readonly markdown: string;
  readonly ranges: readonly KmarkFormatRange[];
  readonly mainIndex: number;
};
export type KmarkFormatScope = "auto" | "inline" | "block" | "scope" | "page" | "section" | "document" | "selection";
export type KmarkFormatEdit = KmarkFormatInput & {
  readonly action: "set" | "toggle" | "clear" | "migrate" | "migrateItalic" | "wrap" | "insert" | "tableColumns";
  /** Previous column indices in new order, null for an inserted column. */
  readonly columns?: readonly (number | null)[];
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
export type RatioTarget = {
  readonly count: number;
  readonly value: string | null;
  readonly source: KmarkFormatParam["source"];
  readonly direction: string | null;
  readonly wrap: boolean;
};
export type KmarkFormatInspection = {
  readonly ratioTable?: RatioTarget | null;
  readonly ratioLayout?: RatioTarget;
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
