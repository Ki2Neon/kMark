import type { BlockInsert, KmarkFormatScope } from "./kmarkFormat";

/** A repeatable, committed operation. Never keep the source or cursor offsets. */
export type FormatHistoryItem =
  | { readonly kind: "format"; readonly values: Readonly<Record<string, string>>; readonly scope: KmarkFormatScope }
  | { readonly kind: "column"; readonly alignment: "left" | "center" | "right" }
  | { readonly kind: "insert"; readonly block: BlockInsert; readonly values: Readonly<Record<string, string>> };

/** Document used to resolve relative references for an operation. */
export type FormatHistoryEntry = {
  readonly item: FormatHistoryItem;
  readonly origin: string | null;
};
