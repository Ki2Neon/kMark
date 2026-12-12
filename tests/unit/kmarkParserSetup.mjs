// Exercise exactly the parser used in the editor, including the UTF-16 wire format.
import { readFileSync } from "node:fs";
import { bindKmarkParser } from "../../src/domain/kmarkScopeSyntax.ts";
import { initSync, kmark_parse_directive_json } from "../../src/wasm/pkg/kmark_web.js";

initSync({ module: readFileSync(new URL("../../src/wasm/pkg/kmark_web_bg.wasm", import.meta.url)) });
bindKmarkParser(kmark_parse_directive_json);
