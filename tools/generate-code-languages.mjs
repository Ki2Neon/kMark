// Keep Shiki's large dynamic import table out of the application entry point.
// Rebuild the catalogue when either pinned language collection changes.
import { readFileSync, writeFileSync } from "node:fs";
import { languages } from "@codemirror/language-data";
import { bundledLanguagesInfo } from "shiki/langs";
import { replacements } from "./code-grammar-policy.mjs";

const special = [
  { id: "kmark", name: "kMark", aliases: [] },
  { id: "plantuml", name: "PlantUML", aliases: ["puml"] },
  { id: "dot", name: "Graphviz DOT", aliases: ["graphviz", "gv"] },
];
const records = bundledLanguagesInfo.map(({ id, name, aliases }) =>
  ({ id, name, aliases: [...aliases ?? []], engine: replacements.get(id) ?? "shiki" }));
for (const info of special) records.push({ ...info, engine: "builtin" });
const slug = name => name.toLowerCase().replace(/[\s()]+/gu, "-").replace(/-+$/u, "");
const owners = new Map(records.map(record => [record.id, record]));
const alias = (record, value) => {
  if (!value || owners.has(value) || /\s/u.test(value)
    || ["text", "txt", "plain", "plaintext"].includes(value)) return;
  owners.set(value, record);
  if (!record.aliases.includes(value)) record.aliases.push(value);
};
for (const record of records) {
  for (const name of record.aliases) owners.set(name, record);
  alias(record, slug(record.name));
}
// CQL is a Shiki alias for Cypher. Expose CodeMirror's Cassandra dialect
// separately. An extension must never steal a language name (e.g. .m, .ts).
const canonical = new Map([
  ["CQL", "cassandra"], ["MariaDB SQL", "mariadb"], ["MS SQL", "mssql"],
  ["Properties files", "ini"], ["Closure Stylesheets (GSS)", "gss"],
]);
for (const cm of languages) {
  const id = canonical.get(cm.name) ?? slug(cm.name);
  let record = owners.get(id);
  if (!record) {
    record = { id, name: cm.name, aliases: [], engine: "codemirror" };
    records.push(record);
    owners.set(id, record);
  }
  if (record.cmName) throw new Error("Duplicate CodeMirror language " + id);
  record.cmName = cm.name;
  for (const name of cm.alias) alias(record, name);
}
for (const cm of languages) {
  const record = records.find(r => r.cmName === cm.name);
  for (const ext of cm.extensions) alias(record, ext.toLowerCase());
}
for (const [id, names] of Object.entries({
  asm: ["assembly", "x86", "armasm"], cpp: ["cxx", "hxx", "hpp"],
  "fortran-free-form": ["f90", "f95", "f03"], "fortran-fixed-form": ["f77"],
  powershell: ["pwsh"], verilog: ["vlog"], "system-verilog": ["sv", "svh"],
  shellscript: ["shell", "bash", "sh"], python: ["py3"], postgresql: ["postgres", "pgsql"],
})) for (const name of names) alias(owners.get(id), name);
records.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const text = "[\n" + records.map(entry => "  " + JSON.stringify(entry)).join(",\n") + "\n]\n";
const output = new URL("../src/features/code/languages.json", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== text)
    throw new Error("Run node tools/generate-code-languages.mjs to refresh the code language catalogue.");
} else writeFileSync(output, text);
console.log(records.length + " code languages, " + owners.size + " IDs and aliases.");
