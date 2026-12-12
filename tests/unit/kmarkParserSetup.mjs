// Exercise exactly the parser used in the editor, including the UTF-16 wire format.
import { readFileSync } from "node:fs";
import { bindKmarkParser } from "../../src/domain/kmarkScopeSyntax.ts";
import { bindKmarkRatioWarnings } from "../../src/features/kmark-completion/schema/kmarkValueValidator.ts";
import { initSync, kmark_parse_directive_json, WebKmarkFormat } from "../../src/wasm/pkg/kmark_web.js";

initSync({ module: readFileSync(new URL("../../src/wasm/pkg/kmark_web_bg.wasm", import.meta.url)) });
bindKmarkParser(kmark_parse_directive_json);
bindKmarkRatioWarnings((markdown, request) => {
  const index = new WebKmarkFormat(markdown);
  try {
    return index.query(request);
  } finally {
    index.free();
  }
});
