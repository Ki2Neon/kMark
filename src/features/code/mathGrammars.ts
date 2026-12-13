import type { LanguageRegistration } from "shiki/types";

// Original rules for the kMark theme. They are self-contained so GLSL can
// also be registered for embedded shader source in other languages.
const re = String.raw;

const comments = () => [
  { name: "comment.line.double-slash", match: "//.*$" },
  { name: "comment.block", begin: re`/\*`, end: re`\*/` },
];

// https://learn.microsoft.com/en-us/dax/dax-syntax-reference
// https://learn.microsoft.com/en-us/dax/dax-queries
const dax: LanguageRegistration = {
  name: "dax",
  scopeName: "source.dax",
  repository: {},
  patterns: [
    ...comments(),
    { name: "comment.line.dax", match: "--.*$" },
    // Doubled delimiters in the middle of a name or string are literal.
    { name: "string.quoted.double.dax", match: re`(?i:dt)?"(?:""|[^"])*(?:"|$)` },
    { name: "entity.name.type.table.dax", match: re`'(?:''|[^'])*(?:'|$)` },
    { name: "variable.other.column.dax", match: re`\[(?:\]\]|[^\]])*(?:\]|$)` },
    { name: "keyword.control.dax", match: re`(?i:\b(?:DEFINE|MEASURE|TABLE|COLUMN|FUNCTION|VAR|RETURN|EVALUATE|ORDER|BY|ASC|DESC|START|AT|IN|NOT)\b)` },
    { name: "support.function.dax", match: re`\b[[:alpha:]_]\w*(?:\.[[:alpha:]_]\w*)*(?=\s*\()` },
    { name: "constant.language.dax", match: re`(?i:\b(?:TRUE|FALSE|BLANK)\b)` },
    { name: "constant.numeric.dax", match: re`(?:\b\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?` },
    { name: "entity.name.type.table.dax", match: re`\b[[:alpha:]_]\w*(?=\s*\[)` },
    { name: "variable.other.dax", match: re`\b[[:alpha:]_]\w*` },
    { name: "keyword.operator.dax", match: re`&&|\|\||<>|[<>=:]=|[-+*/^&=<>]` },
    { name: "punctuation.dax", match: re`[(){},;]` },
  ],
};

// https://docs.vulkan.org/glsl/latest/chapters/basics.html
// https://docs.vulkan.org/glsl/latest/chapters/variables.html
const glsl: LanguageRegistration = {
  name: "glsl",
  scopeName: "source.glsl",
  repository: {},
  patterns: [
    ...comments(),
    { name: "keyword.control.directive.glsl", match: re`#\s*[a-zA-Z_]\w*` },
    { name: "string.quoted.double.glsl", match: re`"(?:\\.|[^"\\])*(?:"|$)` },
    { name: "keyword.control.glsl", match: re`\b(?:if|else|switch|case|default|for|do|while|break|continue|return|discard|struct|precision|layout)\b` },
    { name: "storage.modifier.glsl", match: re`\b(?:in|out|inout|const|uniform|shared|buffer|coherent|volatile|restrict|readonly|writeonly|invariant|precise|highp|mediump|lowp|smooth|flat|noperspective|centroid|sample|patch|subroutine|attribute|varying)\b` },
    { name: "support.type.glsl", match: re`\b(?:void|bool|int|uint|float|double|atomic_uint|[ibud]?vec[234]|d?mat[234](?:x[234])?)\b` },
    { name: "support.type.opaque.glsl", match: re`\b(?:sampler(?:Shadow)?|[iu]?subpassInput(?:MS)?|[iu]?(?:image|sampler|texture)(?:[123]D|Cube|2DRect|Buffer|2DMS)(?:Array)?(?:Shadow)?)\b` },
    { name: "constant.language.glsl", match: re`\b(?:true|false|__VERSION__|__LINE__|__FILE__)\b` },
    { name: "constant.numeric.glsl", match: re`\b(?:0[xX][0-9a-fA-F]+[uU]?|\d+[uU])\b` },
    { name: "constant.numeric.glsl", match: re`(?:\b\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?(?:[fF]|lf|LF)?` },
    { name: "support.function.glsl", match: re`\b[a-zA-Z_]\w*(?=\s*\()` },
    { name: "variable.language.glsl", match: re`\bgl_\w+` },
    { name: "variable.other.glsl", match: re`\b[a-zA-Z_]\w*` },
    { name: "keyword.operator.glsl", match: re`<<=?|>>=?|\+\+|--|&&|\|\||\^\^|[-+*/%^&|!=<>]=?|[~?:.]` },
    { name: "punctuation.glsl", match: re`[(){}\[\],;]` },
  ],
};

export const mathGrammars: Record<string, LanguageRegistration> = { dax, glsl };
