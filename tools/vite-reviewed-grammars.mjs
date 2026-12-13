import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { bundledLanguages, bundledLanguagesInfo } from "shiki/langs";
import { replacements, removedHelpers } from "./code-grammar-policy.mjs";

const root = "virtual:kmark-grammars";
const digest = text => createHash("sha256").update(text).digest("hex");
const sorted = map => Object.fromEntries([...map].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));

// Shiki's barrel export normally brings *all* grammars into the Worker.
// Inspect flattened dependencies here, not in the browser after bundling.
// For example Ruby and Julia embed C++ even without a C++ code fence.
export async function collectGrammars() {
  const modules = new Map();
  const plans = new Map();
  const fingerprints = new Map();
  for (const { id } of bundledLanguagesInfo) {
    if (replacements.has(id)) continue;
    const registrations = (await bundledLanguages[id]()).default;
    const names = new Set();
    for (const grammar of registrations) {
      const name = grammar.name;
      if (!/^[a-z0-9._-]+$/u.test(name)) throw new Error("Invalid grammar name " + name);
      if (removedHelpers.has(name)) continue;
      names.add(name);
      if (replacements.has(name)) {
        if (name !== "cpp" && replacements.get(name) !== "builtin") throw new Error("Unresolved embedded language " + name);
        continue;
      }
      if (grammar.embeddedLangs?.some(child => removedHelpers.has(child)))
        throw new Error("Unexpected reference to a removed grammar from " + name);
      const json = JSON.stringify(grammar);
      if (modules.has(name) && modules.get(name) !== json) throw new Error("Conflicting grammar " + name);
      if (!modules.has(name)) {
        modules.set(name, json);
        fingerprints.set(name, digest(json));
      }
    }
    if (!names.has(id)) throw new Error("Missing language " + id);
    plans.set(id, [...names]);
  }
  return { modules, plans: sorted(plans), fingerprints: sorted(fingerprints) };
}

export function verifyGrammars({ fingerprints, plans }) {
  const pinned = JSON.parse(readFileSync(new URL("./licenses/grammars.json", import.meta.url), "utf8"));
  if (Object.keys(fingerprints).length !== 249 || Object.keys(plans).length !== 232 ||
      JSON.stringify(fingerprints) !== JSON.stringify(pinned)) {
    throw new Error("Shiki grammar set changed. Review upstream notices and data hashes before distributing.");
  }
}

let data;
export function reviewedGrammars() {
  return {
    name: "kmark-reviewed-grammars",
    enforce: "pre",
    resolveId(id) {
      if (id === root || id.startsWith(root + "/")) return "\0" + id;
    },
    async load(id) {
      if (id !== "\0" + root && !id.startsWith("\0" + root + "/")) return;
      const catalogue = await (data ??= collectGrammars().then(value => {
        verifyGrammars(value);
        return value;
      }));
      if (id !== "\0" + root) {
        const json = catalogue.modules.get(id.slice(root.length + 2));
        if (!json) throw new Error("Unreviewed grammar module " + id);
        return "export default JSON.parse(" + JSON.stringify(json) + ");";
      }
      // Each reviewed grammar remains a separate lazy asset, shared by all parents.
      const loaders = Array.from(catalogue.modules.keys(), name =>
        JSON.stringify(name) + ": () => import(" + JSON.stringify(root + "/" + name) + ").then(m => m.default)");
      return [
        "const loaders = {" + loaders.join(",") + "};",
        "const plans = " + JSON.stringify(catalogue.plans) + ";",
        "export async function loadGrammar(id, builtins) {",
        "  const names = Object.hasOwn(plans, id) ? plans[id] : [id];",
        "  return Promise.all(names.map(name => {",
        "    if (Object.hasOwn(builtins, name)) return builtins[name];",
        "    if (!Object.hasOwn(loaders, name)) throw new Error('Unsupported code language');",
        "    return loaders[name]();",
        "  }));",
        "}",
      ].join("\n");
    },
    generateBundle(_, bundle) {
      // Reject accidental new runtime imports even outside the highlighting worker.
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const id of Object.keys(output.modules)) {
          if (/\/(?:@shikijs\/langs|shiki\/dist\/langs)(?:[/.]|$)/u.test(id.replaceAll("\\", "/"))) {
            throw new Error("Disallowed direct Shiki grammar import: " + id);
          }
        }
      }
    },
  };
}
