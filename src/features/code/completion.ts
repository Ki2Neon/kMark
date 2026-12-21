import {
  CompletionContext, completeFromList, snippetCompletion,
  type Completion, type CompletionResult, type CompletionSource,
} from "@codemirror/autocomplete";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { codeTokens } from "./highlight";
import { codeLine, localCode } from "./localLanguage";
import { getCodePreferences } from "./preferences";
import { codeContext } from "./regions";
import { codeLanguages, findCodeLanguage, type CodeLanguage } from "./registry";
import { codeVocabulary } from "./support";

type Context = NonNullable<ReturnType<typeof codeContext>>;
const word = /[\p{L}\p{N}_$@-]/u;
const plain: CodeLanguage = { id: "text", name: "Plain text", aliases: [], engine: "builtin" };

export function canReopenCode(state: EditorState, pos: number, editing: boolean) {
  if (!getCodePreferences().autoComplete) return false;
  const context = codeContext(state, pos);
  if (!context || context.part === "delimiter") return false;
  if (context.part === "info") return pos >= context.block.infoFrom && pos <= context.block.infoTo
    && (editing || pos < context.block.infoTo);
  return word.test(state.sliceDoc(Math.max(0, pos - 1), pos))
    && (editing || word.test(state.sliceDoc(pos, pos + 1)));
}

function completeLabel(context: CompletionContext, { block }: Context): CompletionResult | null {
  const { state, pos } = context;
  if (pos < block.infoFrom || pos > block.infoTo) return null;
  const prefix = state.sliceDoc(block.infoFrom, pos).toLowerCase();
  const exact = findCodeLanguage(prefix);
  const options = codeLanguages()
    .filter(language => [language.id, language.name, ...language.aliases].some(name => name.toLowerCase().startsWith(prefix)))
    .sort((a, b) => Number(b === exact) - Number(a === exact))
    .map(({ id, name, aliases }) => ({ label: id, type: "type", detail: name + (aliases.length ? " · " + aliases.join(", ") : "") }));
  return {
    from: block.infoFrom, to: block.infoTo, options, filter: false,
    // Refilter the open list synchronously, including aliases and backspace.
    update(_result, _from, _to, next) {
      const region = codeContext(next.state, next.pos);
      return region?.part === "info" ? completeLabel(next, region) : null;
    },
  };
}

type Local = NonNullable<ReturnType<typeof localCode>>;

function inLiteral(local: Local, id: string, before: string): boolean {
  const tree = ensureSyntaxTree(local.state, local.pos, 12) ?? syntaxTree(local.state);
  for (let node = tree.resolveInner(local.pos, -1); node; ) {
    if (/Comment/iu.test(node.name)) return true;
    if (/String|RegExp|AttributeValue/iu.test(node.name)) {
      return node.to > local.pos || !/["'`]$/u.test(before);
    }
    if (!node.parent) break;
    node = node.parent;
  }
  // Built-in diagram grammars have no CodeMirror parser.
  if (id === "mermaid") return /^\s*%%/u.test(before);
  if (id === "plantuml") return /^\s*'/u.test(before);
  if (id === "dot") return /^\s*(?:#|\/\/)/u.test(before);
  return false;
}

async function languageOptions(local: Local, explicit: boolean) {
  const context = new CompletionContext(local.state, local.pos, explicit);
  const sources = new Set(local.state.languageDataAt<CompletionSource | readonly Completion[]>("autocomplete", local.pos));
  return Promise.all(Array.from(sources, async source => {
    try {
      return await (typeof source === "function" ? source : completeFromList(source))(context);
    } catch {
      // A parser-specific provider may require a live view. The local
      // vocabulary and other sources remain usable without one.
      return null;
    }
  }));
}

const members: Readonly<Record<string, string>> = {
  console: "log error warn info debug trace table time timeEnd",
  Math: "abs ceil floor max min pow random round sqrt trunc",
  JSON: "parse stringify",
  Object: "entries keys values assign freeze fromEntries",
  document: "querySelector querySelectorAll getElementById createElement addEventListener",
  window: "addEventListener setTimeout clearTimeout requestAnimationFrame location",
};

export async function completeCode(context: CompletionContext, region: Context, explicit: boolean): Promise<CompletionResult | null> {
  const prefs = getCodePreferences();
  if (!explicit && !prefs.autoComplete) return null;
  const { pos, state } = context;
  const { block, part } = region;
  if (part === "info") return completeLabel(context, region);
  if (part !== "body") return null;
  const language = findCodeLanguage(block.language) ?? plain;
  const { start, line, prefix } = codeLine(state, block, pos);
  if (pos < start) return null;
  const before = state.sliceDoc(start, pos);
  const after = state.sliceDoc(pos, line.to);
  const left = before.match(/[\p{L}\p{N}_$@-]+$/u)?.[0] ?? "";
  const right = after.match(/^[\p{L}\p{N}_$@-]+/u)?.[0] ?? "";
  if (!explicit && !left && !/[.<:]$/u.test(before)) return null;
  context.addEventListener("abort", () => {}, { onDocChange: true });
  const stale = () => context.aborted || prefs !== getCodePreferences()
    || (context.view && (context.view.state.doc !== state.doc || context.view.state.selection.main.head !== pos));
  if (language.cm && !language.cm.support) {
    try { await language.cm.load(); } catch { /* Offline fallback below. */ }
  }
  if (stale()) return null;
  const local = localCode(state, block, pos);
  if (!local || inLiteral(local, language.id, before)) return null;
  // TextMate-only languages have no local syntax tree. Reuse the editor's
  // tokens so suggestions stay out of literal text and comments there too.
  if (!language.cm?.support && language !== plain) {
    const tokens = await codeTokens(language.id, local.state.doc.toString());
    if (stale() || tokens.some(([from, to, kind]) => from < local.pos && local.pos <= to
      && (kind === "comment" || kind === "string"))) return null;
  }
  const native = await languageOptions(local, explicit);
  if (stale()) return null;

  const options = new Map<string, Completion>();
  const add = (option: Completion) => {
    if (!options.has(option.label)) options.set(option.label, option);
  };
  const { id } = language;
  const vocab = codeVocabulary(id);
  const object = /^(?:javascript|typescript|jsx|tsx)$/u.test(id)
    ? /([\w$]+)\.$/u.exec(before.slice(0, before.length - left.length))?.[1] : undefined;
  const tag = /^(?:html|vue|vue-html|svelte)$/u.test(id) && before.endsWith("<" + left);
  const from = pos - left.length;
  let to = pos + right.length;
  if (object && Object.prototype.hasOwnProperty.call(members, object)) {
    for (const label of members[object].split(" ")) add({ label, type: "method" });
  }
  if (vocab && !object) {
    if (!tag) {
      const continuation = prefix.includes(">") ? prefix.slice(prefix.match(/^\s*/u)![0].length) + before.match(/^\s*/u)![0] : "";
      for (const [label, template] of Object.entries(vocab.templates)) {
        add(snippetCompletion(template.replace(/\n/gu, "\n" + continuation), { label, type: "snippet", detail: language.name }));
      }
    }
    for (const label of vocab.words.split(" ")) add({ label, type: "keyword" });
  }
  for (const result of native) {
    if (!result || !result.options.length || result.from < local.line.from || result.from > local.pos) continue;
    const resultFrom = pos - local.pos + result.from;
    const resultTo = pos - local.pos + (result.to ?? local.pos);
    if (resultFrom !== from || resultTo > line.to) continue;
    to = Math.max(to, resultTo);
    result.options.forEach(add);
  }

  // Restrict identifiers to this code block and bound scan/output for large files.
  if (!object && !tag) {
    const low = Math.max(0, local.pos - 24_000);
    const nearby = local.state.sliceDoc(low, local.pos + 24_000);
    let count = 0;
    for (const match of nearby.matchAll(/[\p{L}_$][\p{L}\p{N}_$]{1,79}/gu)) {
      if (low + match.index! === local.pos - left.length) continue;
      const label = match[0];
      if (!left || label.toLowerCase().startsWith(left.toLowerCase())) {
        add({ label, type: "variable" });
        if (++count >= 150) break;
      }
    }
  }
  const candidates = [...options.values()].filter(option => option.label.toLowerCase().startsWith(left.toLowerCase()));
  if (!candidates.length || (!explicit && !right && candidates.length === 1 && candidates[0].label === left
      && !candidates[0].apply)) return null;
  return { from, to, options: candidates, filter: false };
}
