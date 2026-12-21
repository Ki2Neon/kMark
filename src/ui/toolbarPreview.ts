import { createContext } from "react";
import type { PreviewPreferences } from "../domain/preview";

/** The toolbar observes the same preferences as the sidebar. Changes go
 * through view.preview, view.paper and view.colors in the shortcut dispatcher. */
type ToolbarPreview = Pick<PreviewPreferences, "isPreviewVisible" | "previewDisplayMode"> & {
  /** Desktop controls are mounted above the split, independently of either pane's width. */
  readonly host: HTMLDivElement | null;
  readonly previewUsesAppThemeColors: boolean;
};

export const ToolbarPreviewContext = createContext<ToolbarPreview | null>(null);
