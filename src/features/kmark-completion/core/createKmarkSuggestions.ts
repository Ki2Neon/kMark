import { parseKmarkParamTokens } from "../../../domain/kmarkScopeSyntax";
import { parameterExample } from "../../help/referenceExamples";
import type { HelpLanguage } from "../../help/types";
import { completionSections, completionTerms, localizedPrefix, parameterText, snippetText } from "../schema/completionLocale";
import { findKmarkParamSpec, isKmarkGroup, isValidKmarkValue, KMARK_PARAM_SPECS } from "../schema/kmarkParamSpecs";
import { KMARK_SNIPPET_SPECS } from "../schema/kmarkSnippetSpecs";
import {
  KMARK_BOOLEAN_VALUE_PRESETS,
  KMARK_COLOR_VALUE_PRESETS,
  KMARK_LENGTH_VALUE_PRESETS,
  KMARK_PAGE_LENGTH_VALUE_PRESETS,
  KMARK_SIZE_VALUE_PRESETS,
  kmarkFontSizePresets,
} from "../schema/kmarkValuePresets";
import { applicableParam, resolveKmarkSpec } from "./kmarkBindings";
import { detectKmarkCompletionContext } from "./detectKmarkCompletionContext";
import {
  type KmarkCompletionContext,
  type KmarkCompletionItem,
  type KmarkCompletionResult,
  type KmarkCompletionSection,
  type KmarkParamContext,
  type KmarkPathCompletionEntry,
  type KmarkParamSpec,
} from "./types";

export function createKmarkSuggestions(input: {
  readonly markdown: string;
  readonly cursorOffset: number;
  readonly explicit?: boolean;
  readonly language?: HelpLanguage;
  readonly fontFamilies?: readonly string[];
  readonly pathCompletions?: readonly KmarkPathCompletionEntry[];
}): KmarkCompletionResult {
  const language = input.language ?? "ja";
  const context = detectKmarkCompletionContext(input);

  if (!context.active || context.mode === "unknown") {
    return { context, items: [] };
  }

  if (context.mode === "style-use") {
    return {
      context,
      items: createStyleUseSuggestions(context, language),
    };
  }

  if (context.mode === "parameter-value" || context.mode === "style-define") {
    return {
      context,
      items: createValueSuggestions(context, input.fontFamilies ?? [], input.pathCompletions ?? [], language),
    };
  }

  const prefix = context.paramPrefix ?? "";
  const search = localizedPrefix(context.directiveText, prefix, language);
  const query = search === prefix ? context : {
    ...context,
    paramPrefix: search,
    replaceRange: { ...context.replaceRange, start: context.replaceRange.start - (search.length - prefix.length) },
  };
  const items = [
    ...createParamNameSuggestions(query, language),
    ...createSnippetSuggestions(query, language),
  ].sort(compareCompletionItems);
  return {
    context: query,
    items: context.directiveText === ""
      ? items.map(item => ({ ...item, insertText: " " + item.insertText,
        cursorOffset: item.cursorOffset === undefined ? undefined : item.cursorOffset + 1 }))
      : items,
  };
}

/** Match canonical/local keys, translated labels and root aliases without letting
 * CodeMirror filter out a candidate merely because its display label differs. */
function matchRank(prefix: string, ...words: string[]): number {
  if (!prefix) return 1;
  let rank = 0;
  for (const word of words) {
    const normalized = word.toLowerCase();
    if (normalized === prefix) return 4;
    if (normalized.startsWith(prefix)) rank = Math.max(rank, 3);
    else if (normalized.includes(prefix)) rank = Math.max(rank, 2);
  }
  return rank;
}

function createParamNameSuggestions(context: KmarkCompletionContext, language: HelpLanguage): KmarkCompletionItem[] {
  const prefix = (context.paramPrefix ?? "").toLowerCase();
  const parent = context.group ? context.group + "_" : "";
  const existingAlias = context.existingValue && !parent && findKmarkParamSpec(prefix)?.aliases?.includes(prefix);
  const aliasTargets = new Set<string>();
  if (!parent && prefix) {
    for (const spec of KMARK_PARAM_SPECS) {
      for (const alias of spec.aliases ?? []) {
        if (!alias.startsWith(prefix)) continue;
        aliasTargets.add(resolveKmarkSpec(alias, context.contexts)?.name ?? spec.name);
      }
    }
  }
  const available = KMARK_PARAM_SPECS.filter(spec => (spec.name.startsWith(parent) || spec.aliases?.includes(parent + spec.name))
    && (applicableParam(spec, context.contexts) || (spec.name === "toc" && context.contexts.includes("single") && !context.contexts.includes("inline")))
    && (!context.usedParamNames.has(spec.name) || spec.allowMultiple));
  const items: KmarkCompletionItem[] = [];
  for (const spec of available) {
    if (context.existingGroup && !isKmarkGroup(spec.name)) continue;
    const local = spec.name.startsWith(parent) ? spec.name.slice(parent.length) : spec.name;
    const text = parameterText(spec, language);
    const rank = aliasTargets.has(spec.name) ? 4 : existingAlias ? 0
      : matchRank(prefix, local, spec.name, text.label, text.label.replace(/ /gu, ""), spec.label);
    if (!rank && !context.explicit) continue;
    const section = sectionForSpec(spec, context);
    const priority = scoreParamSpec(spec, section) + rank * 1000;
    const suffix = context.existingValue ? "" : (spec.insertText ?? spec.name + ":").slice(spec.name.length);
    items.push({
      label: local, insertText: local + suffix,
      description: formatDescription(text.description, language === "ja" ? spec.examples : [parameterExample(spec, false).code]),
      detail: text.label + " · " + spec.name,
      kind: "parameter", priority, section, sortText: sortTextForScore(priority, local),
    });
  }
  if (!context.existingValue) {
    const groups = new Map<string, KmarkParamSpec>();
    for (const spec of available) {
      for (let count = (context.group?.split("_").length ?? 0) + 1; count < spec.path.length; count++) {
        const key = spec.path.slice(0, count).join("_");
        if (!groups.has(key)) groups.set(key, spec);
      }
      // Shared fields such as ratio can be the only children of a group.
      for (const alias of spec.aliases ?? []) {
        if (!alias.endsWith("_" + spec.name)) continue;
        const key = alias.slice(0, -spec.name.length - 1);
        if (!key.startsWith(parent) || !isKmarkGroup(key) || groups.has(key)) continue;
        const owner = findKmarkParamSpec(key);
        if (!owner || applicableParam(owner, context.contexts)) groups.set(key, spec);
      }
    }
    for (const [key, spec] of groups) {
      const local = key.slice(parent.length);
      const rank = existingAlias ? 0 : matchRank(prefix, local, key);
      if (!rank && !context.explicit) continue;
      const section = sectionForSpec(spec, context);
      const priority = rank * 1000 + (local.includes("_") ? 20 : 100);
      const label = local + "()";
      items.push({
        label, insertText: context.existingGroup ? local : label,
        cursorOffset: context.existingGroup ? undefined : local.length + 1,
        detail: completionTerms.group[language] + " · " + key,
        description: available.filter(x => x.name.startsWith(key + "_") || x.aliases?.includes(key + "_" + x.name))
          .map(x => parameterText(x, language).label).join(language === "ja" || language === "zh" ? "、" : ", "),
        kind: "group", priority, section, sortText: sortTextForScore(priority, label),
      });
    }
  }
  return items;
}

export function isKmarkFontFamilyParamName(name: string): boolean {
  return findKmarkParamSpec(name)?.control === "font";
}

export function isKmarkPathParamName(name: string): boolean {
  return findKmarkParamSpec(name)?.control === "path";
}

function createValueSuggestions(
  context: KmarkCompletionContext,
  fontFamilies: readonly string[],
  pathCompletions: readonly KmarkPathCompletionEntry[],
  language: HelpLanguage,
): readonly KmarkCompletionItem[] {
  const paramName = context.currentParamName ?? "";
  const spec = resolveKmarkSpec(paramName, context.contexts);

  if (!spec || !applicableParam(spec, context.contexts)) {
    return [];
  }

  if (isKmarkFontFamilyParamName(spec.name)) {
    return createFontFamilyValueSuggestions(context, spec, fontFamilies, language);
  }

  if (isKmarkPathParamName(spec.name)) {
    return createPathValueSuggestions(context, spec, pathCompletions, language);
  }

  const values = valuesForParamSpec(spec, context);
  const text = parameterText(spec, language);
  return rankedValues(values, context)
    .map((value, index) => ({
      label: value,
      insertText: withOptionalTrailingSpace(quoted(value, context), context),
      description: text.description,
      detail: text.label + " · " + spec.name,
      kind: "value",
      section: sectionForSpec(spec, context),
      priority: (spec.priority ?? 0) - index,
      sortText: `${String(index).padStart(3, "0")}-${value}`,
    }));
}

function quoted(value: string, context: KmarkCompletionContext): string {
  return context.quote ? context.quote + value + context.quote : value;
}

function rankedValues(values: readonly string[], context: KmarkCompletionContext) {
  const prefix = (context.currentValuePrefix ?? "").replace(/^["']|["']$/gu, "").toLowerCase();
  const matched = values.map(value => {
    const legacy = value === "horizontal" ? "landscape" : value === "vertical" ? "portrait" : "";
    return { value, rank: matchRank(prefix, value, legacy) };
  });
  const showAll = context.explicit || !matched.some(entry => entry.rank);
  return matched.filter(entry => showAll || entry.rank)
    .sort((a, b) => b.rank - a.rank)
    .map(entry => entry.value);
}

function createPathValueSuggestions(
  context: KmarkCompletionContext,
  spec: KmarkParamSpec,
  pathCompletions: readonly KmarkPathCompletionEntry[],
  language: HelpLanguage,
): readonly KmarkCompletionItem[] {
  const text = parameterText(spec, language);
  return pathCompletions.map((pathCompletion, index) => {
    const path = context.quote && !pathCompletion.relativePath.includes(context.quote)
      ? quoted(pathCompletion.relativePath, context) : pathCompletion.insertText;
    const insertText = pathCompletion.entryKind === "directory"
      ? pathCompletion.insertText
      : withOptionalTrailingSpace(path, context);

    return {
      label: pathCompletion.label,
      insertText,
      description: text.description + "\n" + pathCompletion.relativePath,
      detail: pathCompletion.entryKind === "directory" ? completionTerms.directory[language] : spec.name,
      kind: "path",
      pathEntryKind: pathCompletion.entryKind,
      section: sectionForSpec(spec, context),
      priority: (spec.priority ?? 0) - index,
      sortText: `${String(index).padStart(3, "0")}-${pathCompletion.label}`,
    };
  });
}

function createFontFamilyValueSuggestions(
  context: KmarkCompletionContext,
  spec: KmarkParamSpec,
  fontFamilies: readonly string[],
  language: HelpLanguage,
): readonly KmarkCompletionItem[] {
  const text = parameterText(spec, language);
  return rankedValues(fontFamilies, context)
    .map((fontFamily, index) => {
      const insertText = context.quote && !fontFamily.includes(context.quote)
        ? quoted(fontFamily, context) : quoteKmarkFontFamilyValue(fontFamily);

      return {
        label: fontFamily,
        insertText: withOptionalTrailingSpace(insertText, context),
        description: text.description + "\n" + fontFamily,
        detail: completionTerms.font[language],
        kind: "value",
        section: sectionForSpec(spec, context),
        priority: (spec.priority ?? 0) - index,
        sortText: `${String(index).padStart(3, "0")}-${fontFamily}`,
      };
    });
}

function createSnippetSuggestions(context: KmarkCompletionContext, language: HelpLanguage): readonly KmarkCompletionItem[] {
  const prefix = (context.paramPrefix ?? "").toLocaleLowerCase("en-US");
  if (context.existingGroup || context.existingValue || context.group) return [];
  const items: KmarkCompletionItem[] = [];
  for (const spec of KMARK_SNIPPET_SPECS) {
    const text = snippetText(spec, language);
    if (!matchesSnippetPrefix(spec, prefix) && !matchRank(prefix, text.label)) continue;
    const { contexts, usedParamNames } = context;
    let insertText = spec.insertText.replace("タイトル", completionTerms.title[language]);
    let section: KmarkCompletionSection = "snippet";
    const example = insertText.replace(/\$\{\d+:([^}]*)\}/gu, "$1");
    const keys = parseKmarkParamTokens(example).map(token => token.name);
    if (keys.some(key => usedParamNames.has(key))) continue;
    if (insertText.startsWith("{")) {
      if (contexts.includes("scope")) {
        insertText = insertText.slice(1).trimStart();
      } else if (contexts.includes("single") && !contexts.includes("inline") && usedParamNames.size === 0
        && /^\s*(?:-->)?\s*$/u.test(context.suffixAfterCursor)) {
        // Reuse the existing comment terminator on the new closing line.
        insertText += " -->\n${99}\n<!-- kmark }" + (context.suffixAfterCursor.includes("-->") ? "" : " -->");
      } else continue;
      section = spec.contexts.includes("page") ? "page" : "scope";
    } else if (keys.includes("toc")) {
      if (!contexts.includes("single") || contexts.includes("inline")) continue;
      section = "toc";
    } else if (keys.includes("use")) {
      const [defaultName] = context.definitions ?? [];
      if (defaultName === undefined) continue;
      insertText = insertText.replace("style_name", defaultName);
      section = "style";
    } else {
      const placement: readonly KmarkParamContext[] = ["single", "inline", "definition", "scope", "page"];
      const targets = spec.contexts.filter(x => !placement.includes(x));
      if (targets.length && !targets.some(x => contexts.includes(x)) && !spec.contexts.includes("scope")) continue;
      const params = keys.map(key => resolveKmarkSpec(key, contexts));
      if (params.some(param => !param || !applicableParam(param, contexts))) continue;
      if (params[0]) section = sectionForSpec(params[0], context);
    }
    const priority = spec.priority ?? 0;
    items.push({
      label: spec.label,
      displayLabel: text.label,
      insertText,
      description: formatDescription(text.description, spec.examples),
      detail: completionSections[section][language],
      kind: "snippet",
      priority,
      section,
      snippet: true,
      sortText: sortTextForScore(priority, spec.label),
    });
  }
  return items;
}

function createStyleUseSuggestions(context: KmarkCompletionContext, language: HelpLanguage): readonly KmarkCompletionItem[] {
  return rankedValues(context.definitions ?? [], context)
    .map((name, index) => ({
      label: name,
      insertText: withOptionalTrailingSpace(quoted(name, context), context),
      description: completionTerms.use[language] + " · " + name,
      detail: completionSections.style[language],
      kind: "style",
      section: "style",
      priority: 100 - index,
      sortText: `${String(index).padStart(3, "0")}-${name}`,
    }));
}

function quoteKmarkFontFamilyValue(value: string): string {
  return `"${value.replace(/["\\]/gu, "")}"`;
}

function valuesForParamSpec(spec: KmarkParamSpec, context: KmarkCompletionContext): readonly string[] {
  const values = new Set(spec.type === "ratio" && context.component ? ["1", "2", "3", "80px", "36pt"] : spec.values);
  if (spec.type === "ratio") {
    const amount = /^["']?(\d+(?:\.\d+)?|\.\d+)/u.exec(context.currentValuePrefix ?? "")?.[1];
    if (amount) spec.units.forEach(unit => values.add(amount + unit));
  } else if (spec.type === "boolean") {
    KMARK_BOOLEAN_VALUE_PRESETS.forEach(value => values.add(value));
  } else if (spec.type === "color") {
    KMARK_COLOR_VALUE_PRESETS.forEach(value => values.add(value));
  } else if (spec.name.endsWith("font_size")) {
    kmarkFontSizePresets(spec.name).forEach(value => values.add(value));
  } else if (spec.type === "length") {
    const presets = spec.name === "width" || spec.name === "height"
      ? KMARK_SIZE_VALUE_PRESETS
      : spec.group === "page" ? KMARK_PAGE_LENGTH_VALUE_PRESETS : KMARK_LENGTH_VALUE_PRESETS;
    presets.forEach(value => values.add(value));
  }
  return [...values].filter(value => isValidKmarkValue(spec, value));
}

function matchesSnippetPrefix(
  snippet: { readonly label: string; readonly filterText?: string },
  prefix: string,
): boolean {
  if (prefix.length === 0) {
    return true;
  }

  return snippet.label.toLocaleLowerCase("en-US").includes(prefix)
    || snippet.filterText?.toLocaleLowerCase("en-US").includes(prefix) === true;
}

function scoreParamSpec(spec: KmarkParamSpec, section: KmarkCompletionSection): number {
  const targetBoost = ["model", "video", "mermaid", "table", "heading", "image"].includes(section) ? 200 : 0;
  return targetBoost + (spec.priority ?? 0);
}

function sortTextForScore(score: number, label: string): string {
  const inverseScore = Math.max(0, 99_999 - score);

  return `${String(inverseScore).padStart(5, "0")}-${label}`;
}

function compareCompletionItems(left: KmarkCompletionItem, right: KmarkCompletionItem): number {
  const priorityDelta = (right.priority ?? 0) - (left.priority ?? 0);

  if (priorityDelta !== 0) {
    return priorityDelta;
  }

  return left.label.localeCompare(right.label, "ja-JP");
}

function withOptionalTrailingSpace(value: string, context: KmarkCompletionContext): string {
  return context.component || /^[\s)}(]|^-->/u.test(context.suffixAfterCursor)
    ? value
    : `${value} `;
}

function sectionForSpec(spec: KmarkParamSpec, context: KmarkCompletionContext): KmarkCompletionSection {
  if (spec.name === "ratio" && (context.contexts.includes("table") || context.group === "table")) return "table";
  if (spec.group === "layout") return "scope";
  if (spec.group !== "paragraph") return spec.group;
  if (context.contexts.includes("image")) return "image";
  if (context.contexts.includes("plantuml")) return "plantuml";
  return "general";
}

function formatDescription(description: string, examples: readonly string[] | undefined): string {
  if (examples === undefined || examples.length === 0) {
    return description;
  }

  return `${description}\n\n${examples.join("\n")}`;
}
