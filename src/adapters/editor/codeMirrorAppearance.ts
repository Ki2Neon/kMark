import { defaultHighlightStyle, HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

type CodeMirrorThemeMode = "dark" | "light";

const ONE_DARK_EDITOR_COLORS = {
  chalky: "#e5c07b",
  coral: "#e06c75",
  cyan: "#56b6c2",
  invalid: "#ffffff",
  ivory: "#abb2bf",
  malibu: "#61afef",
  sage: "#98c379",
  stone: "#7d8799",
  violet: "#c678dd",
  whiskey: "#d19a66",
} as const;

const oneDarkEditorSyntaxHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: ONE_DARK_EDITOR_COLORS.violet },
  {
    tag: [tags.name, tags.deleted, tags.character, tags.propertyName, tags.macroName],
    color: ONE_DARK_EDITOR_COLORS.coral,
  },
  {
    tag: [tags.function(tags.variableName), tags.labelName],
    color: ONE_DARK_EDITOR_COLORS.malibu,
  },
  {
    tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)],
    color: ONE_DARK_EDITOR_COLORS.whiskey,
  },
  {
    tag: [tags.definition(tags.name), tags.separator],
    color: ONE_DARK_EDITOR_COLORS.ivory,
  },
  {
    tag: [
      tags.typeName,
      tags.className,
      tags.number,
      tags.changed,
      tags.annotation,
      tags.modifier,
      tags.self,
      tags.namespace,
    ],
    color: ONE_DARK_EDITOR_COLORS.chalky,
  },
  {
    tag: [
      tags.operator,
      tags.operatorKeyword,
      tags.url,
      tags.escape,
      tags.regexp,
      tags.link,
      tags.special(tags.string),
    ],
    color: ONE_DARK_EDITOR_COLORS.cyan,
  },
  { tag: [tags.meta, tags.comment], color: ONE_DARK_EDITOR_COLORS.stone },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  {
    tag: tags.link,
    color: ONE_DARK_EDITOR_COLORS.stone,
    textDecoration: "underline",
  },
  {
    tag: tags.heading,
    fontWeight: "bold",
    color: ONE_DARK_EDITOR_COLORS.coral,
  },
  {
    tag: [tags.atom, tags.bool, tags.special(tags.variableName)],
    color: ONE_DARK_EDITOR_COLORS.whiskey,
  },
  {
    tag: [tags.processingInstruction, tags.string, tags.inserted],
    color: ONE_DARK_EDITOR_COLORS.sage,
  },
  { tag: tags.invalid, color: ONE_DARK_EDITOR_COLORS.invalid },
]);

const DARK_SYNTAX_HIGHLIGHTING = syntaxHighlighting(oneDarkEditorSyntaxHighlightStyle);
// The Rust Markdown index resolves both spellings of emphasis, including the
// user's underscore settings. Leave the other CodeMirror tokens unchanged.
const LIGHT_SYNTAX_HIGHLIGHTING = syntaxHighlighting(HighlightStyle.define(
  defaultHighlightStyle.specs.filter(spec => spec.tag !== tags.emphasis && spec.tag !== tags.strong),
), { fallback: true });

export type CodeMirrorEditorThemeOptions = {
  readonly mode: CodeMirrorThemeMode;
  readonly fontFamily: string;
  readonly lineWrappingEnabled: boolean;
  readonly tableLineWrappingEnabled?: boolean;
  readonly showMobileInputHelperBar: boolean;
};

export function resolveCodeMirrorSyntaxHighlighting(mode: CodeMirrorThemeMode): Extension {
  return mode === "dark" ? DARK_SYNTAX_HIGHLIGHTING : LIGHT_SYNTAX_HIGHLIGHTING;
}

export function createCodeMirrorEditorTheme({
  mode,
  fontFamily,
  lineWrappingEnabled,
  tableLineWrappingEnabled = false,
  showMobileInputHelperBar,
}: CodeMirrorEditorThemeOptions): Extension {
  const isDarkTheme = mode === "dark";

  return EditorView.theme({
    "&": {
      backgroundColor: "transparent",
      color: isDarkTheme ? ONE_DARK_EDITOR_COLORS.ivory : "var(--text)",
      fontFamily,
      fontSize: "var(--edit-font-size)",
      height: "100%",
    },
    ".cm-content": {
      caretColor: "var(--text)",
      fontKerning: "none",
      fontVariantLigatures: "none",
      minWidth: "0",
      padding: "0 16px",
    },
    ".cm-kmark-underline": { textDecorationLine: "underline" },
    ".cm-kmark-italic": { fontStyle: "italic" },
    ".cm-kmark-bold": { fontWeight: "bold" },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--text)",
    },
    ".cm-editor": {
      height: "100%",
    },
    ".cm-focused": {
      outline: "none",
    },
    "&.cm-editor .cm-gutters": {
      backgroundColor: "var(--surface)",
    },
    ".cm-gutters": {
      border: "none",
      color: isDarkTheme ? ONE_DARK_EDITOR_COLORS.stone : "var(--text-soft)",
      userSelect: "none",
    },
    ".cm-gutter, .cm-lineNumbers, .cm-lineNumbers .cm-gutterElement": {
      userSelect: "none",
    },
    ".cm-line": {
      padding: "0",
    },
    ".cm-content > .cm-line:not(.cm-edit-table)": lineWrappingEnabled ? {} : {
      whiteSpace: "pre", overflowWrap: "normal", wordBreak: "normal",
    },
    ".cm-content > .cm-edit-table": tableLineWrappingEnabled ? {} : {
      whiteSpace: "pre", overflowWrap: "normal", wordBreak: "normal",
    },
    ".cm-previewRequestedLine": {
      backgroundColor: "color-mix(in srgb, var(--focus) 15%, transparent)",
    },
    ".cm-assetDropLine": {
      backgroundColor: "color-mix(in srgb, var(--focus) 24%, transparent)",
      boxShadow: "inset 3px 0 0 var(--focus)",
    },
    ".cm-panels": {
      backgroundColor: "var(--surface-muted)",
      borderBottom: "1px solid var(--border)",
      color: "var(--text)",
    },
    ".cm-panel.cm-search": {
      borderBottom: "1px solid var(--border)",
      fontFamily: "var(--app-font-family)",
      fontSize: "var(--app-font-size)",
      padding: "8px 32px 8px 12px",
    },
    ".cm-panel.cm-search input.cm-textfield": {
      backgroundColor: "var(--surface)",
      border: "1px solid var(--border-strong)",
      color: "var(--text)",
      maxWidth: "min(100%, 18rem)",
      padding: "4px 6px",
    },
    ".cm-panel.cm-search button.cm-button": {
      backgroundColor: "var(--surface)",
      border: "1px solid var(--border-strong)",
      color: "var(--text)",
      padding: "4px 8px",
    },
    ".cm-panel.cm-search button.cm-button:hover": {
      backgroundColor: "var(--surface-muted)",
    },
    ".cm-panel.cm-search [name=close]": {
      color: "var(--text)",
      fontSize: "1.25em",
      lineHeight: "1",
      padding: "2px 5px",
    },
    ".cm-searchMatch": {
      backgroundColor: "color-mix(in srgb, var(--focus) 25%, transparent)",
    },
    ".cm-searchMatch-selected": {
      backgroundColor: "color-mix(in srgb, var(--focus) 50%, transparent)",
    },
    ".cm-scroller": {
      fontFamily: "inherit",
      lineHeight: "1.7",
      overflowX: lineWrappingEnabled || tableLineWrappingEnabled ? "auto" : "scroll",
      overflowY: "auto",
      padding: showMobileInputHelperBar
        ? "16px 0 calc(16px + var(--mobile-input-helper-height) + env(safe-area-inset-bottom))"
        : "16px 0",
    },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "color-mix(in srgb, var(--focus) 35%, transparent)",
    },
    ".cm-tooltip": {
      backgroundColor: "var(--surface-muted)",
      border: "1px solid var(--border)",
      color: "var(--text)",
    },
    ".cm-tooltip-autocomplete": {
      fontFamily: "inherit",
    },
    ".cm-tooltip-autocomplete ul li[aria-selected]": {
      backgroundColor: "color-mix(in srgb, var(--focus) 18%, var(--surface-muted))",
      color: "var(--text)",
    },
  }, {
    dark: isDarkTheme,
  });
}
