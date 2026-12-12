import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { type RenderedPreviewPage } from "../../domain/preview";
import { MarkdownPreview } from "./MarkdownPreview";

/** Keeps the print snapshot laid out for browser pagination and out of the workspace. */
export function prepareA4PrintPreview(pages: readonly RenderedPreviewPage[]) {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.style.cssText = "position:fixed;right:100%;top:0;width:100vw;height:100vh;opacity:0;pointer-events:none";
  document.body.append(host);

  const root = createRoot(host);
  const dispose = () => {
    try {
      root.unmount();
    } finally {
      host.remove();
    }
  };

  try {
    flushSync(() => root.render(createElement(MarkdownPreview, { displayMode: "a4", html: "", pages })));
    return { root: host, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
