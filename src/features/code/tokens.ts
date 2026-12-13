/** Worker data only. Offsets are UTF-16 and always refer to the unmodified
 * block text. Never return generated HTML, styles or grammar scope names. */
export const tokenKinds = [
  "keyword", "type", "function", "string", "comment", "number", "variable", "operator", "tag", "punctuation",
] as const;
export type TokenKind = typeof tokenKinds[number];
export type CodeToken = readonly [from: number, to: number, kind: TokenKind];
export type TokenRequest = {
  readonly source: string;
  readonly language: string;
  readonly cmName?: string;
  readonly grammar?: Record<string, unknown>;
};
export type TokenResponse = { tokens: CodeToken[]; failed?: boolean };
export const MAX_CODE_CHARS = 512 * 1024;
export const MAX_TOKENS = 50000;
