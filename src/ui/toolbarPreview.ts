import { createContext } from "react";
import type { PreviewPreferences } from "../domain/preview";

/** The toolbar observes the same preferences as the sidebar. Changes go
 * through view.preview, view.paper and view.colors in the shortcut dispatcher. */
type ToolbarPreview = Pick<PreviewPreferences, "isPreviewVisible" | "previewDisplayMode"> & {
  readonly previewUsesAppThemeColors: boolean;
};

export const ToolbarPreviewContext = createContext<ToolbarPreview | null>(null);
