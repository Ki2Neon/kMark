/** Resolve only the fixed identifiers emitted by the Core. Large binary payloads
 * stay outside document snapshots, preview patches and worker messages. */
export const sampleMovieUrl = new URL("../../../crates/kmark-core/assets/dummy/sea.webm", import.meta.url).href;
const samples = new Map([
  ["coast.svg", new URL("../../../crates/kmark-core/assets/dummy/coast.svg?no-inline", import.meta.url).href],
  ["sea.webm", sampleMovieUrl],
  ["gears.glb", new URL("../../../crates/kmark-core/assets/dummy/gears.glb", import.meta.url).href],
]);

export function resolveSampleMedia(html: string): string {
  if (!html.includes("kmark-dummy:")) return html;
  return html.replace(/(\s(?:src|data-kmark-(?:video-source|model-source|model-display-src))=")kmark-dummy:([^"]+)"/gu,
    (attribute, prefix: string, name: string) => samples.has(name) ? prefix + samples.get(name) + '"' : attribute);
}
