import {
  getCodePreferences, MAX_GRAMMAR_BYTES, parseCustomGrammar, setCodePreferences,
  type CodeIndent, type CodePreferences, type CustomGrammar,
} from "./preferences";
import { codeLanguages, findCodeLanguage, type CodeLanguage } from "./registry";

export function matchingLanguages(query: string, grammars: readonly CustomGrammar[]): readonly CodeLanguage[] {
  // Disabled grammars stay visible here so they can be enabled again.
  const disabled = grammars.filter(g => !g.enabled).map(({ id, name, aliases }) =>
    ({ id, name, aliases, engine: "custom" as const }));
  const all = [...codeLanguages(), ...disabled];
  const term = query.trim().toLowerCase();
  if (!term) return all;
  const exact: CodeLanguage[] = [];
  const partial: CodeLanguage[] = [];
  for (const language of all) {
    const labels = [language.id, language.name.toLowerCase(), ...language.aliases];
    if (labels.includes(term)) exact.push(language);
    else if (labels.some(label => label.includes(term))) partial.push(language);
  }
  return [...exact, ...partial];
}

export function changeIndent(id: string, indent: CodeIndent | null): void {
  const preferences = getCodePreferences();
  const indents = { ...preferences.indents };
  if (indent) indents[id] = indent;
  else delete indents[id];
  setCodePreferences({ ...preferences, indents });
}

export function updateGrammar(id: string, enabled: boolean | null): void {
  const preferences = getCodePreferences();
  if (enabled !== null) {
    const grammars = preferences.grammars.map(g => g.id === id ? { ...g, enabled } : g);
    setCodePreferences({ ...preferences, grammars });
    return;
  }
  const indents = { ...preferences.indents };
  delete indents[id];
  setCodePreferences({ ...preferences, grammars: preferences.grammars.filter(g => g.id !== id), indents });
}

function conflict(state: CodePreferences, token: string): boolean {
  return !!findCodeLanguage(token) || state.grammars.some(g => g.id === token || g.aliases.includes(token));
}

export async function importGrammar(file: File): Promise<CustomGrammar> {
  if (!/\.json$/iu.test(file.name)) throw new Error("無効な TextMate JSON");
  if (file.size > MAX_GRAMMAR_BYTES) throw new Error("文法のファイルは 1 MiB 以下にする");
  let grammar: CustomGrammar;
  try {
    grammar = parseCustomGrammar(await file.text());
  } catch (error) {
    throw new Error(error === "include" ? "文法の外部参照は使用不可" : "無効な TextMate JSON");
  }
  // Load the latest snapshot after reading the file in case another window saved.
  const current = getCodePreferences();
  if ([grammar.id, ...grammar.aliases].some(token => conflict(current, token))) {
    throw new Error("文法の識別子または別名がすでに使用中");
  }
  setCodePreferences({ ...current, grammars: [...current.grammars, grammar] });
  return grammar;
}
