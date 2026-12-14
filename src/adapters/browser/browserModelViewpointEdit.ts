import { modelViewpointEdit, type ModelViewpoint } from "../../domain/modelViewpoint";
import { editKmarkFormat, inspectKmarkFormat } from "./browserRustCore";

/** Only a rendered model may receive a camera edit. The editor applies the
 * returned UTF-16 changes as a single history entry against this same revision. */
export function planModelViewpointSave(markdown: string, sourceLine: number, viewpoint: ModelViewpoint) {
  const request = modelViewpointEdit(markdown, sourceLine, viewpoint);
  if (request === null) return null;
  const state = inspectKmarkFormat({ markdown, ranges: request.ranges, mainIndex: request.mainIndex });
  if (state.protected || state.target !== "model") return null;
  if (markdown.startsWith("<!--", request.ranges[0].anchor) && state.params.dummy_3d?.value !== "true") return null;
  const result = editKmarkFormat(request);
  return result.error === null ? result.changes : null;
}
