import { EDIT_FONT_OPTIONS } from "../../domain/editorPreferences";
import { loadNativeEditFonts } from "../../infra/editorPreferences";
import { fixedAsciiAdvancesWithWasmSync, initializeKmarkWeb } from "../../wasm/kmarkWeb";

// An absent family can look perfectly fixed-pitch with a monospace fallback.
// Use two distinct controls and probe every ASCII glyph without that fallback.
function measuredMonospace(name: string): boolean {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return false;
  const control = "Wi.0| iM";
  context.font = "32px serif";
  const serif = context.measureText(control).width;
  context.font = "32px sans-serif";
  if (serif === context.measureText(control).width) return false;
  const primary = JSON.stringify(name);
  const advance = (index: number) => Math.round(context.measureText(String.fromCharCode(32 + index)).width * 64);
  context.font = "32px " + primary + ", serif";
  const advances = Uint32Array.from({ length: 95 }, (_, i) => advance(i));
  if (!fixedAsciiAdvancesWithWasmSync(advances)) return false;
  context.font = "32px " + primary + ", sans-serif";
  return advances.every((width, i) => width === advance(i));
}

function singleFamily(name: string) {
  return name.length > 0 && !/[,;"'\\{}<>\u0000-\u001f\u007f]/u.test(name);
}

/** Resolve a single installed name. A successful native query is authoritative. */
export async function verifiedEditFont(value: string): Promise<string | null> {
  const name = value.trim();
  if (name.toLowerCase() === "monospace") return "monospace";
  if (!singleFamily(name)) return null;
  const families = await loadNativeEditFonts();
  if (families) return families.find(family => family.toLowerCase() === name.toLowerCase()) ?? null;
  await initializeKmarkWeb();
  return measuredMonospace(name) ? name : null;
}

async function browserCandidates(): Promise<readonly string[]> {
  const query = (window as Window & {
    queryLocalFonts?: () => Promise<readonly { family: string }[]>;
  }).queryLocalFonts;
  // Opening Settings must not prompt the user for local font access.
  if (query && navigator.permissions) {
    try {
      const access = await navigator.permissions.query({ name: "local-fonts" as PermissionName });
      if (access.state === "granted") return (await query.call(window)).map(font => font.family);
    } catch { /* Limited WebViews can still probe individual family names. */ }
  }
  return EDIT_FONT_OPTIONS.map(option => option.value);
}

export async function editFontFamilies(current: string): Promise<readonly string[]> {
  const families = await loadNativeEditFonts();
  if (families) return ["monospace", ...families.filter(singleFamily)];
  const candidates = new Set([...await browserCandidates(), current]);
  candidates.delete("monospace");
  await initializeKmarkWeb();
  const names = ["monospace"];
  let checked = 0;
  for (const family of candidates) {
    if (singleFamily(family) && measuredMonospace(family)) names.push(family);
    if (++checked % 24 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  return names;
}
