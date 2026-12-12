export type LayoutMode = "desktop" | "mobile";

export type EditorState = {
  readonly fileName: string;
  readonly filePath: string | null;
  readonly isDirty: boolean;
  readonly lastSavedAt: number | null;
  readonly errorMessage: string | null;
};

export type EditorDocumentState = EditorState & {
  readonly content: string;
};

export type EditorStats = {
  readonly words: number;
  readonly characters: number;
  readonly lines: number;
  readonly readingMinutes: number;
};

export type StoredEdit = {
  readonly content: string;
  readonly fileName: string;
  readonly filePath: string | null;
  readonly savedAt: number | null;
  readonly lineEnding: "lf" | "crlf";
};

export const DEFAULT_FILE_NAME = "untitled.md";

export function selectStartupLayoutMode(options: {
  readonly isMobileDevice: boolean;
}): LayoutMode {
  if (options.isMobileDevice) {
    return "mobile";
  }

  return "desktop";
}
