import { visibleKmarkBody, type KmarkDirectiveOccurrence, type KmarkParamToken } from "../../../domain/kmarkScopeSyntax";
import { findKmarkParamSpec } from "../schema/kmarkParamSpecs";
import { kmarkDefinitionName, normalizeKmarkDefinitionName } from "./collectKmarkDefinitions";
import { parseKmarkDirectiveFragment } from "./parseKmarkDirectiveFragment";
import { type KmarkParamContext, type KmarkParamSpec } from "./types";

type KmarkBinding = {
  readonly occurrence: KmarkDirectiveOccurrence;
  readonly layoutOpening: boolean;
  readonly tokens: readonly KmarkParamToken[];
  /** Shared by the individual comments in a consecutive directive. */
  readonly contexts: readonly KmarkParamContext[];
};

const MEDIA = /^!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))/u;
const TARGETS: readonly KmarkParamContext[] = [
  "video", "model", "image", "mermaid", "plantuml", "heading", "table", "toc", "text",
];
const sampleTargets = new Map<string, KmarkParamContext>([
  ["dummy_text", "text"], ["dummy_image", "image"], ["dummy_movie", "video"], ["dummy_3d", "model"],
]);

export function isTableDelimiter(line: string): boolean {
  return line.includes("|")
    && line.trim().replace(/^\||\|$/gu, "").split("|").every(cell => /^:?-+:?$/u.test(cell.trim()));
}

function nextBlock(markdown: string, after: number): KmarkParamContext | null {
  const lineEnd = markdown.indexOf("\n", after);
  if (lineEnd < 0) return null;
  const nextEnd = markdown.indexOf("\n", lineEnd + 1);
  const line = markdown.slice(lineEnd + 1, nextEnd < 0 ? undefined : nextEnd).trim();
  if (line === "" || line.startsWith("<!--")) return null;
  const media = MEDIA.exec(line);
  if (media !== null) {
    const path = (media[1] ?? media[2]).split(/[?#]/u, 1)[0];
    if (/\.(?:mp4|webm|ogg|mov|m4v)$/iu.test(path)) return "video";
    if (/\.(?:glb|gltf|obj|stl|fbx)$/iu.test(path)) return "model";
    return "image";
  }

  const language = /^(?:~{3,}|`{3,})\s*(\w+)/u.exec(line)?.[1]?.toLowerCase();
  if (language === "mermaid") return "mermaid";
  if (language === "plantuml" || language === "puml") return "plantuml";
  if (/^#{1,6}(?:\s|$)/u.test(line)) return "heading";
  if (nextEnd >= 0) {
    const delimiterEnd = markdown.indexOf("\n", nextEnd + 1);
    const delimiter = markdown.slice(nextEnd + 1, delimiterEnd < 0 ? undefined : delimiterEnd).trim();
    if (/^(?:=+|-+)$/u.test(delimiter)) return "heading";
    if (line.includes("|") && isTableDelimiter(delimiter)) return "table";
  }
  return "text";
}

/**
 * Placement and Markdown target are independent constraints. Consecutive comments
 * can be the prelude of a scope, a definition or a table of contents.
 */
export function bindKmarkDirectives(
  markdown: string,
  occurrences: readonly KmarkDirectiveOccurrence[],
): readonly KmarkBinding[] {
  const bindings: KmarkBinding[] = [];
  let contexts: KmarkParamContext[] = [];
  let previous: KmarkDirectiveOccurrence | undefined;
  let hasToc = false;
  let hasLayout = false;
  const layoutPresets = new Set<string>();
  for (const occurrence of occurrences) {
    if (!occurrence.executable) continue;
    const text = visibleKmarkBody(occurrence.directiveText).trim();
    const { tokens, usedParamNames, hasScopeOpen, hasTocParam } =
      parseKmarkDirectiveFragment(occurrence.directiveText, occurrence.rangeStart);
    if (previous === undefined || occurrence.inline || text === "}"
      || !/^[ \t]*(?:\r?\n[ \t]*)?$/u.test(markdown.slice(previous.commentEnd, occurrence.commentStart))) {
      contexts = [];
      hasToc = false;
      hasLayout = false;
    }
    // Before a colon is typed, the parser still includes the next key in
    // "use:grid pad". Preset names cannot contain whitespace.
    hasLayout ||= tokens.some(token => token.name === "use"
      ? layoutPresets.has(normalizeKmarkDefinitionName(token.value.trim().split(/\s+/u, 1)[0]) ?? "")
      : findKmarkParamSpec(token.name)?.group === "layout");
    bindings.push({ occurrence, tokens, contexts, layoutOpening: !occurrence.inline && hasScopeOpen && hasLayout });
    contexts.length = 0;
    previous = undefined;
    if (text === "}") continue;
    let sample: KmarkParamContext | undefined;
    for (const token of tokens) {
      if (token.value !== "false") sample = sampleTargets.get(token.name) ?? sample;
    }
    if (occurrence.inline) {
      if (hasScopeOpen) {
        contexts.push("inline", "text");
      } else {
        // A sample is a single object, never a property of a text scope.
        // Its fields are independent of the surrounding sentence or cell.
        contexts.push("inline", "single");
        if (sample) contexts.push(sample);
      }
    } else if (hasScopeOpen) {
      contexts.push("scope", "page");
    } else if (usedParamNames.has("define")) {
      const name = kmarkDefinitionName(occurrence, tokens);
      if (name !== null) {
        if (hasLayout) layoutPresets.add(name);
        else layoutPresets.delete(name);
      }
      contexts.push("definition");
    } else {
      previous = occurrence;
      hasToc ||= hasTocParam;
      const target = sample ?? (hasToc ? "toc" : nextBlock(markdown, occurrence.commentEnd));
      contexts.push("single", "page");
      if (target !== null) contexts.push(target);
      if (sample) previous = undefined;
    }
  }
  return bindings;
}

export function applicableParam(
  spec: KmarkParamSpec,
  active: readonly KmarkParamContext[],
): boolean {
  const allowed = spec.contexts;
  if (active.includes("inline")) {
    if (!active.includes("single")) return spec.group !== "dummy" && allowed.includes("inline");
    const target = active.find(context => TARGETS.includes(context));
    return target === undefined ? allowed.includes("inline") : spec.name === "use" || allowed.includes(target);
  }
  if (active.includes("definition")) return allowed.includes("definition") || spec.name === "define";
  if (active.includes("scope")) return allowed.includes("scope");
  if (allowed.includes("page")) return active.includes("page");
  if (!active.includes("single") || !allowed.includes("single")) return false;
  if (spec.name === "define" || spec.name === "use" || spec.group === "dummy") return true;
  const target = active.find(context => TARGETS.includes(context));
  return target === undefined || allowed.includes(target);
}

export function resolveKmarkSpec(name: string, contexts: readonly KmarkParamContext[]) {
  if (contexts.includes("inline") && !contexts.some(c => c === "image" || c === "video" || c === "model")
    && (name === "bg" || name === "background")) {
    return findKmarkParamSpec("text_background");
  }
  return findKmarkParamSpec(name);
}
