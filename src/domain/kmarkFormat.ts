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
type GridDimensions = { readonly rows: number; readonly columns: number; readonly label: string };
export type BlockInsert =
  | (GridDimensions & { readonly kind: "table" })
  | (GridDimensions & { readonly kind: "layout"; readonly vertical: boolean })
  | { readonly kind: "media"; readonly media: "image" | "video" | "model"; readonly path: string; readonly alt: string }
  | { readonly kind: "sample"; readonly key: "dummy_text" | "dummy_image" | "dummy_movie" | "dummy_3d"; readonly value: string; readonly language?: string };
export type MarkdownDecoration = `h${1 | 2 | 3 | 4 | 5 | 6}` | "bullet" | "ordered" | "task" | "quote"
  | "inlineCode" | "fence" | "link" | "rule";
export type KmarkFormatEdit = KmarkFormatInput & {
  readonly action: "set" | "toggle" | "clear" | "migrate" | "migrateItalic" | "wrap" | "insert" | "tableColumns" | "insertBlock" | "markdown";
  readonly decoration?: MarkdownDecoration;
  readonly block?: BlockInsert;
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
  readonly equalValue: string;
  readonly value: string | null;
  readonly source: KmarkFormatParam["source"];
  readonly direction: string | null;
  readonly wrap: boolean;
};
/** Transient UTF-16 anchors and opaque slot identities for one editor revision. */
export type RatioSource = {
  readonly anchor: number;
  readonly table: boolean;
  readonly closed: boolean;
  readonly value: string;
  readonly slots: readonly (readonly [number | null, string])[];
};
export type KmarkFormatInspection = {
  /** Stable schema partitions. The table copy of ratio has a separate target. */
  readonly details: {
    readonly available: readonly string[];
    readonly unavailable: readonly string[];
    readonly availableGroups: readonly string[];
    readonly tableRatio: boolean;
  };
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
  /** Resolved by Rust, including toggle values and the actual ratio target.
   * The editor publishes these only when the transaction is committed. */
  readonly applied: { readonly scope: KmarkFormatScope; readonly values: Readonly<Record<string, string>> } | null;
  readonly changes: readonly { readonly from: number; readonly to: number; readonly insert: string }[];
  readonly ranges: readonly KmarkFormatRange[];
  readonly mainIndex: number;
  readonly error: string | null;
};
