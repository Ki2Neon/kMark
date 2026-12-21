import type { RenderedPreviewPage } from "./preview";

/** An immutable, measured sheet. Its printed number can differ from its index. */
export type PresenterPage = RenderedPreviewPage & {
  readonly pageNumberText: string | null;
  readonly tocPageNumberText: string;
  /** One-based line of the first source block. Zero if the sheet has no source. */
  readonly anchor: number;
};

export type PresenterSourceEvent =
  // Source stays in the editor for private comment extraction after pagination.
  | { type: "paper"; revision: number; content: string; pages: readonly RenderedPreviewPage[] }
  | { type: "shift"; revision: number; changes: {start: number; end: number; inserted: number}[] }
  | { type: "error"; message: string };

export type PresenterSource = {
  readonly sessionId: string;
  readonly subscribe: (listener: (event: PresenterSourceEvent) => void) => () => void;
};
