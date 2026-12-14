import { planModelViewpointSave } from "../../../src/adapters/browser/browserModelViewpointEdit";
import { beforeAll, expect, test, vi } from "vitest";
import {
  createKmarkModelViewerScope,
  getKmarkModelViewerViewpoint,
  preserveReusableKmarkModelViewers,
} from "../../../src/adapters/browser/browserModelRenderer";
import { type ModelViewpoint } from "../../../src/domain/modelViewpoint";
import { initializeKmarkWeb, renderMarkdownPreviewWithWasm } from "../../../src/wasm/kmarkWeb";

beforeAll(async () => { await initializeKmarkWeb(); });

const viewpoint: ModelViewpoint = {
  projection: "perspective",
  fov: 41,
  position: [1, 2, 3],
  target: [0, 0, 0],
  zoom: 1,
};

function saved(markdown: string, line: number): string {
  const changes = planModelViewpointSave(markdown, line, viewpoint);
  if (changes === null) throw new Error("Expected model target");
  return changes.reduceRight((text, change) => (
    text.slice(0, change.from) + change.insert + text.slice(change.to)
  ), markdown);
}

test("model viewpoint only changes the selected model, not a definition or other source", () => {
  const definition = "<!-- k define:shared 3d_view:front 3d_camera_zoom:2 -->";
  const other = "<!-- k use:shared -->\n![other](second.glb)";
  const original = `${definition}\n![対象](part.glb)\n\n${other}`;
  const updated = saved(original, 1);
  expect(updated.startsWith(definition + "\n")).toBe(true);
  expect(updated.endsWith(other)).toBe(true);
  expect(updated).toContain("3d_camera_position:1,2,3");
  expect(updated).toContain("3d_fov:41");
  expect(updated).toContain("3d_camera_zoom:1");
  expect(saved(updated, updated.split("\n").findIndex(line => line.startsWith("![対象]")))).toBe(updated);
});

test("camera replacement preserves quoted fields and clears multi-token legacy values", () => {
  const header = 'page_header_left:"🚲  A  3d_view:front"';
  const source = `<!-- k ${header} 3d_camera_position:5, 6, 7 -->\r\n![](part.obj)`;
  const updated = saved(source, 1);
  expect(updated).toContain(header);
  expect(updated).not.toContain("6, 7");
  expect(updated).toContain("3d_camera_position:1,2,3");
  expect(updated).toContain("\r\n![](part.obj)");
});

test("a saved viewpoint stays on one model while adjacent viewers retain inherited values", async () => {
  const row = "<!-- k { layout:row 3d_camera_zoom:3 -->\n![](a.glb)\n![](b.glb)\n<!-- } -->";
  for (const target of [0, 1]) {
    const updated = saved(row, target + 1);
    const result = await renderMarkdownPreviewWithWasm(updated);
    if (result.mode !== "standard") throw new Error("Expected standard preview");
    const viewers = new DOMParser().parseFromString(result.html, "text/html")
      .querySelectorAll<HTMLElement>(".kmark-model-viewer");
    expect(viewers.length).toBe(2);
    expect(viewers[target].dataset.kmarkModelCameraPosition).toBe("1,2,3");
    expect(viewers[target].dataset.kmarkModelCameraZoom).toBe("1");
    expect(viewers[1 - target].dataset.kmarkModelCameraPosition).toBeUndefined();
    expect(viewers[1 - target].dataset.kmarkModelCameraZoom).toBe("3");
  }
});

test("saving a built-in model view edits the selected directive only", () => {
  const source = "<!-- k dummy_3d:true -->\n<!-- k dummy_3d:true 3d_view:iso -->";
  const updated = saved(source, 1);
  expect(updated.startsWith("<!-- k dummy_3d:true -->\n<!-- k dummy_3d:true")).toBe(true);
  expect(updated).toContain("3d_camera_position:1,2,3");
  expect(updated).not.toContain("3d_view:iso");
  expect(planModelViewpointSave("<!-- k 3d_view:iso -->\n![](a.glb)", 0, viewpoint)).toBeNull();
});

test("rejects ambiguous and stale model lines, examples in code and non-model images", () => {
  expect(planModelViewpointSave("- <!-- k dummy_3d:true --> <!-- k dummy_3d:true -->", 0, viewpoint)).toBeNull();
  expect(planModelViewpointSave("- ![](a.glb) <!-- k dummy_3d:true -->", 0, viewpoint)).toBeNull();
  expect(planModelViewpointSave("~~~md\n- <!-- k dummy_3d:true -->\n~~~", 1, viewpoint)).toBeNull();
  expect(planModelViewpointSave("![](a.obj) ![](b.obj)", 0, viewpoint)).toBeNull();
  expect(planModelViewpointSave("![](a.png)", 0, viewpoint)).toBeNull();
  expect(planModelViewpointSave("a\n![](a.stl)", 0, viewpoint)).toBeNull();
  expect(planModelViewpointSave("~~~md\n![](a.obj)\n~~~", 1, viewpoint)).toBeNull();
});

test("a built-in model in a table saves its camera to its own comment", async () => {
  const before = "| A | B |\r\n|---|---|\r\n| 😀<!-- k dummy_image:true width:20mm --> | ";
  const after = " |";
  const source = before + "<!-- k dummy_3d:true 3d_view:iso -->" + after;
  const updated = saved(source, 2);
  expect(updated.startsWith(before + "<!-- k dummy_3d:true ")).toBe(true);
  expect(updated.endsWith(after)).toBe(true);
  expect(updated).not.toContain("3d_view:iso");
  expect(saved(updated, 2)).toBe(updated);
  const result = await renderMarkdownPreviewWithWasm(updated);
  if (result.mode !== "standard") throw new Error("Expected standard preview");
  const viewer = new DOMParser().parseFromString(result.html, "text/html")
    .querySelector<HTMLElement>("td .kmark-model-viewer")!;
  expect(viewer.dataset.kmarkModelCameraPosition).toBe("1,2,3");
  expect(viewer.dataset.sourceLineStart).toBe("2");
});

// A single triangle, loaded through the real Three.js loader without network I/O.
function triangle(): string {
  const points = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const vertices = btoa(String.fromCharCode(...new Uint8Array(points.buffer)));
  const data = JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: points.byteLength, uri: "data:application/octet-stream;base64," + vertices }],
    bufferViews: [{ buffer: 0, byteLength: points.byteLength }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
  });
  return "data:model/gltf+json;base64," + btoa(data);
}

test("reused model viewers apply camera changes, restore defaults, and respect disabled pan", async () => {
  const root = document.createElement("div");
  document.body.append(root);
  const viewer = document.createElement("div");
  viewer.className = "kmark-model-viewer";
  viewer.style.cssText = "width:150px;height:140px";
  viewer.innerHTML = '<span class="kmark-model-canvas"></span>';
  viewer.dataset.kmarkModelDisplaySrc = triangle();
  viewer.dataset.kmarkModelPan = "false";
  viewer.dataset.kmarkModelBg = "#ff000080";
  viewer.dataset.kmarkModelFov = "47";
  viewer.dataset.kmarkModelCameraZoom = "2";
  root.append(viewer);
  const scope = createKmarkModelViewerScope(root, { forceEagerLoading: true });
  try {
    scope.sync();
    await vi.waitFor(() => expect(viewer.dataset.kmarkModelState).toBe("ready"), { timeout: 10000 });
    expect(getKmarkModelViewerViewpoint(viewer)).toMatchObject({ fov: 47, zoom: 2 });
    const canvas = viewer.querySelector("canvas")!;
    expect(getComputedStyle(canvas.parentElement!).backgroundColor).toBe("rgba(255, 0, 0, 0.5)");
    expect(canvas.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", cancelable: true }))).toBe(true);

    const next = document.createElement("div");
    const changed = viewer.cloneNode(false) as HTMLElement;
    changed.dataset.kmarkModelFov = "36";
    delete changed.dataset.kmarkModelCameraZoom;
    next.append(changed);
    preserveReusableKmarkModelViewers(root, next);
    root.replaceChildren(...next.childNodes);
    scope.sync();
    expect(root.querySelector("canvas")).toBe(canvas);
    expect(getKmarkModelViewerViewpoint(viewer)).toMatchObject({ fov: 36, zoom: 1 });
  } finally {
    scope.dispose();
    root.remove();
  }
});

test("disabling user controls does not disable camera auto-rotation", async () => {
  const root = document.createElement("div");
  document.body.append(root);
  const viewer = document.createElement("div");
  viewer.className = "kmark-model-viewer";
  viewer.style.cssText = "width:150px;height:140px";
  viewer.innerHTML = '<span class="kmark-model-canvas"></span>';
  viewer.dataset.kmarkModelDisplaySrc = triangle();
  viewer.dataset.kmarkModelControls = "false";
  viewer.dataset.kmarkModelAutoRotate = "true";
  root.append(viewer);
  const scope = createKmarkModelViewerScope(root, { forceEagerLoading: true });
  try {
    scope.sync();
    await vi.waitFor(() => expect(viewer.dataset.kmarkModelState).toBe("ready"), { timeout: 10000 });
    const canvas = viewer.querySelector("canvas")!;
    expect(canvas.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", cancelable: true }))).toBe(true);
    const original = getKmarkModelViewerViewpoint(viewer)!;
    await vi.waitFor(() => {
      const current = getKmarkModelViewerViewpoint(viewer)!;
      expect(Math.abs(current.position[0] - original.position[0])).toBeGreaterThan(0.001);
    });
    expect(getKmarkModelViewerViewpoint(viewer)?.target).toEqual(original.target);
  } finally {
    scope.dispose();
    root.remove();
  }
});
