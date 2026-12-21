import type {
  PresenterDockActionPayload, PresenterDockNodePayload, PresenterDockPayload,
  PresenterDropZonePayload, PresenterPanelPayload as PanelId,
} from "../../contracts/generated";

type Size = { width: number; height: number };
export type Bounds = Size & { left: number; top: number };
export type DockGroup = { rect: Bounds; tabs: PanelId[]; active: PanelId };
export type Divider = {
  rect: Bounds; horizontal: boolean;
  before: PanelId; after: PanelId;
  length: number; position: number; min: number; max: number;
};
export type DropTarget = {
  action: Extract<PresenterDockActionPayload, { type: "place" }>;
  marker?: Bounds;
};
type Part = Size & ({ kind: "tabs"; tabs: PanelId[]; active: PanelId }
  | { kind: "split"; horizontal: boolean; children: { part: Part; weight: number }[] });

const GAP = 6;
export const TAB_HEIGHT = 32;

// Project the preferred layout onto a specific viewport. Hidden panes retain
// their weights in Rust, but never consume space or a divider on screen.
function measure(node: PresenterDockNodePayload, hidden: PanelId[]): Part | null {
  if (node.kind === "tabs") {
    const tabs = node.panels.filter(panel => !hidden.includes(panel));
    if (!tabs.length) return null;
    // A narrow tab still needs room for its title, drag grip and close button.
    const width = Math.max(128, tabs.length * 108);
    return { kind: "tabs", tabs, active: node.active, width, height: 104 };
  }

  const horizontal = node.axis === "horizontal";
  const children = node.children.flatMap((child, index) => {
    const part = measure(child, hidden);
    return part ? [{ part, weight: node.weights[index] }] : [];
  });
  if (children.length < 2) return children[0]?.part ?? null;
  const minimum = (dimension: keyof Size, sum: boolean) => {
    const sizes = children.map(child => child.part[dimension]);
    return sum ? sizes.reduce((a, b) => a + GAP + b) : Math.max(...sizes);
  };
  return {
    kind: "split", children, horizontal,
    width: minimum("width", horizontal), height: minimum("height", !horizontal),
  };
}

// Clamp only the panes that must shrink to their minimum. Reserve that
// space first, then divide the remainder among the unconstrained siblings.
function lengths(space: number, wishes: { weight: number; min: number }[]) {
  const sizes: number[] = [];
  let weight = wishes.reduce((sum, item) => sum + item.weight, 0);
  while (weight > 0) {
    const i = wishes.findIndex((item, index) =>
      sizes[index] === undefined && space * item.weight < item.min * weight);
    if (i < 0) break;
    sizes[i] = wishes[i].min;
    space -= sizes[i];
    weight -= wishes[i].weight;
  }
  return wishes.map((item, index) => sizes[index] ?? space * item.weight / weight);
}

function firstPanel(part: Part): PanelId {
  return part.kind === "tabs" ? part.active : firstPanel(part.children[0].part);
}

export function computeDockGeometry(layout: PresenterDockPayload, viewport: Size) {
  const root = measure(layout.root, layout.hidden);
  const extent = {
    left: 0, top: 0, width: Math.max(viewport.width, root?.width ?? 0),
    height: Math.max(viewport.height, root?.height ?? 0),
  };
  const groups: DockGroup[] = [];
  const dividers: Divider[] = [];
  const arrange = (part: Part, rect: Bounds) => {
    if (part.kind === "tabs") {
      groups.push({ rect, tabs: part.tabs, active: part.active });
      return;
    }
    const { children, horizontal } = part;
    const from = horizontal ? "left" : "top";
    const axis = horizontal ? "width" : "height";
    const sizes = lengths(rect[axis] - GAP * (children.length - 1),
      children.map(child => ({ weight: child.weight, min: child.part[axis] })));
    let start = rect[from];
    children.forEach(({ part: child }, i) => {
      arrange(child, { ...rect, [from]: start, [axis]: sizes[i] });
      start += sizes[i];
      const next = children[i + 1]?.part;
      if (!next) return;
      const length = sizes[i] + sizes[i + 1];
      dividers.push({
        rect: { ...rect, [from]: start, [axis]: GAP },
        horizontal, before: firstPanel(child), after: firstPanel(next),
        length, position: sizes[i], min: child[axis], max: length - next[axis],
      });
      start += GAP;
    });
  };
  if (root) arrange(root, extent);
  return { extent, groups, dividers };
}

export function resizeAction(divider: Divider, position: number): PresenterDockActionPayload | null {
  const { before, after, min, max, length } = divider;
  const clamped = Math.min(max, Math.max(min, position));
  // An immovable divider must not replace a preferred ratio with the
  // constrained ratio of a temporarily narrow window.
  if (Math.abs(clamped - divider.position) < 0.5) return null;
  return { type: "resize", before, after, share: Math.round(10000 * clamped / length) };
}

function dropZone(rect: Bounds, x: number, y: number, workspace: boolean): PresenterDropZonePayload {
  const partX = (x - rect.left) / rect.width;
  const partY = (y - rect.top) / rect.height;
  const dx = Math.min(partX, 1 - partX) * (workspace ? rect.width : 1);
  const dy = Math.min(partY, 1 - partY) * (workspace ? rect.height : 1);
  if (Math.min(dx, dy) > (workspace ? 12 : 0.25)) return "center";
  if (dx < dy) return partX < 0.5 ? "left" : "right";
  return partY < 0.5 ? "top" : "bottom";
}

export function findDockTarget(
  geometry: ReturnType<typeof computeDockGeometry>,
  panel: PanelId,
  x: number,
  y: number,
  tab: { panel: PanelId; rect: Bounds } | null,
): DropTarget | null {
  const { extent, groups } = geometry;
  const includes = (rect: Bounds) => x >= rect.left && x <= rect.left + rect.width
    && y >= rect.top && y <= rect.top + rect.height;
  if (!includes(extent) || !groups.some(group => group.tabs.some(id => id !== panel))) return null;

  const outer = dropZone(extent, x, y, true);
  if (outer !== "center") return {
    action: { type: "place", panel, target: null, zone: outer },
  };

  if (tab) {
    if (tab.panel === panel) return null;
    const { rect } = tab;
    const after = x > rect.left + rect.width / 2;
    return {
      action: { type: "place", panel, target: tab.panel, zone: after ? "after" : "before" },
      marker: { ...rect, left: rect.left + (after ? rect.width : 0) - 2, width: 4 },
    };
  }

  const group = groups.find(item => includes(item.rect));
  if (!group) return null;
  const target = group.tabs.find(id => id !== panel);
  if (!target) return null;
  const { rect } = group;
  const body = { ...rect, top: rect.top + TAB_HEIGHT, height: rect.height - TAB_HEIGHT };
  const zone = y < body.top ? "center" : dropZone(body, x, y, false);
  return { action: { type: "place", panel, target, zone } };
}
