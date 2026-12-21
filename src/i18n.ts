import { useSyncExternalStore } from "react";
import { dialogLabels } from "./i18n/dialogs";
import { editorLabels } from "./i18n/editor";
import { menuLabels } from "./i18n/menu";
import { infraLabels } from "./i18n/infra";
import { codeLabels } from "./i18n/code";
import { presenterLabels } from "./i18n/presenter";

export const LANGUAGES = { ja: "日本語", en: "English", zh: "简体中文", ko: "한국어", vi: "Tiếng Việt" } as const;
export type UiLanguage = keyof typeof LANGUAGES;
const STORAGE_KEY = "kmark:ui:language:v1";
const labels: Readonly<Record<string, readonly [string, string, string, string]>> = {
  ...infraLabels, ...editorLabels, ...dialogLabels, ...menuLabels, ...codeLabels, ...presenterLabels,
};
const columns = { en: 0, zh: 1, ko: 2, vi: 3 } as const;

function storedLanguage(): UiLanguage {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "en" || value === "zh" || value === "ko" || value === "vi") return value;
  } catch { /* A private or restricted context may not provide storage. */ }
  return "ja";
}

let current = storedLanguage();
const subscribers = new Set<() => void>();
function applyLanguage(language: UiLanguage) {
  current = language;
  if (typeof document !== "undefined" && !document.documentElement.hasAttribute("data-handbook")) {
    document.documentElement.lang = language === "zh" ? "zh-CN" : language;
  }
  subscribers.forEach(notify => notify());
}

if (typeof window !== "undefined") {
  applyLanguage(current);
  window.addEventListener("storage", event => {
    if (event.key === STORAGE_KEY || event.key === null) applyLanguage(storedLanguage());
  });
}

export function setUiLanguage(language: UiLanguage) {
  try { localStorage.setItem(STORAGE_KEY, language); } catch { /* Keep the session setting. */ }
  applyLanguage(language);
}

export const getUiLanguage = () => current;
const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
};

export function useUiLanguage() {
  return useSyncExternalStore(subscribe, getUiLanguage, getUiLanguage);
}

/** Translate application messages only. Never pass document text or file names. */
export function t(source: string, language: UiLanguage = current): string {
  if (language === "ja" || !Object.prototype.hasOwnProperty.call(labels, source)) return source;
  return labels[source][columns[language]];
}
