// SPDX-License-Identifier: MIT
import type { LanguageRegistration } from "shiki/types";

// Standalone C++ fences use CodeMirror. TextMate parents can only include
// a TextMate scope, so use a small, independent lexer for their C++ regions.
// Julia selects #root_context, while Ruby and reStructuredText use the root.
const rx = String.raw;
export const embeddedCpp: LanguageRegistration = {
  name: "cpp",
  scopeName: "source.cpp",
  patterns: [{ include: "#root_context" }],
  repository: {
    root_context: {
      patterns: [
        { name: "comment.line", match: "//.*$" },
        { name: "comment.block", begin: rx`/\*`, end: rx`\*/` },
        { name: "keyword.control.directive", match: rx`^\s*#\s*[a-zA-Z_]+\b` },
        { name: "string.quoted", begin: rx`(?:u8|[uUL])?R"([^ ()\\\t]{0,16})\(`, end: rx`\)\1"` },
        { name: "string.quoted", begin: rx`(?:u8|[uUL])?(["'])`, end: rx`\1|$`,
          patterns: [{ name: "constant.character.escape", match: rx`\\.` }] },
        { name: "storage.type.primitive", match: rx`\b(?:auto|bool|char(?:8_t|16_t|32_t)?|double|float|int|long|short|signed|unsigned|void|wchar_t)\b` },
        { name: "keyword.control", match: rx`\b(?:alignas|alignof|asm|break|case|catch|class|concept|const(?:eval|expr|init)?|continue|co_await|co_return|co_yield|decltype|default|delete|do|else|enum|explicit|export|extern|false|final|for|friend|if|import|inline|module|mutable|namespace|new|noexcept|nullptr|operator|override|private|protected|public|register|requires|return|sizeof|static|struct|switch|template|this|thread_local|throw|true|try|typedef|typename|union|using|virtual|volatile|while)\b` },
        { name: "constant.numeric", match: rx`\b(?:0[xX][\da-fA-F']+|0[bB][01']+|\d[\d']*(?:\.\d*)?(?:[eE][+-]?\d+)?)[uUlLfF]*\b` },
        { name: "entity.name.function", match: rx`\b[a-zA-Z_]\w*(?=\s*\()` },
        { name: "variable.other", match: rx`\b[a-zA-Z_]\w*\b` },
        { name: "keyword.operator", match: rx`::|->|[=<>*&+!^%/~|?:-]` },
        { name: "punctuation", match: rx`[(){}\[\],;.]` },
      ],
    },
  },
};
