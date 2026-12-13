/// <reference types="vite/client" />

declare module "virtual:kmark-grammars" {
  import type { LanguageRegistration } from "shiki/types";
  export function loadGrammar(id: string, builtins: Record<string, LanguageRegistration>): Promise<LanguageRegistration[]>;
}
