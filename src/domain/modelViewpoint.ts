import type { KmarkFormatEdit } from "./kmarkFormat";
import { collectKmarkDirectiveOccurrences, parseKmarkParamTokens } from "./kmarkScopeSyntax";

export type ModelProjection = "orthographic" | "perspective";

export type ModelViewpoint = {
  readonly fov: number | null;
  readonly position: readonly [number, number, number];
  readonly projection: ModelProjection;
  readonly target: readonly [number, number, number];
  readonly zoom: number;
};

const MODEL_VIEWPOINT_PARAM_NAMES = [
  "3d_view",
  "3d_projection",
  "3d_fov",
  "3d_camera_yaw",
  "3d_camera_pitch",
  "3d_camera_distance",
  "3d_camera_position",
  "3d_camera_target",
  "3d_camera_zoom",
] as const;

/** Target a single model in an up-to-date preview. Rust owns directive binding
 * and replacement; this adapter only maps the camera snapshot to parameters. */
export function modelViewpointEdit(
  markdown: string,
  sourceLine: number,
  viewpoint: ModelViewpoint,
): KmarkFormatEdit | null {
  if (!Number.isInteger(sourceLine) || sourceLine < 0
    || !viewpoint.position.every(Number.isFinite)
    || !viewpoint.target.every(Number.isFinite)
    || !Number.isFinite(viewpoint.zoom) || viewpoint.zoom <= 0
  ) {
    return null;
  }

  let from = 0;
  for (let n = 0; n < sourceLine; n += 1) {
    const end = markdown.indexOf("\n", from);
    if (end < 0) return null;
    from = end + 1;
  }
  const end = markdown.indexOf("\n", from);
  const line = markdown.slice(from, end < 0 ? markdown.length : end);
  const marker = line.indexOf("![");
  // A block directive cannot distinguish two destinations on the same line.
  if (marker >= 0 && line.indexOf("![", marker + 2) >= 0) return null;
  // A built-in model can share a table row with other directives. The
  // viewer identifies a source line, so reject ambiguous destinations.
  const samples = line.includes("<!--") ? collectKmarkDirectiveOccurrences(markdown).filter(item =>
    item.executable && item.closed && item.lineNumber === sourceLine + 1
    && parseKmarkParamTokens(item.directiveText, item.rangeStart)
      .some(token => token.name === "dummy_3d" && token.value === "true")
  ) : [];
  if (samples.length + Number(marker >= 0) !== 1) return null;
  const anchor = marker < 0 ? samples[0].commentStart : from + marker;
  const values: Record<string, string> = {
    "3d_projection": viewpoint.projection,
    "3d_camera_position": viewpoint.position.map(formatNumber).join(","),
    "3d_camera_target": viewpoint.target.map(formatNumber).join(","),
    // Save even the default to override a zoom inherited from a shared style.
    "3d_camera_zoom": formatNumber(viewpoint.zoom),
  };
  if (viewpoint.projection === "perspective") {
    if (viewpoint.fov === null || !Number.isFinite(viewpoint.fov)) return null;
    values["3d_fov"] = formatNumber(viewpoint.fov);
  }
  return {
    markdown,
    ranges: [{ anchor, head: anchor }],
    mainIndex: 0,
    action: "set",
    scope: "block",
    values,
    keys: MODEL_VIEWPOINT_PARAM_NAMES,
  };
}

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(12)));
}
