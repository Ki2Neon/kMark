import { parseKmarkBody, parseKmarkParamTokens, visibleKmarkBody, type KmarkParamToken } from "../../../domain/kmarkScopeSyntax";
import { findKmarkParamSpec } from "../schema/kmarkParamSpecs";

export type ParsedKmarkToken = KmarkParamToken;

export function splitKmarkDirectiveTokens(directiveText: string): readonly string[] {
  return parseKmarkBody(directiveText).nodes
    .filter(node => node.parent === undefined)
    .map(node => directiveText.slice(node.nameStart, node.end));
}

export function parseKmarkDirectiveFragment(directiveText: string, rangeStart = 0) {
  const tokens = parseKmarkParamTokens(directiveText, rangeStart);
  const usedParamNames = new Set<string>();
  let hasPageParam = false;
  let hasTocParam = false;
  for (const token of tokens) {
    const spec = findKmarkParamSpec(token.name);
    usedParamNames.add(spec?.name ?? token.name);
    hasPageParam ||= spec?.group === "page";
    hasTocParam ||= spec?.group === "toc";
  }
  return {
    tokens, usedParamNames, hasPageParam, hasTocParam,
    hasScopeOpen: visibleKmarkBody(directiveText).trimStart().startsWith("{"),
  };
}

export type ParsedKmarkDirectiveFragment = ReturnType<typeof parseKmarkDirectiveFragment>;
