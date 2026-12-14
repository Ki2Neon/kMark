export type KmarkParamType =
  | "enum"
  | "number"
  | "length"
  | "color"
  | "boolean"
  | "vector3"
  | "ratio"
  | "string"
  | "identifier";

export type KmarkParamContext =
  | "single"
  | "inline"
  | "definition"
  | "scope"
  | "page"
  | "image"
  | "video"
  | "model"
  | "text"
  | "heading"
  | "mermaid"
  | "plantuml"
  | "table"
  | "toc";

export type KmarkParamGroup =
  | "dummy"
  | "text" | "paragraph" | "layout" | "table" | "image" | "video" | "model"
  | "mermaid" | "toc" | "heading" | "page" | "style";

export type KmarkParamControl =
  | "select" | "toggle" | "number" | "length" | "color" | "text" | "font" | "path" | "style";

export type KmarkParamSpec = {
  readonly name: string;
  readonly path: readonly string[];
  readonly group: KmarkParamGroup;
  readonly label: string;
  readonly control: KmarkParamControl;
  readonly rule: string;
  readonly constraints: string;
  readonly effects: readonly string[];
  readonly units: readonly string[];
  readonly min?: number;
  readonly max?: number;
  readonly minExclusive?: boolean;
  readonly aliases?: readonly string[];
  readonly type: KmarkParamType;
  readonly contexts: readonly KmarkParamContext[];
  /** Only finite enumerations restrict input to these values. Other controls use them as suggestions. */
  readonly values?: readonly string[];
  readonly defaultValue?: string;
  readonly insertText?: string;
  readonly description: string;
  readonly examples?: readonly string[];
  readonly allowMultiple?: boolean;
  readonly deprecated?: boolean;
  readonly priority?: number;
};

export type KmarkSnippetSpec = {
  readonly label: string;
  readonly description: string;
  readonly contexts: readonly KmarkParamContext[];
  readonly insertText: string;
  readonly filterText?: string;
  readonly priority?: number;
  readonly examples?: readonly string[];
};

export type KmarkCompletionMode =
  | "directive-start"
  | "parameter-name"
  | "parameter-value"
  | "snippet"
  | "scope-open"
  | "scope-close"
  | "page-preset"
  | "style-define"
  | "style-use"
  | "unknown";

export type KmarkReplaceRange = {
  readonly start: number;
  readonly end: number;
};

export type KmarkCompletionContext = {
  readonly active: boolean;
  readonly mode: KmarkCompletionMode;
  readonly lineText: string;
  readonly cursorInLine: number;
  readonly directiveText: string;
  readonly currentParamName?: string;
  readonly currentValuePrefix?: string;
  readonly paramPrefix?: string;
  readonly group?: string;
  readonly explicit?: boolean;
  readonly existingValue?: boolean;
  readonly existingGroup?: boolean;
  readonly quote?: string;
  readonly component?: boolean;
  readonly definitions?: readonly string[];
  readonly contexts: readonly KmarkParamContext[];
  readonly replaceRange: KmarkReplaceRange;
  readonly usedParamNames: ReadonlySet<string>;
  readonly suffixAfterCursor: string;
};

export type KmarkCompletionItemKind = "parameter" | "group" | "value" | "snippet" | "style" | "path";
export type KmarkPathCompletionEntryKind = "directory" | "file";

export type KmarkPathCompletionEntry = {
  readonly label: string;
  readonly insertText: string;
  readonly relativePath: string;
  readonly entryKind: KmarkPathCompletionEntryKind;
};

export type KmarkCompletionSection =
  | "dummy"
  | "mermaid"
  | "heading"
  | "plantuml"
  | "image"
  | "video"
  | "model"
  | "page"
  | "scope"
  | "table"
  | "text"
  | "style"
  | "toc"
  | "snippet"
  | "general";

export type KmarkCompletionItem = {
  readonly label: string;
  /** Human-readable snippet name. Canonical lookup and insertion remain stable. */
  readonly displayLabel?: string;
  readonly insertText: string;
  readonly cursorOffset?: number;
  readonly description: string;
  readonly detail?: string;
  readonly kind: KmarkCompletionItemKind;
  readonly pathEntryKind?: KmarkPathCompletionEntryKind;
  readonly section?: KmarkCompletionSection;
  readonly snippet?: boolean;
  readonly priority?: number;
  readonly sortText?: string;
};

export type KmarkCompletionResult = {
  readonly context: KmarkCompletionContext;
  readonly items: readonly KmarkCompletionItem[];
};

export type KmarkValidationWarning = {
  readonly message: string;
  readonly range: KmarkReplaceRange;
};
