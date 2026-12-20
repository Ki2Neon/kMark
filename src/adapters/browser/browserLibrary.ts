import type { LibraryTab } from "../../domain/library";

const key = "kmark:library:tab:v1";
let lastTab: LibraryTab | null = null;

export function readLibraryTab(): string | null {
  try { return localStorage.getItem(key) ?? lastTab; }
  catch { return lastTab; }
}

export function rememberLibraryTab(tab: LibraryTab) {
  lastTab = tab;
  try { localStorage.setItem(key, tab); }
  catch { /* Keep the current window's choice when storage is restricted. */ }
}
