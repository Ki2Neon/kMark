import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";

const entries = new Map([
  ["portable-viewer.js", false],
  ["portable-viewer.model.js", true],
]);

// A file: document cannot depend on the app's own module graph or code-split chunks.
export async function buildPortableViewer(hasModels) {
  const entry = hasModels ? "modelViewer.ts" : "viewer.ts";
  const output = await build({
    configFile: false,
    publicDir: false,
    // Shared model renderer uses the file's fixed locale, without React,
    // localStorage or live app language listeners.
    resolve: { alias: [{ find: /^\.\.\/\.\.\/i18n$/u, replacement: resolve("src/portable-viewer/viewerI18n.ts") }] },
    logLevel: "error",
    build: {
      write: false,
      target: "es2020",
      minify: "esbuild",
      rollupOptions: {
        input: resolve("src/portable-viewer", entry),
        output: { format: "iife", inlineDynamicImports: true },
      },
    },
  });
  const [chunk] = output.output;
  if (output.output.length !== 1 || chunk.type !== "chunk" || chunk.imports.length) {
    throw new Error("ポータブルHTMLの表示コードを単一ファイルにできませんでした");
  }

  const licenses = [await readFile("LICENSE", "utf8")];
  if (hasModels) licenses.push(await readFile("node_modules/three/LICENSE", "utf8"));
  return `/*!\n${licenses.join("\n")}\n*/\n${chunk.code}`;
}

export function portableViewerPlugin() {
  let building = false;
  return {
    name: "kmark-portable-viewer",
    configResolved(config) {
      building = config.command === "build";
    },
    async buildStart() {
      if (!building) return;
      for (const [fileName, hasModels] of entries) {
        this.emitFile({ type: "asset", fileName, source: await buildPortableViewer(hasModels) });
      }
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
        const hasModels = entries.get(pathname.slice(pathname.lastIndexOf("/") + 1));
        if (hasModels === undefined) return next();
        try {
          const script = await buildPortableViewer(hasModels);
          response.setHeader("Content-Type", "text/javascript; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(script);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
