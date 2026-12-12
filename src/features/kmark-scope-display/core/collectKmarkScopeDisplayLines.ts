import {
  defaultKmarkScopeSyntaxConfig,
  collectKmarkDirectiveOccurrences,
  parseKmarkParamTokens,
  visibleKmarkBody,
  type KmarkScopeSyntaxConfig,
} from "../../../domain/kmarkScopeSyntax";

export type KmarkScopePaletteKey =
  | "tone-0"
  | "tone-1"
  | "tone-2"
  | "tone-3"
  | "tone-4"
  | "tone-5"
  | "tone-6"
  | "tone-7"
  | "tone-8"
  | "tone-9"
  | "tone-10"
  | "tone-11"
  | "tone-12"
  | "tone-13"
  | "tone-14"
  | "tone-15";

export type KmarkScopeRailShape = "start" | "middle" | "end" | "single";

export type KmarkScopeLineRail = {
  readonly id: number;
  readonly displayName: string;
  readonly colorKey: string;
  readonly paletteKey: KmarkScopePaletteKey;
  readonly depthIndex: number;
  readonly shape: KmarkScopeRailShape;
};

export type KmarkScopeLineDisplay = {
  readonly lineNumber: number;
  readonly rails: readonly KmarkScopeLineRail[];
};

export type KmarkScopeDisplayScope = {
  readonly id: number;
  readonly displayName: string;
  readonly colorKey: string;
  readonly paletteKey: KmarkScopePaletteKey;
  readonly depthIndex: number;
  readonly startLineNumber: number;
  readonly endLineNumber: number;
};

export type KmarkScopeDisplayDocument = {
  readonly lines: readonly KmarkScopeLineDisplay[];
  readonly scopes: readonly KmarkScopeDisplayScope[];
};

type ActiveScope = {
  readonly id: number;
  readonly displayName: string;
  readonly colorKey: string;
};

type ScopeLineMarker =
  | {
    readonly kind: "start";
    readonly displayName: string;
    readonly colorKey: string;
  }
  | {
    readonly kind: "end";
  };


const PALETTE_KEYS = [
  "tone-0",
  "tone-1",
  "tone-2",
  "tone-3",
  "tone-4",
  "tone-5",
  "tone-6",
  "tone-7",
  "tone-8",
  "tone-9",
  "tone-10",
  "tone-11",
  "tone-12",
  "tone-13",
  "tone-14",
  "tone-15",
] as const satisfies readonly KmarkScopePaletteKey[];

export function collectKmarkScopeDisplayLines(
  markdown: string,
  syntaxConfig: KmarkScopeSyntaxConfig = defaultKmarkScopeSyntaxConfig,
  unnamedScope = "scope",
): KmarkScopeDisplayDocument {
  const lines = splitMarkdownLines(markdown);
  const displays: KmarkScopeLineDisplay[] = [];
  const markersByLine = new Map<number, ScopeLineMarker[]>();
  for (const occurrence of collectKmarkDirectiveOccurrences(markdown, syntaxConfig)) {
    if (occurrence.inline || !occurrence.closed || !occurrence.executable) continue;
    const marker = parseScopeLineMarker(visibleKmarkBody(occurrence.directiveText).trim(), unnamedScope);
    if (marker === null) continue;
    const lineNumber = marker.kind === "end" ? occurrence.endLineNumber : occurrence.lineNumber;
    const markers = markersByLine.get(lineNumber) ?? [];
    markers.push(marker);
    markersByLine.set(lineNumber, markers);
  }
  let activeScopes: ActiveScope[] = [];
  let nextScopeId = 1;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const lineNumber = lineIndex + 1;
    const markers = markersByLine.get(lineNumber) ?? [];

    if (markers.length === 0 && activeScopes.length === 0) {
      continue;
    }

    let displayScopes = activeScopes;
    const startedScopeIds = new Set<number>();
    const endedScopeIds = new Set<number>();

    for (const marker of markers) {
      if (marker.kind === "start") {
        const scope: ActiveScope = {
          id: nextScopeId,
          displayName: marker.displayName,
          colorKey: marker.colorKey,
        };

        nextScopeId += 1;
        activeScopes = [...activeScopes, scope];
        displayScopes = mergeScopeStacks(displayScopes, activeScopes);
        startedScopeIds.add(scope.id);
        continue;
      }

      const closingScope = activeScopes[activeScopes.length - 1];

      if (closingScope === undefined) {
        continue;
      }

      displayScopes = mergeScopeStacks(displayScopes, activeScopes);
      endedScopeIds.add(closingScope.id);
      activeScopes = activeScopes.slice(0, -1);
    }

    if (displayScopes.length === 0) {
      continue;
    }

    const rails = displayScopes.map((scope, depthIndex): KmarkScopeLineRail => {
      const shape = resolveRailShape(
        startedScopeIds.has(scope.id),
        endedScopeIds.has(scope.id),
      );

      return {
        id: scope.id,
        displayName: scope.displayName,
        colorKey: scope.colorKey,
        paletteKey: resolveDepthPalette(depthIndex),
        depthIndex,
        shape,
      };
    });

    displays.push({
      lineNumber,
      rails,
    });
  }

  return {
    lines: displays,
    scopes: collectScopeDisplayRanges(displays),
  };
}

function splitMarkdownLines(markdown: string): readonly string[] {
  return markdown.split(/\r\n|\n|\r/u);
}

function resolveRailShape(isStart: boolean, isEnd: boolean): KmarkScopeRailShape {
  if (isStart && isEnd) {
    return "single";
  }

  if (isStart) {
    return "start";
  }

  if (isEnd) {
    return "end";
  }

  return "middle";
}

function mergeScopeStacks(left: readonly ActiveScope[], right: readonly ActiveScope[]): ActiveScope[] {
  const scopes = [...left];
  const seenScopeIds = new Set(scopes.map((scope) => scope.id));

  for (const scope of right) {
    if (seenScopeIds.has(scope.id)) {
      continue;
    }

    scopes.push(scope);
    seenScopeIds.add(scope.id);
  }

  return scopes;
}

function collectScopeDisplayRanges(displays: readonly KmarkScopeLineDisplay[]): readonly KmarkScopeDisplayScope[] {
  const rangesByScopeId = new Map<number, KmarkScopeDisplayScope>();

  displays.forEach((display) => {
    display.rails.forEach((rail) => {
      const currentRange = rangesByScopeId.get(rail.id);

      if (currentRange === undefined) {
        rangesByScopeId.set(rail.id, {
          id: rail.id,
          displayName: rail.displayName,
          colorKey: rail.colorKey,
          paletteKey: rail.paletteKey,
          depthIndex: rail.depthIndex,
          startLineNumber: display.lineNumber,
          endLineNumber: display.lineNumber,
        });
        return;
      }

      rangesByScopeId.set(rail.id, {
        ...currentRange,
        endLineNumber: display.lineNumber,
      });
    });
  });

  return [...rangesByScopeId.values()].sort((left, right) => left.id - right.id);
}

function parseScopeLineMarker(directiveText: string, unnamedScope: string): ScopeLineMarker | null {
  if (directiveText === "}") {
    return { kind: "end" };
  }

  if (!directiveText.startsWith("{")) {
    return null;
  }

  const metadata = parseScopeMetadata(directiveText, unnamedScope);

  return {
    kind: "start",
    displayName: metadata.displayName,
    colorKey: metadata.colorKey,
  };
}

function parseScopeMetadata(directiveText: string, unnamedScope: string): {
  readonly displayName: string;
  readonly colorKey: string;
} {
  const content = normalizeScopeOpenContent(directiveText);
  const bareToken = content.match(/^\s*([A-Za-z][A-Za-z0-9_-]*)(?=\s|$)/u)?.[1] ?? null;
  const defineValue = parseDefineValue(content);
  const displayName = defineValue ?? bareToken ?? unnamedScope;
  const colorKey = bareToken ?? defineValue ?? "scope";

  return {
    displayName,
    colorKey,
  };
}

function normalizeScopeOpenContent(directiveText: string): string {
  const content = directiveText.slice(1).trim();

  return content.endsWith("}")
    ? content.slice(0, -1).trim()
    : content;
}

function parseDefineValue(content: string): string | null {
  const value = parseKmarkParamTokens(content).find(token => token.name === "define")?.value;
  return value?.replace(/^["']|["']$/gu, "").trim() || null;
}

function resolveDepthPalette(depthIndex: number): KmarkScopePaletteKey {
  return PALETTE_KEYS[depthIndex % PALETTE_KEYS.length] ?? "tone-0";
}
