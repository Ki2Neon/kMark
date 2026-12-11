import css from "./viewer.css?inline";

/** Read only the viewer variant required by this document from the bundled app. */
export async function loadPortableViewerAssets(hasModels: boolean, signal?: AbortSignal) {
  const name = hasModels ? "portable-viewer.model.js" : "portable-viewer.js";
  const url = new URL(import.meta.env.BASE_URL + name, document.baseURI);
  const response = await fetch(url, { signal });
  if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("ポータブルHTMLの表示コードを読み込めませんでした");
  }
  return { css, script: await response.text() };
}
