import css from "./viewer.css?inline";
import { getUiLanguage, t, type UiLanguage } from "../i18n";

/** Read only the viewer variant required by this document from the bundled app. */
export async function loadPortableViewerAssets(
  hasModels: boolean,
  signal?: AbortSignal,
  language: UiLanguage = getUiLanguage(),
) {
  const name = hasModels ? "portable-viewer.model.js" : "portable-viewer.js";
  const url = new URL(import.meta.env.BASE_URL + name, document.baseURI);
  const response = await fetch(url, { signal });
  if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
    throw new Error(t("ポータブルHTMLの表示コードを読み込めませんでした", language));
  }
  // Only an allowlisted language tag may be embedded as executable source.
  const lang = language === "en" || language === "ko" || language === "vi" ? language : language === "zh" ? "zh-CN" : "ja";
  return { css, script: `document.documentElement.lang="${lang}";\n${await response.text()}` };
}
