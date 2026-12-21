import { highlightCodeHtml } from "../../features/code/highlight";
import type { HelpLanguage } from "../../features/help/types";
import { renderMarkdownPreviewWithWasm } from "../../wasm/kmarkWeb";

const languageKey = "kmark:help:language:v1";

export function readHelpLanguage(): HelpLanguage {
  try {
    for (const key of [languageKey, "kmark:ui:language:v1"]) {
      const value = localStorage.getItem(key);
      if (value === "ja" || value === "en" || value === "zh" || value === "ko" || value === "vi") return value;
    }
    return "ja";
  } catch {
    return "ja";
  }
}

export function writeHelpLanguage(language: HelpLanguage) {
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    // Storage can be disabled in standalone browser windows.
  }
}

export async function copyHelpExample(code: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(code);
    return true;
  } catch {
    // WebView2 can restrict async clipboard access on local documents.
    const previous = document.activeElement;
    const field = document.createElement("textarea");
    field.readOnly = true;
    field.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none";
    field.value = code;
    document.body.append(field);
    try {
      field.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    }
  }
}

// Help and offline library previews keep the renderer's typography
// and tables while disallowing embedded resources, form controls and external
// navigation. A template is inert until the filtered content is mounted.
const tags = new Set((
  "p br a strong em b i del s u span code pre h1 h2 h3 h4 h5 h6 blockquote ol ul li " +
  "dd dt dl table thead tbody tr th td tfoot caption colgroup col ruby rt rp kbd hr div sup sub mark"
).split(" "));
const attributes = new Set(["title", "colspan", "rowspan", "start", "align", "scope", "class", "dir", "lang", "data-checked"]);
const styleProperty = /^(?:color|font(?:-.+)?|text-.+|line-height|letter-spacing|white-space|background(?:-color)?|border(?:-.+)?|(?:max-|min-)?(?:width|height)|padding(?:-.+)?|margin(?:-.+)?|display|flex(?:-.+)?|grid-(?:template-(?:rows|columns)|auto-flow)|align-.+|justify-.+|gap|opacity|vertical-align|table-layout|box-shadow)$/u;

export async function renderHelpContent(source: string): Promise<string> {
  const rendered = await renderMarkdownPreviewWithWasm(source, null, "standard", {
    underscoreUnderline: true, doubleUnderscoreUnderline: false, dummyLanguage: readHelpLanguage(),
  });
  if (rendered.mode !== "standard") throw new Error("Expected standard help content");
  return offlinePreviewHtml(rendered.html);
}

export async function offlinePreviewHtml(html: string): Promise<string> {
  const template = document.createElement("template");
  template.innerHTML = await highlightCodeHtml(html);
  for (const node of template.content.querySelectorAll("*")) {
    if (node instanceof SVGElement && (node.localName === "svg" || node.localName === "path")
      && node.closest(".markdown-task-checkbox")) {
      for (const name of node.getAttributeNames()) {
        if (name !== "viewBox" && name !== "d") node.removeAttribute(name);
      }
      continue;
    }
    if (!(node instanceof HTMLElement) || !tags.has(node.localName)) {
      node.replaceWith(node.getAttribute("alt") ?? "");
      continue;
    }
    for (const name of node.getAttributeNames()) {
      if (name === "href" && node.localName === "a" && /^#[\w.-]+$/u.test(node.getAttribute(name) ?? "")) continue;
      if (name === "style") {
        for (const property of Array.from(node.style)) {
          if (!styleProperty.test(property) || /url\s*\(|image-set\s*\(|[\\@]/iu.test(node.style.getPropertyValue(property))) {
            node.style.removeProperty(property);
          }
        }
      } else if (!attributes.has(name)) node.removeAttribute(name);
    }
  }
  return template.innerHTML;
}
