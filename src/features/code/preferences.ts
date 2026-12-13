import {
  isKmarkWebInitialized, normalizeCodePreferencesWithWasmSync, parseCustomGrammarWithWasmSync,
} from "../../wasm/kmarkWeb";

export type CustomGrammar = {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly enabled: boolean;
  readonly grammar: Record<string, unknown>;
};

export type CodeIndent = { readonly useTabs: boolean; readonly width: number };
export type CodePreferences = {
  readonly grammars: readonly CustomGrammar[];
  readonly autoIndent: boolean;
  readonly closeBrackets: boolean;
  readonly autoComplete: boolean;
  readonly indents: Readonly<Record<string, CodeIndent>>;
};

// Each Tauri window and its capture WebView share the app origin. Load lazily
// after WASM initialization so opening a window does not require an async IPC.
const STORAGE_KEY = "kmark:code-preferences:v1";
const FALLBACK: CodePreferences = {
  grammars: [], autoIndent: true, closeBrackets: true, autoComplete: true, indents: {},
};
export const MAX_GRAMMAR_BYTES = 1024 * 1024;
const listeners = new Set<() => void>();
let snapshot: CodePreferences | undefined;
let grammarKey = "[]";
let grammarRevision = 0;

function accept(next: CodePreferences) {
  const key = JSON.stringify(next.grammars);
  if (key === grammarKey && snapshot) {
    snapshot = { ...next, grammars: snapshot.grammars };
  } else {
    snapshot = next;
    if (key !== grammarKey) ++grammarRevision;
    grammarKey = key;
  }
}

function readPreferences(): CodePreferences {
  if (typeof window === "undefined") return FALLBACK;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return JSON.parse(normalizeCodePreferencesWithWasmSync(stored ?? "{}")) as CodePreferences;
  } catch {
    // Storage may be inaccessible or contain an unsupported grammar.
    // Never pass unchecked JSON to the renderer.
  }
  return FALLBACK;
}

export function getCodePreferences(): CodePreferences {
  // Reading the language catalogue during module import must not cache an
  // empty state before WASM can validate the saved grammars.
  if (!snapshot && !isKmarkWebInitialized()) return FALLBACK;
  if (!snapshot) accept(readPreferences());
  return snapshot!;
}

/** Window-local revision for editor and preview caches. */
export function getCodeGrammarRevision(): number {
  getCodePreferences();
  return grammarRevision;
}

export function subscribeCodePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function parseCustomGrammar(text: string): CustomGrammar {
  return JSON.parse(parseCustomGrammarWithWasmSync(text)) as CustomGrammar;
}

/** Publish only after storage accepts the entire validated snapshot. */
export function setCodePreferences(next: CodePreferences): void {
  const normalized = normalizeCodePreferencesWithWasmSync(JSON.stringify(next));
  window.localStorage.setItem(STORAGE_KEY, normalized);
  accept(JSON.parse(normalized) as CodePreferences);
  listeners.forEach(notify => notify());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", event => {
    if (!snapshot || (event.key !== STORAGE_KEY && event.key !== null)) return;
    accept(readPreferences());
    listeners.forEach(notify => notify());
  });
}
