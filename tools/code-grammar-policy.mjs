// Shiki is a build input. Only reviewed grammar data crosses the distribution boundary.
// This policy covers language labels and dependencies of other languages.
export const replacements = new Map([
  ["ada", "builtin"], ["ahk2", "builtin"], ["dax", "builtin"], ["glsl", "builtin"],
  ["gnuplot", "builtin"], ["org", "builtin"], ["racket", "builtin"],
  ["cpp", "codemirror"], ["nginx", "codemirror"], ["tcl", "codemirror"],
]);

// Only the old cpp grammar used this helper. The replacement implements
// its own preprocessing rules, so no parent may depend directly on it.
export const removedHelpers = new Set(["cpp-macro"]);
