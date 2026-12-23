import {
  insertCompletionText,
  pickedCompletion,
  snippetCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSection,
  type CompletionSource,
} from "@codemirror/autocomplete";
import { EditorSelection, type Text } from "@codemirror/state";
import { type EditorView } from "@codemirror/view";
import { markKmarkPair, ratioInputWithDefault } from "../../../adapters/editor/codeMirrorKmarkInput";
import { getUiLanguage, type UiLanguage } from "../../../i18n";
import { createKmarkSuggestions, isKmarkFontFamilyParamName, isKmarkPathParamName } from "../core/createKmarkSuggestions";
import { applicableParam, resolveKmarkSpec } from "../core/kmarkBindings";
import { type KmarkCompletionItem, type KmarkCompletionSection, type KmarkPathCompletionEntry } from "../core/types";
import { completionSections } from "../schema/completionLocale";
import { loadLocalFontFamilies } from "./localFontFamilies";

const sectionRanks: Record<KmarkCompletionSection, number> = {
  dummy: 72,
  image: 10, video: 15, model: 18, mermaid: 19, plantuml: 20, heading: 21,
  scope: 30, table: 40, text: 50, toc: 60, page: 65, style: 70, snippet: 80, general: 90,
};
const sections = new Map<string, CompletionSection>();

function sectionFor(key: KmarkCompletionSection, language: UiLanguage): CompletionSection {
  const id = language + "." + key;
  let section = sections.get(id);
  if (!section) {
    section = { name: completionSections[key][language], rank: sectionRanks[key] };
    sections.set(id, section);
  }
  return section;
}

export type KmarkPathCompletionFilter =
  | { readonly kind: "all" }
  | { readonly kind: "extensions"; readonly extensions: readonly string[] };

export type KmarkPathCompletionRequest = {
  readonly filter: KmarkPathCompletionFilter;
  readonly input: string;
  readonly markdownFilePath: string;
};

export type KmarkPathCompletionProvider = (
  request: KmarkPathCompletionRequest,
) => Promise<readonly KmarkPathCompletionEntry[]>;

export type CodeMirrorKmarkCompletionSourceOptions = {
  readonly markdownFilePath?: string | null;
  readonly pathCompletionProvider?: KmarkPathCompletionProvider;
  /** Markdown snippets are only a fallback for an explicit request outside kMark. */
  readonly markdownFallback?: CompletionSource;
};

const IMAGE_PATH_COMPLETION_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"] as const;

let source: { readonly doc: Text; readonly markdown: string } | undefined;

/** Caret updates share CodeMirror's immutable buffer and the core directive index. */
export function completionMarkdown(doc: Text): string {
  if (source?.doc !== doc) source = { doc, markdown: doc.toString() };
  return source.markdown;
}

export function createCodeMirrorKmarkCompletionSource(options: CodeMirrorKmarkCompletionSourceOptions = {}) {
  return async (context: CompletionContext, explicit = context.explicit): Promise<CompletionResult | null> => {
    if (context.aborted) return null;
    const { doc } = context.state;
    const input = {
      markdown: completionMarkdown(doc),
      language: getUiLanguage(),
      cursorOffset: context.pos,
      explicit,
    };
    const firstResult = createKmarkSuggestions(input);
    if (!firstResult.context.active) {
      return explicit && context.explicit ? options.markdownFallback?.(context) ?? null : null;
    }
    const { contexts, currentParamName, mode } = firstResult.context;
    if (mode === "parameter-value" && currentParamName) {
      const spec = resolveKmarkSpec(currentParamName, contexts);
      if (!spec || !applicableParam(spec, contexts)) return null;
    }

    // An asynchronous file/font response may only complete the exact token
    // that triggered it. A new keystroke must be able to start a fresh query.
    context.addEventListener("abort", () => {}, { onDocChange: true });
    const fontFamilies = currentParamName !== undefined
      && isKmarkFontFamilyParamName(currentParamName)
      ? await loadLocalFontFamilies()
      : [];
    const pathCompletions = currentParamName !== undefined
      && isKmarkPathParamName(currentParamName)
      && options.markdownFilePath !== null
      && options.markdownFilePath !== undefined
      && options.pathCompletionProvider !== undefined
      ? await options.pathCompletionProvider({
        filter: pathCompletionFilterForParam(currentParamName),
        input: firstResult.context.currentValuePrefix ?? "",
        markdownFilePath: options.markdownFilePath,
      }).catch(() => [])
      : [];
    if (input.language !== getUiLanguage() || context.aborted || (context.view && (context.view.state.doc !== doc
        || !context.view.state.selection.eq(context.state.selection)))) return null;
    const resolvedResult = fontFamilies.length > 0 || pathCompletions.length > 0
      ? createKmarkSuggestions({ ...input, fontFamilies, pathCompletions })
      : firstResult;

    if (!resolvedResult.items.length) {
      return null;
    }

    return {
      from: resolvedResult.context.replaceRange.start,
      options: resolvedResult.items.map(item => toCodeMirrorCompletion(item, input.language)),
      to: resolvedResult.context.replaceRange.end,
      // Matching is already alias-aware. CodeMirror filtering would hide the
      // canonical name when entering a legacy prefix such as `bg`.
      filter: false,
    };
  };
}

function pathCompletionFilterForParam(paramName: string): KmarkPathCompletionFilter {
  if (paramName === "video_poster") {
    return {
      kind: "extensions",
      extensions: IMAGE_PATH_COMPLETION_EXTENSIONS,
    };
  }

  return { kind: "all" };
}

function toCodeMirrorCompletion(item: KmarkCompletionItem, language: UiLanguage): Completion {
  const completion = {
    detail: item.detail,
    info: item.description,
    label: item.label,
    displayLabel: item.displayLabel,
    section: item.section === undefined ? undefined : sectionFor(item.section, language),
    sortText: item.sortText,
    type: toCodeMirrorCompletionType(item.kind),
  };

  if (item.snippet === true) {
    return snippetCompletion(item.insertText, completion);
  }

  return {
    ...completion,
    apply: item.kind === "parameter" || item.kind === "group"
      ? applyParameterCompletion(item)
      : item.kind === "path"
        ? applyPathCompletion(item)
        : item.insertText,
  };
}

function applyParameterCompletion(item: KmarkCompletionItem): Completion["apply"] {
  return (view, completion, from, to) => {
    if (item.insertText.trimStart() === "ratio:") {
      const edit = ratioInputWithDefault(view.state, from, to, item.insertText.slice(0, -1));
      if (edit) {
        view.dispatch({ ...edit, userEvent: "input.complete", annotations: pickedCompletion.of(completion) });
        return;
      }
    }
    const insertion = insertCompletionText(view.state, item.insertText, from, to);
    const cursorOffset = item.cursorOffset ?? (item.insertText.endsWith(':""') ? item.insertText.length - 1 : undefined);
    const caret = cursorOffset === undefined ? undefined : from + cursorOffset;
    view.dispatch({
      ...insertion,
      selection: caret === undefined ? insertion.selection : EditorSelection.cursor(caret),
      effects: caret === undefined ? insertion.effects : markKmarkPair(caret - 1, caret),
      annotations: pickedCompletion.of(completion),
    });
    if (caret !== undefined || item.insertText.endsWith(":")) continueCompletion(view);
  };
}

function applyPathCompletion(item: KmarkCompletionItem): Completion["apply"] {
  return (view, completion, from, to) => {
    view.dispatch({
      ...insertCompletionText(view.state, item.insertText, from, to),
      annotations: pickedCompletion.of(completion),
    });

    if (item.pathEntryKind !== "directory") {
      return;
    }

    continueCompletion(view);
  };
}

function continueCompletion(view: EditorView): void {
  const { doc, selection } = view.state;
  queueMicrotask(() => {
    if (view.hasFocus && view.state.doc === doc && view.state.selection.eq(selection)) startCompletion(view);
  });
}

function toCodeMirrorCompletionType(kind: KmarkCompletionItem["kind"]): Completion["type"] {
  switch (kind) {
    case "group":
    case "parameter":
      return "property";
    case "value":
    case "style":
    case "path":
      return "constant";
    case "snippet":
      return "keyword";
  }
}
