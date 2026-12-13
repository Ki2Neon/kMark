/** Local additions to language-provided completions. Each tab in a template
 * expands to the current block's configured indentation unit. */
type Vocabulary = {
  readonly words: string;
  readonly templates: Readonly<Record<string, string>>;
};

const selection = {
  if: "if (#{1:condition}) {\n\t#{2}\n}",
  for: "for (#{1:int i = 0}; #{2:i < n}; #{3:i++}) {\n\t#{4}\n}",
};
const c = {
  words: "auto break case char const continue default do double else enum extern float goto inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while printf fprintf sprintf snprintf scanf puts malloc calloc free NULL",
  templates: {
    ...selection,
    include: "#include <#{1:stdio.h}>",
    main: "int main(void) {\n\t#{1}\n\treturn 0;\n}",
    printf: 'printf("#{1}%s\\n", #{2:value});',
  },
};
const js = {
  words: "async await break case catch class const constructor continue default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while yield Array Boolean Date Error JSON Math Number Object Promise RegExp Set String console document fetch window",
  templates: {
    if: selection.if,
    function: "function #{1:name}(#{2}) {\n\t#{3}\n}",
    for: "for (const #{1:item} of #{2:items}) {\n\t#{3}\n}",
    import: 'import { #{1:name} } from "#{2:module}";',
    "console.log": "console.log(#{1});",
  },
};
const ts = {
  words: js.words + " abstract any as bigint boolean declare enum implements infer keyof never number private protected public readonly satisfies string symbol type unknown",
  templates: { ...js.templates, interface: "interface #{1:Name} {\n\t#{2:key}: #{3:string};\n}" },
};
const html = {
  words: "article aside body br button div footer form h1 h2 head header html img input label li link main nav ol option p script section select span style table tbody td text textarea th thead title tr ul class href id name src type",
  templates: {
    html: '<!doctype html>\n<html lang="#{1:en}">\n\t<head><title>#{2}</title></head>\n\t<body>#{3}</body>\n</html>',
    div: "<div>#{1}</div>",
    a: '<a href="#{1}">#{2}</a>',
  },
};
const css = {
  words: "align-items background background-color border border-radius box-shadow box-sizing color display flex flex-direction font-family font-size font-weight gap grid grid-template-columns height justify-content line-height margin max-width min-height opacity overflow padding position text-align transform transition visibility width",
  templates: { rule: "#{1:.class} {\n\t#{2:color}: #{3:blue};\n}", media: "@media (#{1:min-width}: #{2:768px}) {\n\t#{3}\n}" },
};
const json = {
  words: "true false null",
  templates: { object: '{\n\t"#{1:key}": #{2:null}\n}', array: "[#{1}]", property: '"#{1:key}": #{2:null}' },
};
const sql = {
  words: "ALTER AND AS ASC AVG BETWEEN BY CASE COUNT CREATE DELETE DESC DISTINCT DROP ELSE END EXISTS FALSE FROM FULL GROUP HAVING IN INDEX INNER INTO IS JOIN LEFT LIKE LIMIT MAX MIN NOT NULL OFFSET ON OR ORDER OUTER PRIMARY RIGHT SET SUM TABLE THEN TRUE UNION UPDATE VALUES WHEN WHERE WITH",
  templates: { SELECT: "SELECT #{1:*}\nFROM #{2:table_name}\nWHERE #{3:condition};", INSERT: "INSERT INTO #{1:table_name} (#{2:column}) VALUES (#{3:value});" },
};
const vocabulary: Readonly<Record<string, Vocabulary>> = {
  javascript: js, jsx: js, typescript: ts, tsx: ts, c,
  cpp: {
    words: c.words + " alignas bool constexpr decltype delete explicit false final friend namespace new noexcept nullptr operator override private protected public std string template this throw true try typename using virtual vector",
    templates: { ...c.templates, include: "#include <#{1:iostream}>", main: "int main() {\n\t#{1}\n\treturn 0;\n}", class: "class #{1:Name} {\npublic:\n\t#{2}\n};" },
  },
  csharp: {
    words: "abstract as async await bool break byte case catch const continue default delegate do double else enum event false finally float foreach get in int interface internal is lock long namespace new null object out override private protected public readonly record ref return sealed set static string struct switch this throw true try typeof using var virtual void while Console Task",
    templates: { ...selection, class: "public class #{1:Name} {\n\t#{2}\n}", "Console.WriteLine": "Console.WriteLine(#{1});" },
  },
  java: {
    words: "abstract boolean break byte case catch char const continue default do double else enum extends false final finally float implements import instanceof int interface long native new null package private protected public record return short static strictfp super switch synchronized this throw throws transient true try void volatile while String System",
    templates: { ...selection, class: "public class #{1:Name} {\n\t#{2}\n}", main: "public static void main(String[] args) {\n\t#{1}\n}", "System.out.println": "System.out.println(#{1});" },
  },
  rust: {
    words: "as async await break const continue crate dyn else enum extern false impl in let loop mod move mut pub ref return self Self static super trait true type unsafe use where while bool char i32 i64 u32 u64 usize str String Vec Option Some None Result Ok Err",
    templates: { fn: "fn #{1:name}(#{2}) {\n\t#{3}\n}", for: "for #{1:item} in #{2:items} {\n\t#{3}\n}", struct: "struct #{1:Name} {\n\t#{2:field}: #{3:String},\n}", match: "match #{1:value} {\n\t#{2:pattern} => #{3},\n}", "println!": 'println!("#{1}");' },
  },
  python: {
    words: "and as assert async await break continue del elif else except False finally from global import in is lambda None nonlocal not or pass raise return True try while with yield bool dict enumerate float int len list open range set str tuple zip self",
    templates: { def: "def #{1:name}(#{2}):\n\t#{3:pass}", if: "if #{1:condition}:\n\t#{2:pass}", for: "for #{1:item} in #{2:items}:\n\t#{3:pass}", class: "class #{1:Name}:\n\t#{2:pass}", print: "print(#{1})" },
  },
  html, vue: html, "vue-html": html, svelte: html,
  css, scss: css, less: css, json, jsonc: json, json5: json, sql, plsql: sql,
  shellscript: {
    words: "alias break case cd continue do done elif else esac exit export fi function in local printf pwd read return set shift source test then trap unset until while",
    templates: { if: "if [ #{1:condition} ]; then\n\t#{2}\nfi", for: "for #{1:item} in #{2:items}; do\n\t#{3}\ndone", echo: 'echo "#{1}"' },
  },
  powershell: {
    words: "begin break catch class continue else end exit finally foreach if in param process return switch throw try while Get-ChildItem Get-Content Set-Content Select-Object Where-Object",
    templates: { function: "function #{1:Name} {\n\t#{2}\n}", "Write-Host": 'Write-Host "#{1}"' },
  },
  go: {
    words: "break case chan const continue default defer else fallthrough for go goto if import interface map package range return select struct switch type var",
    templates: { func: "func #{1:name}(#{2}) {\n\t#{3}\n}", "fmt.Println": "fmt.Println(#{1})" },
  },
  mermaid: {
    words: "graph subgraph end direction participant actor alt loop note classDef style linkStyle rect gantt journey pie stateDiagram-v2 erDiagram classDiagram mindmap timeline",
    templates: { flowchart: "flowchart #{1:TD}\n\t#{2:A} --> #{3:B}", sequenceDiagram: "sequenceDiagram\n\t#{1:Alice}->>#{2:Bob}: #{3:Hello}" },
  },
  plantuml: {
    words: "@enduml participant actor boundary control entity database collections queue note skinparam package class interface component node rectangle title alt else end",
    templates: { "@startuml": "@startuml\n#{1:Alice} -> #{2:Bob}: #{3:Hello}\n@enduml", loop: "loop #{1:condition}\n\t#{2}\nend" },
  },
  dot: {
    words: "strict subgraph node edge label color fillcolor fontname fontsize shape style rank rankdir",
    templates: { digraph: "digraph #{1:G} {\n\t#{2:A} -> #{3:B};\n}", graph: "graph #{1:G} {\n\t#{2:A} -- #{3:B};\n}" },
  },
};

export function codeVocabulary(id: string): Vocabulary | undefined {
  return Object.prototype.hasOwnProperty.call(vocabulary, id) ? vocabulary[id] : undefined;
}

export function hasCodeSnippets(id: string): boolean {
  return !!codeVocabulary(id);
}
