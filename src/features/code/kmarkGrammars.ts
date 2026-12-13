// SPDX-License-Identifier: MIT
// kMark's own lexical rules. These registrations are self-contained:
// no upstream grammar imports, external includes, or runtime downloads.
import type { LanguageRegistration } from "shiki/types";

type Rule = LanguageRegistration["patterns"][number];
const rx = String.raw;
const match = (name: string, pattern: string): Rule => ({ name, match: pattern });
const words = (name: string, list: string): Rule =>
  match(name, "(?i)\\b(?:" + list.trim().split(/\s+/u).join("|") + ")\\b");
const identifier = match("variable.other", rx`[[:alpha:]_]\w*`);
const callable = match("entity.name.function", rx`[[:alpha:]_]\w*(?=\s*\()`);
const punctuation = match("punctuation", rx`[.,:;()\[\]{}]`);
const decimal = match("constant.numeric", rx`(?<!\w)(?:0[xX][\da-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?!\w)`);

const ada: LanguageRegistration = {
  name: "ada", scopeName: "source.ada", repository: {},
  patterns: [
    match("comment.line", "--.*"),
    match("string.quoted.double", '"(?:""|[^"\\n])*(?:"|$)'),
    match("string.quoted.single", "'[^\\n]'"),
    match("entity.name.type", rx`'[[:alpha:]]\w*`),
    match("constant.numeric", rx`\b\d[\d_]*(?:#[\da-fA-F_]+(?:\.[\da-fA-F_]+)?#|\.[\d_]+)?(?:[eE][+-]?[\d_]+)?(?!\w)`),
    {
      match: rx`(?i)\b(procedure|function|entry)\s+([[:alpha:]]\w*(?:\.\w+)*)`,
      captures: { 1: { name: "keyword.declaration" }, 2: { name: "entity.name.function" } },
    },
    {
      match: rx`(?i)\b(type|subtype|package(?:\s+body)?|task|protected)\s+([[:alpha:]]\w*(?:\.\w+)*)`,
      captures: { 1: { name: "keyword.declaration" }, 2: { name: "entity.name.type" } },
    },
    words("keyword.control", `abort abs abstract accept access aliased all and array at begin body case
      constant declare delay delta digits do else elsif end entry exception exit for function generic goto
      if in interface is limited loop mod new not null of or others out overriding package parallel pragma
      private procedure protected raise range record rem renames requeue return reverse select separate some
      subtype synchronized tagged task terminate then type until use when while with xor true false`),
    words("support.type", `Boolean Character Duration Float Integer Long_Float Long_Integer Natural Positive
      Short_Integer String Wide_Character Wide_String Wide_Wide_Character Wide_Wide_String`),
    callable,
    identifier,
    match("keyword.operator", rx`:=|=>|\.\.|\*\*|/=|<=|>=|[+\-*/=<>&|@]`),
    punctuation,
  ],
};

const gnuplot: LanguageRegistration = {
  name: "gnuplot", scopeName: "source.gnuplot", repository: {},
  patterns: [
    match("comment.line", "#.*"),
    match("string.quoted.single", "'(?:''|[^'\\n])*(?:'|$)"),
    match("string.quoted.double", rx`"(?:\\.|[^"\\\n])*(?:"|$)`),
    match("variable.other", rx`\$(?:\d+|[[:alpha:]_]\w*)|@[[:alpha:]_]\w*`),
    decimal,
    words("keyword.control", `plot splot replot fit stats reset set unset show print load save call help
      update pause if else while do for in break continue exit quit clear refresh reread evaluate
      using index every smooth thru axes title notitle with via binary matrix array columnhead
      terminal term output xlabel ylabel zlabel label xrange yrange zrange x2range y2range trange cbrange
      multiplot size origin layout key grid border tics xtics ytics style data function palette pm3d view
      parametric polar samples isosamples contour hidden3d separator datafile timefmt format logscale
      lines points linespoints dots boxes impulses steps vectors image filledcurves errorbars histograms
      lt lc lw pt ps dt linewidth linecolor pointtype pointsize dashtype rgb`),
    words("constant.language", "pi NaN GPVAL_VERSION"),
    callable, identifier,
    match("keyword.operator", rx`\*\*|!=|<=|>=|==|[=!<>+*/%&|?:^~\-]`),
    punctuation,
  ],
};

const org: LanguageRegistration = {
  name: "org", scopeName: "text.org", repository: {},
  patterns: [
    { name: "comment.block", begin: rx`(?i)^\s*#\+begin_comment\b`, end: rx`(?i)^\s*#\+end_comment\b` },
    match("comment.line", rx`^\s*#(?:\s.*|$)`),
    {
      begin: rx`(?i)^\s*(#\+begin_(src|example|export|verse))\b(?:\s+(\S+))?`,
      beginCaptures: { 1: { name: "keyword.control" }, 3: { name: "entity.name.type" } },
      end: rx`(?i)^\s*#\+end_\2\b`, endCaptures: { 0: { name: "keyword.control" } },
      contentName: "markup.inline.raw",
    },
    match("keyword.control", rx`(?i)^\s*#\+[\w-]+:?`),
    {
      match: rx`^(\*+)[ \t]+(?:(TODO|DONE|WAITING|CANCELLED)[ \t]+)?(.+)$`,
      captures: { 1: { name: "markup.heading" }, 2: { name: "keyword.control" }, 3: { name: "markup.heading" } },
    },
    match("keyword.control", rx`\[[ Xx-]\]|\[#[A-Z]\]|\b(?:DEADLINE|SCHEDULED|CLOSED):`),
    match("entity.name.tag", rx`^\s*:[\w-]+:`),
    match("string.other.link", rx`\[\[[^\]\n]+\](?:\[[^\]\n]*\])?\]`),
    match("constant.numeric", rx`[<\[]\d{4}-\d\d-\d\d[^>\]\n]*[>\]]|\[\d+(?:%|/\d+)\]`),
    match("markup.inline.raw", rx`(?<!\w)(?:~[^~\n]+~|=[^=\n]+=)(?!\w)`),
    match("markup.bold", rx`(?<!\w)\*[^*\n]+\*(?!\w)`),
    match("punctuation", rx`^\s*(?:[-+]|\d+[.)])(?=\s)|\|`),
  ],
};

const racket: LanguageRegistration = {
  name: "racket", scopeName: "source.racket",
  repository: {
    nestedComment: {
      name: "comment.block", begin: rx`#\|`, end: rx`\|#`, patterns: [{ include: "#nestedComment" }],
    },
  },
  patterns: [
    { include: "#nestedComment" },
    match("comment.line", ";.*"),
    { match: rx`^(#lang)\s+(\S+)`, captures: { 1: { name: "keyword.control" }, 2: { name: "entity.name.type" } } },
    match("string.quoted", rx`#?(?:[rp]x)?"(?:\\.|[^"\\\n])*(?:"|$)`),
    match("string.other", rx`#\\(?:\w+|.)`),
    match("constant.language", rx`#(?:t(?:rue)?|f(?:alse)?)\b`),
    match("constant.numeric", rx`(?i)(?<![\w-])(?:#[boxd][+-]?[\da-f]+|[+-]?(?:\d+(?:/\d+|\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(?![\w-])`),
    match("keyword.control", rx`(?:#%app|define(?:-syntax(?:-rule)?|-values|-struct)?|λ|lambda|let\*?|letrec|let-values|if|when|unless|begin|cond|case|match|else|and|or|set!|require|provide|module\*?|struct|quote|quasiquote|unquote|parameterize|for(?:/[\w-]+)?)(?=[\s)\]}]|$)`),
    match("keyword.operator", rx`[+\-*/=<>]+(?=\s)|['\x60]|,@?|#;`),
    match("entity.name.function", rx`(?<=[(\[{])[\w!?+*/:<>=.\-]+`),
    match("variable.other", rx`[\w!?+*/:<>=.\-]+`),
    punctuation,
  ],
};

const ahk2: LanguageRegistration = {
  name: "ahk2", scopeName: "source.ahk2", repository: {},
  patterns: [
    { name: "comment.block", begin: rx`^\s*/\*`, end: rx`\*/\s*$` },
    match("comment.line", rx`(?<!\S);.*`),
    {
      match: rx`^\s*(:[^:\s]*:[^:\n]+|[^\s:]+(?:\s+&\s+[^\s:]+)?(?:\s+[uU][pP])?)(::)`,
      captures: { 1: { name: "entity.name.tag" }, 2: { name: "keyword.operator" } },
    },
    match("keyword.control", rx`^\s*#\w+`),
    match("string.quoted.double", rx`"(?:\x60.|[^"\x60\n])*(?:"|$)`),
    match("string.quoted.single", rx`'(?:\x60.|[^'\x60\n])*(?:'|$)`),
    decimal,
    words("keyword.control", `if else loop while for in until break continue switch case default return exit
      global local static class extends this super try catch finally throw as is unset true false and or not`),
    words("support.function", `MsgBox Send SendInput SendText SendEvent Sleep ToolTip TrayTip Run RunWait
      InputBox FileRead FileAppend FileDelete FileExist DirCreate WinActivate WinWait WinExist WinClose
      ControlSend MouseMove Click GetKeyState Hotkey SetTimer ExitApp Reload Format RegExMatch RegExReplace
      StrSplit StrLen InStr SubStr Trim Array Map Object ComObject DllCall`),
    match("variable.language", rx`(?i)\bA_\w+`),
    callable, identifier,
    match("keyword.operator", rx`:=|=>|!=|==|&&|\|\||\?\?|[+\-=<>*/?!&|^.~%]`),
    punctuation,
  ],
};

export const kmarkGrammars: Record<string, LanguageRegistration> = { ada, gnuplot, org, racket, ahk2 };
