import { visibleKmarkBody, type KmarkDirectiveOccurrence } from "../../../domain/kmarkScopeSyntax";
import { isTableDelimiter } from "./kmarkBindings";

export type ScopeDelimiter = {
  readonly from: number;
  readonly opening: boolean;
  readonly depth: number;
  partner?: number;
};

/** Highlighting and diagnostics must agree on which braces share a scope.
 * An inline scope cannot cross a block boundary, paragraph or table cell. */
export function collectKmarkScopeDelimiters(
  markdown: string, occurrences: readonly KmarkDirectiveOccurrence[],
): readonly Readonly<ScopeDelimiter>[] {
  const delimiters: ScopeDelimiter[] = [];
  const blocks: ScopeDelimiter[] = [];
  const inline: ScopeDelimiter[] = [];
  const endsInlineContainer = inlineBoundaryChecker(markdown);
  let previous: KmarkDirectiveOccurrence | undefined;
  for (const occurrence of occurrences) {
    if (!occurrence.executable || !occurrence.closed) continue;
    if (inline.length && previous && (!occurrence.inline || endsInlineContainer(previous, occurrence))) {
      inline.length = 0;
    }
    previous = occurrence;
    const body = visibleKmarkBody(occurrence.directiveText);
    const text = body.trim();
    const opening = text.startsWith("{");
    if (!opening && text !== "}") continue;
    const stack = occurrence.inline ? inline : blocks;
    const from = occurrence.rangeStart + body.indexOf(text[0]);
    const match = opening ? undefined : stack.pop();
    const delimiter: ScopeDelimiter = { from, opening, depth: stack.length };
    if (opening) stack.push(delimiter);
    if (match) {
      match.partner = from;
      delimiter.partner = match.from;
    }
    delimiters.push(delimiter);
  }
  return delimiters;
}

function inlineBoundaryChecker(markdown: string) {
  // A pipe is literal outside tables. Build the sparse row index only when a
  // pair of markers spans a possible cell boundary.
  let tableRows: Set<number> | undefined;
  const hasPipes = markdown.includes("|");
  return (left: KmarkDirectiveOccurrence, right: KmarkDirectiveOccurrence): boolean => {
    const gap = markdown.slice(left.commentEnd, right.commentStart);
    const multiline = left.lineNumber !== right.lineNumber;
    if (multiline) {
      const prefix = markdown.slice(markdown.lastIndexOf("\n", left.commentStart) + 1, left.commentStart);
      if (/^\s*#{1,6}\s/u.test(prefix)
        || /\r?\n[ \t]*(?:\r?\n|#{1,6}\s|[>*+-]\s|\d+[.)]\s|[-=]+[ \t]*\r?\n|`{3,}|~{3,})/u.test(gap)) return true;
    }
    if (!multiline && !/(?:^|[^\\])(?:\\\\)*\|/u.test(gap)) return false;
    if (!hasPipes) return false;
    if (!tableRows) {
      tableRows = new Set();
      const lines = markdown.split(/\r\n?|\n/u);
      for (let i = 1; i < lines.length; i += 1) {
        if (!lines[i].includes("|")) continue;
        // Index by one-based source line, including both header and delimiter.
        if (tableRows.has(i) || (lines[i - 1].includes("|") && isTableDelimiter(lines[i]))) {
          tableRows.add(i);
          tableRows.add(i + 1);
        }
      }
    }
    return tableRows.has(left.lineNumber) || tableRows.has(right.lineNumber);
  };
}
