import type { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import catalogue from "./languages.json";
import { getCodePreferences, type CustomGrammar } from "./preferences";

export type CodeLanguage = {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly engine: "shiki" | "codemirror" | "builtin" | "custom";
  readonly cm?: LanguageDescription;
};

const descriptions = new Map(languages.map(cm => [cm.name, cm]));
const builtins: readonly CodeLanguage[] = catalogue.map(entry => ({
  id: entry.id, name: entry.name, aliases: entry.aliases,
  engine: entry.engine as CodeLanguage["engine"],
  cm: entry.cmName ? descriptions.get(entry.cmName) : undefined,
}));

let active: readonly CustomGrammar[] | undefined;
let all: readonly CodeLanguage[] = [];
const byId = new Map<string, CodeLanguage>();

/** The same unambiguous catalogue drives completions, Edit and every output.
 * An imported grammar cannot redirect a built-in name or its aliases. */
export function codeLanguages(): readonly CodeLanguage[] {
  const { grammars } = getCodePreferences();
  if (active === grammars) return all;
  active = grammars;
  const entries = [...builtins];
  byId.clear();
  for (const language of entries) {
    byId.set(language.id, language);
    for (const alias of language.aliases) byId.set(alias, language);
  }
  for (const { id, name, aliases, enabled } of grammars) {
    if (!enabled || byId.has(id)) continue;
    const language: CodeLanguage = { id, name, aliases, engine: "custom" };
    entries.push(language);
    byId.set(id, language);
    for (const alias of aliases) if (!byId.has(alias)) byId.set(alias, language);
  }
  all = entries;
  return all;
}

export function findCodeLanguage(label: string): CodeLanguage | undefined {
  codeLanguages();
  const key = label.trim().split(/\s/u, 1)[0].toLowerCase();
  return byId.get(key);
}
