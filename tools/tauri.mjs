import { resolve } from "node:path";
import { run } from "@tauri-apps/cli";
import { desktopRelease } from "./tauri-version.mjs";

const args = process.argv.slice(2);
const command = args.findIndex(arg => !arg.startsWith("-"));
if (args[command] === "build" || args[command] === "bundle") {
  const release = desktopRelease(resolve(import.meta.dirname, ".."));
  process.env.KMARK_RELEASE_TAG = release.tag;
  if (!args.some(arg => ["--help", "-h", "--version", "-V"].includes(arg))) {
    console.log("kMark desktop release tag:", release.tag);
  }
  // Keep explicit config overrides and arguments after the runner's -- intact.
  args.splice(command + 1, 0, ...release.config);
}
await run(args, "pnpm tauri");
