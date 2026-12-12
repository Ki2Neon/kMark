import { collectKmarkDirectiveOccurrences, parseKmarkParamTokens, visibleKmarkBody, type KmarkDirectiveOccurrence, type KmarkParamToken } from "../../../domain/kmarkScopeSyntax";

export function collectKmarkDefinitions(markdown: string): readonly string[] {
  return collectKmarkDefinitionsFromOccurrences(collectKmarkDirectiveOccurrences(markdown));
}

export function collectKmarkDefinitionsFromOccurrences(
  occurrences: readonly KmarkDirectiveOccurrence[],
): readonly string[] {
  const definitions = new Set<string>();
  for (const occurrence of occurrences) {
    const name = kmarkDefinitionName(occurrence);
    if (name !== null) definitions.add(name);
  }
  return [...definitions].sort((left, right) => left.localeCompare(right, "ja-JP"));
}

export function kmarkDefinitionName(
  occurrence: KmarkDirectiveOccurrence,
  tokens?: readonly KmarkParamToken[],
): string | null {
  if (!occurrence.executable || !occurrence.closed || occurrence.inline || visibleKmarkBody(occurrence.directiveText).trimStart().startsWith("{")) {
    return null;
  }
  let defined: string | null = null;
  for (const token of tokens ?? parseKmarkParamTokens(occurrence.directiveText)) {
    if (token.name === "define") defined = normalizeKmarkDefinitionName(token.value) ?? defined;
  }
  return defined;
}

export function normalizeKmarkDefinitionName(value: string): string | null {
  const match = /^(?:"([\w-]+)"|'([\w-]+)'|([\w-]+))$/u.exec(value.trim());
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}
