export const GRID_LIMIT = 20;
type GridCell = [rows: number, columns: number];

/** Both insertion surfaces count the header as the first row. */
export function gridCell(point: Pick<MouseEvent, "clientX" | "clientY">,
  bounds: DOMRect, pitch: number): GridCell {
  return [
    clamp(Math.floor((point.clientY - bounds.top) / pitch) + 1, 1, GRID_LIMIT),
    clamp(Math.floor((point.clientX - bounds.left) / pitch) + 1, 1, GRID_LIMIT),
  ];
}

export function moveGridCell(key: string, rows: number, columns: number): GridCell | null {
  switch (key) {
    case "ArrowLeft": return [rows, Math.max(1, columns - 1)];
    case "ArrowRight": return [rows, Math.min(GRID_LIMIT, columns + 1)];
    case "ArrowUp": return [Math.max(1, rows - 1), columns];
    case "ArrowDown": return [Math.min(GRID_LIMIT, rows + 1), columns];
    default: return null;
  }
}

export type AnchoredDialogGroupPositionInput = {
  readonly anchorOffsetX: number;
  readonly anchorOffsetY: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly groupHeight: number;
  readonly groupWidth: number;
  readonly margin: number;
  readonly viewportHeight: number;
  readonly viewportWidth: number;
};

export type AnchoredDialogGroupPosition = {
  readonly left: number;
  readonly top: number;
};

export function resolveAnchoredDialogGroupPosition(
  input: AnchoredDialogGroupPositionInput,
): AnchoredDialogGroupPosition {
  const preferredLeft = input.anchorX - input.anchorOffsetX;
  const preferredTop = input.anchorY - input.anchorOffsetY;
  const maximumLeft = Math.max(input.margin, input.viewportWidth - input.margin - input.groupWidth);
  const maximumTop = Math.max(input.margin, input.viewportHeight - input.margin - input.groupHeight);

  return {
    left: clamp(preferredLeft, input.margin, maximumLeft),
    top: clamp(preferredTop, input.margin, maximumTop),
  };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}
