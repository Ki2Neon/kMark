import { createHighlighterCore } from "shiki/core";
import { createOnigurumaEngine } from "shiki/engine/oniguruma";
import { loadGrammar } from "virtual:kmark-grammars";
import type { LanguageRegistration } from "shiki/types";
import { mathGrammars } from "./mathGrammars";
import { kmarkGrammars } from "./kmarkGrammars";
import { embeddedCpp } from "./embeddedCpp";
import { classHighlighter, highlightTree } from "@lezer/highlight";
import { MAX_TOKENS, tokenKinds, type CodeToken, type TokenKind, type TokenRequest, type TokenResponse } from "./tokens";

const localGrammars = { ...mathGrammars, ...kmarkGrammars, cpp: embeddedCpp };

// Use theme slots as a compact lookup table. Colors on screen and on paper
// come from code.css, independent of the TextMate grammar and editor theme.
const scopes: Record<TokenKind, string> = {
  keyword: "keyword, storage, constant.language, support.constant, markup.bold",
  type: "entity.name.type, entity.name.class, entity.name.namespace, support.type, support.class, storage.type.primitive, entity.name.struct",
  function: "entity.name.function, support.function, meta.function-call, variable.function, entity.name.section",
  string: "string, markup.inline.raw, constant.character, markup.inserted",
  comment: "comment, punctuation.definition.comment",
  number: "constant.numeric, constant.other, constant.character.escape",
  variable: "variable, entity.other.attribute-name, meta.object-literal.key, support.variable, support.type.property-name",
  operator: "keyword.operator, punctuation.accessor, markup.deleted",
  tag: "entity.name.tag, punctuation.definition.tag, entity.name.label, markup.heading",
  punctuation: "punctuation, meta.brace",
};
const theme = "kmark";
const create = () => createHighlighterCore({
  engine: createOnigurumaEngine(import("shiki/wasm")),
  langs: [],
  themes: [{
    name: theme, type: "dark",
    settings: [
      { settings: { foreground: "#000000", background: "#ffffff" } },
      ...tokenKinds.map((kind, i) => ({
        scope: scopes[kind],
        settings: { foreground: "#" + (i + 1).toString(16).padStart(6, "0") },
      })),
    ],
  }],
});
let engine: ReturnType<typeof create> | undefined;

// Diagram languages keep their own comment and quotation rules. Consume
// entire multi-line literals before testing identifiers or separators.
const plantTokens = /\/'[\s\S]*?(?:'\/|$)|'[^\n]*|"(?:\\.|[^"\\])*"?|[!@][\w-]+|[-.<=]+[<>.=-]+|#[a-f\d]{3,8}\b|\b\d+(?:\.\d+)?\b|[\p{L}_][\p{L}\d_]*|[{}()[\]:;]/giu;
const dotTokens = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"?|->|--|=|-?\d+(?:\.\d+)?|[\p{L}_][\p{L}\d_]*|[{}()[\]:;,]/gu;
const plantWords = new Set(("actor participant class abstract interface object enum component package database " +
  "entity rectangle folder node cloud note left right over of as end start stop if else elseif then endif " +
  "while endwhile repeat fork split activate deactivate title skinparam hide show legend alt loop return " +
  "group opt par box boundary control collections queue usecase namespace state together allowmixing").split(" "));
const dotWords = new Set(["strict", "graph", "digraph", "node", "edge", "subgraph"]);
function diagramTokens(source: string, plant: boolean) {
  const result: CodeToken[] = [];
  for (const match of source.matchAll(plant ? plantTokens : dotTokens)) {
    const word = match[0];
    const from = match.index!;
    const kind: TokenKind = /^(?:\/|'|#)/u.test(word) && !(plant && word.startsWith("#")) ? "comment"
      : word.startsWith('"') ? "string"
      : /^[!@]/u.test(word) || (plant ? plantWords : dotWords).has(word.toLowerCase()) ? "keyword"
      : /^#|^-?\d/u.test(word) ? "number"
      : /^[-.<=>]/u.test(word) ? "operator"
      : /^[\p{L}_]/u.test(word) ? "variable" : "punctuation";
    result.push([from, from + word.length, kind]);
    if (result.length > MAX_TOKENS) return [];
  }
  return result;
}

const cmTokens: Record<string, TokenKind> = {
  keyword: "keyword", atom: "keyword", bool: "keyword", modifier: "keyword", self: "keyword",
  typeName: "type", className: "type", namespace: "type", definition: "function",
  string: "string", string2: "string", regexp: "string", comment: "comment",
  number: "number", variableName: "variable", propertyName: "variable", labelName: "variable",
  operator: "operator", tagName: "tag", attributeName: "variable", separator: "punctuation",
  punctuation: "punctuation", bracket: "punctuation", meta: "type",
};

async function tokenize({ source, language, cmName, grammar }: TokenRequest): Promise<CodeToken[]> {
  if (language === "plantuml" || language === "dot") return diagramTokens(source, language === "plantuml");
  const result: CodeToken[] = [];
  if (cmName) {
    const { languages } = await import("@codemirror/language-data");
    const description = languages.find(lang => lang.name === cmName);
    if (!description) throw new Error("unknown grammar");
    const { language: parserLanguage } = await description.load();
    highlightTree(parserLanguage.parser.parse(source), classHighlighter, (from, to, classes) => {
      for (const cls of classes.split(" ")) {
        const kind = cmTokens[cls.slice(4)];
        if (kind) {
          result.push([from, to, kind]);
          if (result.length > MAX_TOKENS) throw new Error("token limit");
          break;
        }
      }
    });
    return result;
  }
  const highlighter = await (engine ??= create());
  if (!highlighter.getLoadedLanguages().includes(language)) {
    if (grammar) {
      await highlighter.loadLanguage({ ...grammar, name: language } as LanguageRegistration);
    } else {
      await highlighter.loadLanguage(...await loadGrammar(language, localGrammars));
    }
  }
  const lines = highlighter.codeToTokensBase(source, { lang: language, theme });
  for (const line of lines) for (const token of line) {
    const kind = tokenKinds[Number.parseInt(token.color?.slice(1) ?? "", 16) - 1];
    if (kind && token.content.trim()) result.push([token.offset, token.offset + token.content.length, kind]);
    if (result.length > MAX_TOKENS) return [];
  }
  return result;
}

self.onmessage = async (event: MessageEvent<TokenRequest>) => {
  let response: TokenResponse;
  try {
    response = { tokens: await tokenize(event.data) };
  } catch {
    response = { tokens: [], failed: true };
  }
  self.postMessage(response);
};
