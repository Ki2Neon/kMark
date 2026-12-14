import { isolateHistory } from "@codemirror/commands";
import { Annotation, EditorSelection, Transaction, type EditorState, type Extension, type Text } from "@codemirror/state";
import { EditorView, ViewPlugin, type Command, type ViewUpdate } from "@codemirror/view";
import { editKmarkFormat, formatMarkdownTablesInLineRanges } from "../../../adapters/browser/browserRustCore";
import { commandLabel, COMMANDS } from "../../../domain/shortcuts";
import type { FormatHistoryItem } from "../../../domain/formatHistory";
import { getUiLanguage, t } from "../../../i18n";
import { buildInsertedMarkdownTable } from "../core/markdownTableInsert";
import { resolveMarkdownTableFormatTextChanges } from "./markdownTableFormatTextChanges";
import { gridCell, moveGridCell, GRID_LIMIT, resolveAnchoredDialogGroupPosition } from "./tableInsertDialogGeometry";
import { codeContext } from "../../code/regions";

type TableAlignment = "default" | "left" | "center" | "right";

/** Only the original dispatch carries the operation, never undo or redo. */
export const tableFormatApplied = Annotation.define<Extract<FormatHistoryItem, { kind: "column" | "insert" }>>();

type MarkdownTableCell = {
  readonly columnIndex: number;
  readonly contentFrom: number;
  readonly contentTo: number;
  readonly rawFrom: number;
  readonly rawTo: number;
  readonly text: string;
};

type MarkdownTableRow = {
  readonly cells: readonly MarkdownTableCell[];
  readonly kind: "header" | "body";
  readonly lineNumber: number;
};

type MarkdownTable = {
  readonly alignments: readonly TableAlignment[];
  readonly columnCount: number;
  readonly endLineNumber: number;
  readonly rows: readonly MarkdownTableRow[];
  readonly separatorCells: readonly MarkdownTableCell[];
  readonly separatorLineNumber: number;
  readonly startLineNumber: number;
};

type MarkdownTableLineRange = {
  readonly endLineNumber: number;
  readonly startLineNumber: number;
};

type ActiveTableCell = {
  readonly cell: MarkdownTableCell;
  readonly columnIndex: number;
  readonly row: MarkdownTableRow;
  readonly rowIndex: number;
  readonly table: MarkdownTable;
};

type TableCellSelection = {
  readonly endColumnIndex: number;
  readonly endRowIndex: number;
  readonly startColumnIndex: number;
  readonly startRowIndex: number;
  readonly table: MarkdownTable;
};

type TableContextMenuState = {
  readonly cleanup: () => void;
  readonly element: HTMLDivElement;
  readonly view: EditorView;
};

type TableContextMenuItem = {
  readonly disabled?: boolean;
  readonly icon: string;
  readonly id: keyof typeof markdownTableCommands;
};

type TableInsertDialogAnchor = {
  readonly clientX: number;
  readonly clientY: number;
};

type TableInsertDialogState = {
  readonly cleanup: () => void;
  readonly element: HTMLDivElement;
  readonly view: EditorView;
};

let activeTableContextMenu: TableContextMenuState | null = null;
let activeTableInsertDialog: TableInsertDialogState | null = null;
const DEFAULT_INSERTED_TABLE_ROW_COUNT = 1;
const DEFAULT_INSERTED_TABLE_COLUMN_COUNT = 1;
const INITIAL_TABLE_INSERT_GRID_ROW_COUNT = GRID_LIMIT;
const INITIAL_TABLE_INSERT_GRID_COLUMN_COUNT = GRID_LIMIT;
const TABLE_INSERT_GRID_CELL_PITCH_PX = 21;
const TABLE_INSERT_DIMENSION_LABEL_GAP_PX = 8;
const TABLE_INSERT_DIALOG_MARGIN_PX = 12;

export function isMarkdownTableActive(view: EditorView): boolean {
  return getActiveTableCell(view.state) !== null || resolveSelectionTableLineRange(view.state) !== null;
}

/** The same handlers serve the context menu and configurable editor shortcuts. */
export const markdownTableCommands = {
  "table.insert": view => {
    const anchor = view.coordsAtPos(view.state.selection.main.head) ?? view.dom.getBoundingClientRect();
    return openTableInsertDialog(view, { clientX: anchor.left, clientY: anchor.bottom });
  },
  "table.moveRowUp": view => moveTableRow(view, "up"),
  "table.moveRowDown": view => moveTableRow(view, "down"),
  "table.next": (view) => moveActiveTableCell(view, "right"),
  "table.previous": (view) => moveActiveTableCell(view, "left"),
  "table.down": (view) => moveActiveTableCell(view, "down"),
  "table.addRowBelow": (view) => insertTableRow(view, "below"),
  "table.addRowAbove": (view) => insertTableRow(view, "above"),
  "table.edgeLeft": (view) => moveActiveTableCellToEdge(view, "left"),
  "table.edgeRight": (view) => moveActiveTableCellToEdge(view, "right"),
  "table.edgeUp": (view) => moveActiveTableCellToEdge(view, "up"),
  "table.edgeDown": (view) => moveActiveTableCellToEdge(view, "down"),
  "table.clear": clearSelectedTableCells,
  "table.deleteRow": (view) => deleteTableRow(view),
  "table.addColumnLeft": (view) => insertTableColumn(view, "left"),
  "table.addColumnRight": (view) => insertTableColumn(view, "right"),
  "table.deleteColumn": deleteTableColumn,
  "table.moveColumnLeft": (view) => moveTableColumn(view, "left"),
  "table.moveColumnRight": (view) => moveTableColumn(view, "right"),
  "table.alignLeft": (view) => setTableColumnAlignment(view, "left"),
  "table.alignCenter": (view) => setTableColumnAlignment(view, "center"),
  "table.alignRight": (view) => setTableColumnAlignment(view, "right"),
  "table.merge": mergeSelectedTableCells,
  "table.split": splitMergedTableCell,
} satisfies Readonly<Record<string, Command>>;

export function createCodeMirrorMarkdownTableEditExtension(): Extension {
  return [
    markdownTableContextMenuTheme,
    ViewPlugin.fromClass(MarkdownTableContextMenuCleanupPlugin),
    ViewPlugin.fromClass(MarkdownTableCursorExitFormatPlugin),
    EditorView.domEventHandlers({
      contextmenu(event, view) {
        return openEditorContextMenu(event, view);
      },
      paste(event, view) {
        return pasteTabularText(event, view);
      },
    }),
  ];
}

class MarkdownTableCursorExitFormatPlugin {
  readonly #view: EditorView;
  #activeTableLineRange: MarkdownTableLineRange | null;
  #pendingLineRanges: readonly MarkdownTableLineRange[] = [];
  #timeoutId: number | null = null;

  constructor(view: EditorView) {
    this.#view = view;
    this.#activeTableLineRange = resolveSelectionTableLineRange(view.state);
  }

  update(update: ViewUpdate): void {
    if (!update.selectionSet) {
      return;
    }

    const currentLineRange = resolveSelectionTableLineRange(update.state);

    if (update.docChanged) {
      if (currentLineRange !== null) {
        this.#activeTableLineRange = currentLineRange;
      }
      return;
    }

    const previousLineRange = this.#activeTableLineRange;

    if (
      previousLineRange !== null
      && (currentLineRange === null || !isSameTableStartLine(previousLineRange, currentLineRange))
    ) {
      this.#schedule(previousLineRange);
    }

    this.#activeTableLineRange = currentLineRange;
  }

  destroy(): void {
    this.#clear();
  }

  #schedule(lineRange: MarkdownTableLineRange): void {
    if (!this.#pendingLineRanges.some((pendingLineRange) => isSameTableStartLine(pendingLineRange, lineRange))) {
      this.#pendingLineRanges = [...this.#pendingLineRanges, lineRange];
    }

    if (this.#timeoutId !== null) {
      return;
    }

    this.#timeoutId = window.setTimeout(() => {
      this.#timeoutId = null;
      this.#formatPending();
    }, 0);
  }

  #formatPending(): void {
    const pendingLineRanges = this.#pendingLineRanges;
    this.#pendingLineRanges = [];

    for (const lineRange of pendingLineRanges) {
      const currentLineRange = resolveSelectionTableLineRange(this.#view.state);

      if (currentLineRange !== null && isSameTableStartLine(currentLineRange, lineRange)) {
        continue;
      }

      formatTableLineRange(this.#view, lineRange);
    }
  }

  #clear(): void {
    if (this.#timeoutId === null) {
      return;
    }

    window.clearTimeout(this.#timeoutId);
    this.#timeoutId = null;
    this.#pendingLineRanges = [];
  }
}

class MarkdownTableContextMenuCleanupPlugin {
  readonly #view: EditorView;

  constructor(view: EditorView) {
    this.#view = view;
  }

  destroy(): void {
    if (activeTableContextMenu?.view === this.#view) {
      closeActiveTableContextMenu();
    }
    if (activeTableInsertDialog?.view === this.#view) {
      closeActiveTableInsertDialog();
    }
  }
}

function openEditorContextMenu(event: MouseEvent, view: EditorView): boolean {
  const position = view.posAtCoords({
    x: event.clientX,
    y: event.clientY,
  });

  if (position === null || codeContext(view.state, position)) {
    return false;
  }

  const clickedCell = getTableCellAtPosition(view.state, position);

  event.preventDefault();
  event.stopPropagation();
  view.focus();

  if (clickedCell === null) {
    view.dispatch({
      selection: EditorSelection.cursor(position),
    });
  } else if (!isCellInsideSelectedTableRange(view.state, clickedCell)) {
    view.dispatch({
      selection: EditorSelection.single(clickedCell.cell.contentFrom, clickedCell.cell.contentTo),
    });
  }

  const activeCell = clickedCell === null
    ? null
    : getTableCellAtPosition(view.state, clickedCell.cell.contentFrom) ?? clickedCell;
  closeActiveTableContextMenu();
  closeActiveTableInsertDialog();

  const menu = createEditorContextMenu(view, activeCell);
  view.dom.append(menu);
  positionTableContextMenu(menu, event.clientX, event.clientY);

  const ownerDocument = view.dom.ownerDocument;
  const ownerWindow = ownerDocument.defaultView;
  const closeOnOutsidePointer = (pointerEvent: PointerEvent) => {
    if (pointerEvent.target instanceof Node && menu.contains(pointerEvent.target)) {
      return;
    }

    closeActiveTableContextMenu();
  };
  const closeOnKeyDown = (keyboardEvent: KeyboardEvent) => {
    if (keyboardEvent.key === "Escape") {
      keyboardEvent.preventDefault();
      closeActiveTableContextMenu();
      view.focus();
    }
  };
  const closeOnLayoutChange = () => {
    closeActiveTableContextMenu();
  };

  ownerDocument.addEventListener("pointerdown", closeOnOutsidePointer, true);
  ownerDocument.addEventListener("keydown", closeOnKeyDown, true);
  view.scrollDOM.addEventListener("scroll", closeOnLayoutChange, true);
  ownerWindow?.addEventListener("resize", closeOnLayoutChange);

  activeTableContextMenu = {
    cleanup: () => {
      ownerDocument.removeEventListener("pointerdown", closeOnOutsidePointer, true);
      ownerDocument.removeEventListener("keydown", closeOnKeyDown, true);
      view.scrollDOM.removeEventListener("scroll", closeOnLayoutChange, true);
      ownerWindow?.removeEventListener("resize", closeOnLayoutChange);
    },
    element: menu,
    view,
  };

  return true;
}

function createEditorContextMenu(
  view: EditorView,
  activeCell: ActiveTableCell | null,
): HTMLDivElement {
  const ownerDocument = view.dom.ownerDocument;
  const menu = ownerDocument.createElement("div");
  menu.className = "cm-markdownTableContextMenu";
  menu.role = "menu";

  const groups: (readonly TableContextMenuItem[])[] = [];

  if (activeCell === null) {
    groups.push([{
      icon: "+",
      id: "table.insert",
    }]);
  }

  if (activeCell !== null) {
    groups.push([
      { icon: "↑", id: "table.addRowAbove" },
      { icon: "↓", id: "table.addRowBelow" },
      { icon: "−", id: "table.deleteRow", disabled: activeCell.row.kind === "header" },
      {
        disabled: activeCell.row.kind === "header" || activeCell.rowIndex <= 1,
        icon: "↑",
        id: "table.moveRowUp",
      },
      {
        disabled: activeCell.row.kind === "header" || activeCell.rowIndex >= activeCell.table.rows.length - 1,
        icon: "↓",
        id: "table.moveRowDown",
      },
    ]);
    groups.push([
      { icon: "←", id: "table.addColumnLeft" },
      { icon: "→", id: "table.addColumnRight" },
      {
        disabled: activeCell.table.columnCount <= 1,
        icon: "−",
        id: "table.deleteColumn",
      },
      {
        disabled: activeCell.columnIndex <= 0,
        icon: "←",
        id: "table.moveColumnLeft",
      },
      {
        disabled: activeCell.columnIndex >= activeCell.table.columnCount - 1,
        icon: "→",
        id: "table.moveColumnRight",
      },
    ]);
    groups.push([
      { icon: "L", id: "table.alignLeft" },
      { icon: "C", id: "table.alignCenter" },
      { icon: "R", id: "table.alignRight" },
    ]);
    groups.push([
      {
        disabled: !canMergeSelectedTableCells(view.state),
        icon: "□",
        id: "table.merge",
      },
      {
        disabled: activeCell.row.kind === "header"
          || findMergeRegionContainingCell(activeCell.table, activeCell.rowIndex, activeCell.columnIndex) === null,
        icon: "◇",
        id: "table.split",
      },
    ]);
  }

  for (const group of groups) {
    const groupElement = ownerDocument.createElement("div");
    groupElement.className = "cm-markdownTableContextMenu__group";

    for (const item of group) {
      const button = ownerDocument.createElement("button");
      button.type = "button";
      button.className = "cm-markdownTableContextMenu__item";
      button.disabled = item.disabled === true;
      button.role = "menuitem";
      const icon = ownerDocument.createElement("span");
      icon.className = "cm-markdownTableContextMenu__icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = item.icon;
      const label = ownerDocument.createElement("span");
      label.className = "cm-markdownTableContextMenu__label";
      const command = COMMANDS.find(command => command.id === item.id);
      label.textContent = command ? commandLabel(command, getUiLanguage()) : item.id;
      button.replaceChildren(icon, label);
      button.addEventListener("mousedown", (mouseEvent) => {
        mouseEvent.preventDefault();
      });
      button.addEventListener("click", (mouseEvent) => {
        mouseEvent.preventDefault();
        if (button.disabled) {
          return;
        }

        closeActiveTableContextMenu();
        view.focus();
        if (item.id === "table.insert") openTableInsertDialog(view, mouseEvent);
        else markdownTableCommands[item.id](view);
      });
      groupElement.append(button);
    }

    menu.append(groupElement);
  }

  return menu;
}

function positionTableContextMenu(menu: HTMLElement, clientX: number, clientY: number): void {
  const margin = 8;
  const ownerWindow = menu.ownerDocument.defaultView ?? window;
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const left = Math.min(clientX, ownerWindow.innerWidth - width - margin);
  const top = Math.min(clientY, ownerWindow.innerHeight - height - margin);

  menu.style.left = `${Math.max(margin, left)}px`;
  menu.style.top = `${Math.max(margin, top)}px`;
}

function closeActiveTableContextMenu(): void {
  const menu = activeTableContextMenu;

  if (menu === null) {
    return;
  }

  activeTableContextMenu = null;
  menu.cleanup();
  menu.element.remove();
}

function openTableInsertDialog(view: EditorView, anchor: TableInsertDialogAnchor): boolean {
  closeActiveTableInsertDialog();

  const ownerDocument = view.dom.ownerDocument;
  const backdrop = ownerDocument.createElement("div");
  backdrop.className = "cm-markdownTableInsertBackdrop";
  const dialogGroup = ownerDocument.createElement("div");
  dialogGroup.className = "cm-markdownTableInsertDialogGroup";
  const dialog = ownerDocument.createElement("div");
  dialog.className = "cm-markdownTableInsertDialog";
  dialog.role = "dialog";
  dialog.setAttribute("aria-modal", "true");
  const dimensionLabel = ownerDocument.createElement("div");
  dimensionLabel.className = "cm-markdownTableInsertDialog__dimensionLabel";
  dimensionLabel.setAttribute("aria-hidden", "true");
  const grid = ownerDocument.createElement("div");
  grid.className = "cm-markdownTableInsertDialog__grid";
  grid.role = "grid";
  grid.tabIndex = 0;
  const selection = ownerDocument.createElement("div");
  selection.className = "cm-markdownTableInsertDialog__selection";
  selection.setAttribute("aria-hidden", "true");
  grid.append(selection);

  let selectedRowCount = DEFAULT_INSERTED_TABLE_ROW_COUNT;
  let selectedColumnCount = DEFAULT_INSERTED_TABLE_COLUMN_COUNT;
  let visibleRowCount = INITIAL_TABLE_INSERT_GRID_ROW_COUNT;
  let visibleColumnCount = INITIAL_TABLE_INSERT_GRID_COLUMN_COUNT;

  const updateSelection = (rowCount: number, columnCount: number): void => {
    selectedRowCount = clamp(rowCount, 1, visibleRowCount);
    selectedColumnCount = clamp(columnCount, 1, visibleColumnCount);
    const label = t("表 ({rows} 行 × {columns} 列)")
      .replace("{rows}", String(selectedRowCount)).replace("{columns}", String(selectedColumnCount));

    dialog.setAttribute("aria-label", label);
    grid.setAttribute("aria-label", label);
    dimensionLabel.textContent = `${selectedRowCount}×${selectedColumnCount}`;
    selection.style.height = `${selectedRowCount * TABLE_INSERT_GRID_CELL_PITCH_PX}px`;
    selection.style.width = `${selectedColumnCount * TABLE_INSERT_GRID_CELL_PITCH_PX}px`;
  };

  const insertSelectedTable = (): void => {
    closeActiveTableInsertDialog();
    view.focus();
    insertMarkdownTable(view, selectedRowCount, selectedColumnCount);
  };

  const updateSelectionFromPointer = (event: MouseEvent): void => {
    const bounds = grid.getBoundingClientRect();
    const [row, column] = gridCell(event, bounds, TABLE_INSERT_GRID_CELL_PITCH_PX);
    updateSelection(row, column);
  };

  grid.addEventListener("pointermove", updateSelectionFromPointer);
  grid.addEventListener("click", (event) => {
    updateSelectionFromPointer(event);
    insertSelectedTable();
  });

  grid.addEventListener("keydown", (event) => {
    const cell = moveGridCell(event.key, selectedRowCount, selectedColumnCount);
    if (cell) {
      event.preventDefault();
      updateSelection(...cell);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      insertSelectedTable();
    }
  });

  updateSelection(selectedRowCount, selectedColumnCount);
  dialog.append(grid);
  dialogGroup.append(dimensionLabel, dialog);
  backdrop.append(dialogGroup);
  view.dom.append(backdrop);
  positionTableInsertDialog(dialogGroup, dialog, dimensionLabel, grid, anchor);

  const resizeObserver = new ResizeObserver((entries) => {
    const bounds = entries[0]?.contentRect;

    if (bounds === undefined) {
      return;
    }

    visibleRowCount = Math.max(1, Math.floor(bounds.height / TABLE_INSERT_GRID_CELL_PITCH_PX));
    visibleColumnCount = Math.max(1, Math.floor(bounds.width / TABLE_INSERT_GRID_CELL_PITCH_PX));
    grid.setAttribute("aria-rowcount", `${visibleRowCount}`);
    grid.setAttribute("aria-colcount", `${visibleColumnCount}`);
    updateSelection(selectedRowCount, selectedColumnCount);
  });
  resizeObserver.observe(dialog);

  const closeAndRestoreEditorFocus = (): void => {
    closeActiveTableInsertDialog();
    view.focus();
  };
  const closeOnBackdropPointer = (event: PointerEvent): void => {
    if (event.target === backdrop) {
      closeAndRestoreEditorFocus();
    }
  };
  const closeOnKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndRestoreEditorFocus();
    }
  };
  let dragPointerId: number | null = null;
  let dragPointerClientX = 0;
  let dragPointerClientY = 0;
  let dragGroupLeft = 0;
  let dragGroupTop = 0;
  const finishDimensionLabelDrag = (event: PointerEvent): void => {
    if (event.pointerId !== dragPointerId) {
      return;
    }

    dragPointerId = null;
    dimensionLabel.removeAttribute("data-dragging");
  };
  const startDimensionLabelDrag = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    dragPointerId = event.pointerId;
    dragPointerClientX = event.clientX;
    dragPointerClientY = event.clientY;
    dragGroupLeft = Number.parseFloat(dialogGroup.style.left);
    dragGroupTop = Number.parseFloat(dialogGroup.style.top);
    dimensionLabel.setAttribute("data-dragging", "true");
    dimensionLabel.setPointerCapture(event.pointerId);
  };
  const moveDimensionLabelDrag = (event: PointerEvent): void => {
    if (event.pointerId !== dragPointerId) {
      return;
    }

    event.preventDefault();
    dialogGroup.style.left = `${dragGroupLeft + event.clientX - dragPointerClientX}px`;
    dialogGroup.style.top = `${dragGroupTop + event.clientY - dragPointerClientY}px`;
  };

  backdrop.addEventListener("pointerdown", closeOnBackdropPointer);
  ownerDocument.addEventListener("keydown", closeOnKeyDown, true);
  dimensionLabel.addEventListener("pointerdown", startDimensionLabelDrag);
  dimensionLabel.addEventListener("pointermove", moveDimensionLabelDrag);
  dimensionLabel.addEventListener("pointerup", finishDimensionLabelDrag);
  dimensionLabel.addEventListener("pointercancel", finishDimensionLabelDrag);
  dimensionLabel.addEventListener("lostpointercapture", finishDimensionLabelDrag);
  activeTableInsertDialog = {
    cleanup: () => {
      resizeObserver.disconnect();
      backdrop.removeEventListener("pointerdown", closeOnBackdropPointer);
      ownerDocument.removeEventListener("keydown", closeOnKeyDown, true);
      dimensionLabel.removeEventListener("pointerdown", startDimensionLabelDrag);
      dimensionLabel.removeEventListener("pointermove", moveDimensionLabelDrag);
      dimensionLabel.removeEventListener("pointerup", finishDimensionLabelDrag);
      dimensionLabel.removeEventListener("pointercancel", finishDimensionLabelDrag);
      dimensionLabel.removeEventListener("lostpointercapture", finishDimensionLabelDrag);
    },
    element: backdrop,
    view,
  };
  grid.focus();

  return true;
}

function closeActiveTableInsertDialog(): void {
  const dialog = activeTableInsertDialog;

  if (dialog === null) {
    return;
  }

  activeTableInsertDialog = null;
  dialog.cleanup();
  dialog.element.remove();
}

function positionTableInsertDialog(
  dialogGroup: HTMLDivElement,
  dialog: HTMLDivElement,
  dimensionLabel: HTMLDivElement,
  grid: HTMLDivElement,
  anchor: TableInsertDialogAnchor,
): void {
  const ownerWindow = dialog.ownerDocument.defaultView ?? window;
  const dialogHorizontalChrome = dialog.offsetWidth - dialog.clientWidth;
  const dialogVerticalChrome = dialog.offsetHeight - dialog.clientHeight;
  const minimumDialogSize = TABLE_INSERT_GRID_CELL_PITCH_PX * 2;
  const maximumDialogWidth = Math.max(
    minimumDialogSize,
    ownerWindow.innerWidth - TABLE_INSERT_DIALOG_MARGIN_PX * 2 - dialogHorizontalChrome,
  );
  const maximumDialogHeight = Math.max(
    minimumDialogSize,
    ownerWindow.innerHeight
      - TABLE_INSERT_DIALOG_MARGIN_PX * 2
      - dimensionLabel.offsetHeight
      - TABLE_INSERT_DIMENSION_LABEL_GAP_PX
      - dialogVerticalChrome,
  );

  dialog.style.maxHeight = `${maximumDialogHeight}px`;
  dialog.style.maxWidth = `${maximumDialogWidth}px`;

  const groupBounds = dialogGroup.getBoundingClientRect();
  const gridBounds = grid.getBoundingClientRect();
  const position = resolveAnchoredDialogGroupPosition({
    anchorOffsetX: gridBounds.left - groupBounds.left + TABLE_INSERT_GRID_CELL_PITCH_PX / 2,
    anchorOffsetY: gridBounds.top - groupBounds.top + TABLE_INSERT_GRID_CELL_PITCH_PX / 2,
    anchorX: anchor.clientX,
    anchorY: anchor.clientY,
    groupHeight: groupBounds.height,
    groupWidth: groupBounds.width,
    margin: TABLE_INSERT_DIALOG_MARGIN_PX,
    viewportHeight: ownerWindow.innerHeight,
    viewportWidth: ownerWindow.innerWidth,
  });

  dialogGroup.style.left = `${position.left}px`;
  dialogGroup.style.top = `${position.top}px`;
  dialog.style.maxHeight = `${Math.max(
    minimumDialogSize,
    ownerWindow.innerHeight
      - TABLE_INSERT_DIALOG_MARGIN_PX
      - position.top
      - dimensionLabel.offsetHeight
      - TABLE_INSERT_DIMENSION_LABEL_GAP_PX
      - dialogVerticalChrome,
  )}px`;
  dialog.style.maxWidth = `${Math.max(
    minimumDialogSize,
    ownerWindow.innerWidth
      - TABLE_INSERT_DIALOG_MARGIN_PX
      - position.left
      - dialogHorizontalChrome,
  )}px`;
}

function isCellInsideSelectedTableRange(state: EditorState, activeCell: ActiveTableCell): boolean {
  const selection = getSelectedTableCells(state);

  if (selection === null || selection.table.startLineNumber !== activeCell.table.startLineNumber) {
    return false;
  }

  return activeCell.rowIndex >= selection.startRowIndex
    && activeCell.rowIndex <= selection.endRowIndex
    && activeCell.columnIndex >= selection.startColumnIndex
    && activeCell.columnIndex <= selection.endColumnIndex;
}

function getActiveTableCell(state: EditorState): ActiveTableCell | null {
  if (state.selection.ranges.length !== 1) {
    return null;
  }

  return getTableCellAtPosition(state, state.selection.main.head);
}

function resolveSelectionTableLineRange(state: EditorState): MarkdownTableLineRange | null {
  // Adding a cursor or moving onto a delimiter must not trigger exit formatting.
  const ranges = state.selection.ranges;
  const table = findMarkdownTableAtPosition(state, ranges[0].from);
  if (!table) return null;
  const last = ranges[ranges.length - 1];
  const position = Math.max(last.from, last.to - 1);
  const line = state.doc.lineAt(position).number;
  if (line !== table.separatorLineNumber && !findCellInTable(state, table, position)) return null;
  return tableLineRangeFromTable(table);
}

function tableLineRangeFromTable(table: MarkdownTable): MarkdownTableLineRange {
  return {
    endLineNumber: table.endLineNumber,
    startLineNumber: table.startLineNumber,
  };
}

function isSameTableStartLine(left: MarkdownTableLineRange, right: MarkdownTableLineRange): boolean {
  return left.startLineNumber === right.startLineNumber;
}

function getTableCellAtPosition(state: EditorState, position: number): ActiveTableCell | null {
  const table = findMarkdownTableAtPosition(state, position);

  if (table === null) {
    return null;
  }

  return findCellInTable(state, table, position);
}

function rowIndexAtLine(table: MarkdownTable, lineNumber: number): number {
  if (lineNumber === table.startLineNumber) return 0;
  if (lineNumber <= table.separatorLineNumber || lineNumber > table.endLineNumber) return -1;
  return lineNumber - table.separatorLineNumber;
}

function findCellInTable(state: EditorState, table: MarkdownTable, position: number): ActiveTableCell | null {
  const lineNumber = state.doc.lineAt(clamp(position, 0, state.doc.length)).number;
  const rowIndex = rowIndexAtLine(table, lineNumber);

  if (rowIndex === -1) {
    return null;
  }

  const row = table.rows[rowIndex];
  const fallbackCell = row.cells[row.cells.length - 1];

  for (const cell of row.cells) {
    if (position >= cell.rawFrom && position <= cell.rawTo) {
      return {
        cell,
        columnIndex: cell.columnIndex,
        row,
        rowIndex,
        table,
      };
    }
  }

  if (fallbackCell === undefined) {
    return null;
  }

  if (
    position > fallbackCell.rawTo
    && rowIndex === table.rows.length - 1
    && fallbackCell.columnIndex === table.columnCount - 1
  ) {
    return null;
  }

  if (position < row.cells[0].contentFrom) {
    const firstCell = row.cells[0];

    return firstCell === undefined
      ? null
      : { cell: firstCell, columnIndex: firstCell.columnIndex, row, rowIndex, table };
  }

  return {
    cell: fallbackCell,
    columnIndex: fallbackCell.columnIndex,
    row,
    rowIndex,
    table,
  };
}

// CodeMirror Text is immutable. Reuse one parsed table per snapshot for
// selection changes and toolbar inspection. Any edit creates a fresh key.
const activeTableByDocument = new WeakMap<Text, MarkdownTable>();

function findMarkdownTableAtPosition(state: EditorState, position: number): MarkdownTable | null {
  if (codeContext(state, position)) return null;
  const currentLineNumber = state.doc.lineAt(clamp(position, 0, state.doc.length)).number;
  const cached = activeTableByDocument.get(state.doc);
  if (cached && currentLineNumber >= cached.startLineNumber && currentLineNumber <= cached.endLineNumber) {
    return cached;
  }
  let blockStartLineNumber = currentLineNumber;

  while (blockStartLineNumber > 1 && hasTableDelimiterPipe(state.doc.line(blockStartLineNumber - 1).text)) {
    blockStartLineNumber -= 1;
  }

  let blockEndLineNumber = currentLineNumber;

  while (blockEndLineNumber < state.doc.lines && hasTableDelimiterPipe(state.doc.line(blockEndLineNumber + 1).text)) {
    blockEndLineNumber += 1;
  }

  for (
    let candidateStartLineNumber = blockStartLineNumber;
    candidateStartLineNumber < blockEndLineNumber;
    candidateStartLineNumber += 1
  ) {
    const separatorLineNumber = candidateStartLineNumber + 1;

    if (!isMarkdownTableSeparatorLine(state.doc.line(separatorLineNumber).text)) {
      continue;
    }

    const tableEndLineNumber = collectTableEndLineNumber(state.doc, candidateStartLineNumber);

    if (currentLineNumber < candidateStartLineNumber || currentLineNumber > tableEndLineNumber) {
      continue;
    }

    const table = parseMarkdownTable(state.doc, candidateStartLineNumber, tableEndLineNumber);
    if (table) activeTableByDocument.set(state.doc, table);
    return table;
  }

  return null;
}

function collectTableEndLineNumber(doc: Text, startLineNumber: number): number {
  let lineNumber = startLineNumber + 2;

  while (lineNumber <= doc.lines && hasTableDelimiterPipe(doc.line(lineNumber).text)) {
    lineNumber += 1;
  }

  return lineNumber - 1;
}

function parseMarkdownTable(doc: Text, startLineNumber: number, endLineNumber: number): MarkdownTable | null {
  const headerLine = doc.line(startLineNumber);
  const separatorLine = doc.line(startLineNumber + 1);
  const headerCells = splitTableRowCells(headerLine.text, headerLine.from);
  const separatorCells = splitTableRowCells(separatorLine.text, separatorLine.from);
  const columnCount = Math.max(headerCells.length, separatorCells.length);

  if (columnCount === 0 || !separatorCells.every((cell) => isMarkdownTableSeparatorCell(cell.text))) {
    return null;
  }

  const rows: MarkdownTableRow[] = [
    {
      cells: normalizeRowCells(headerCells, columnCount),
      kind: "header",
      lineNumber: startLineNumber,
    },
  ];

  for (let lineNumber = startLineNumber + 2; lineNumber <= endLineNumber; lineNumber += 1) {
    const line = doc.line(lineNumber);
    rows.push({
      cells: normalizeRowCells(splitTableRowCells(line.text, line.from), columnCount),
      kind: "body",
      lineNumber,
    });
  }

  return {
    alignments: normalizeAlignments(separatorCells.map((cell) => parseAlignmentCell(cell.text)), columnCount),
    columnCount,
    endLineNumber,
    rows,
    separatorCells,
    separatorLineNumber: startLineNumber + 1,
    startLineNumber,
  };
}

function normalizeRowCells(cells: readonly MarkdownTableCell[], columnCount: number): readonly MarkdownTableCell[] {
  if (cells.length >= columnCount) {
    return cells.slice(0, columnCount);
  }

  const nextCells = [...cells];
  const lastCell = cells[cells.length - 1];
  const fallbackPosition = lastCell?.contentTo ?? 0;

  for (let columnIndex = cells.length; columnIndex < columnCount; columnIndex += 1) {
    nextCells.push({
      columnIndex,
      contentFrom: fallbackPosition,
      contentTo: fallbackPosition,
      rawFrom: fallbackPosition,
      rawTo: fallbackPosition,
      text: "",
    });
  }

  return nextCells;
}

function normalizeAlignments(alignments: readonly TableAlignment[], columnCount: number): readonly TableAlignment[] {
  return Array.from({ length: columnCount }, (_value, index) => alignments[index] ?? "default");
}

function splitTableRowCells(lineText: string, lineFrom: number): readonly MarkdownTableCell[] {
  const pipeOffsets = collectTablePipeOffsets(lineText);

  if (pipeOffsets.length === 0) {
    return [];
  }

  const cells: MarkdownTableCell[] = [];
  const hasLeadingPipe = !lineText.slice(0, pipeOffsets[0]).trim();
  const hasTrailingPipe = !lineText.slice(pipeOffsets[pipeOffsets.length - 1] + 1).trim();
  let contentStart = hasLeadingPipe ? pipeOffsets[0] + 1 : 0;
  let columnIndex = 0;

  for (const pipeOffset of pipeOffsets) {
    if (hasLeadingPipe && pipeOffset === pipeOffsets[0]) {
      continue;
    }

    cells.push(createTableCell(lineText, lineFrom, columnIndex, contentStart, pipeOffset));
    columnIndex += 1;
    contentStart = pipeOffset + 1;
  }

  if (!hasTrailingPipe) {
    cells.push(createTableCell(lineText, lineFrom, columnIndex, contentStart, lineText.length));
  }

  return cells;
}

function createTableCell(
  lineText: string,
  lineFrom: number,
  columnIndex: number,
  rawStart: number,
  rawEnd: number,
): MarkdownTableCell {
  let contentStart = rawStart;
  let contentEnd = rawEnd;

  while (contentStart < contentEnd && isHorizontalWhitespace(lineText[contentStart])) {
    contentStart += 1;
  }

  while (contentEnd > contentStart && isHorizontalWhitespace(lineText[contentEnd - 1])) {
    contentEnd -= 1;
  }

  const isEmptyCell = contentStart >= contentEnd;
  const resolvedContentStart = isEmptyCell ? rawStart : contentStart;
  const resolvedContentEnd = isEmptyCell ? rawStart : contentEnd;

  return {
    columnIndex,
    contentFrom: lineFrom + resolvedContentStart,
    contentTo: lineFrom + resolvedContentEnd,
    rawFrom: lineFrom + rawStart,
    rawTo: lineFrom + rawEnd,
    text: lineText.slice(contentStart, contentEnd),
  };
}

function collectTablePipeOffsets(lineText: string): readonly number[] {
  const pipeOffsets: number[] = [];
  let codeSpanTicks: number | null = null;

  for (let offset = 0; offset < lineText.length;) {
    const character = lineText[offset];

    if (character === "\\") {
      offset += readCodePoint(lineText, offset).length;
      if (offset < lineText.length) {
        offset += readCodePoint(lineText, offset).length;
      }
      continue;
    }

    if (character === "`") {
      const tickCount = countConsecutiveCharacters(lineText, offset, "`");

      if (codeSpanTicks === null) {
        codeSpanTicks = tickCount;
      } else if (tickCount === codeSpanTicks) {
        codeSpanTicks = null;
      }

      offset += tickCount;
      continue;
    }

    if (character === "|" && codeSpanTicks === null) {
      pipeOffsets.push(offset);
    }

    offset += readCodePoint(lineText, offset).length;
  }

  return pipeOffsets;
}

function hasTableDelimiterPipe(lineText: string): boolean {
  return collectTablePipeOffsets(lineText).length > 0;
}

function isMarkdownTableSeparatorLine(lineText: string): boolean {
  const cells = splitTableRowCells(lineText, 0);

  return cells.length > 0 && cells.every((cell) => isMarkdownTableSeparatorCell(cell.text));
}

function isMarkdownTableSeparatorCell(cellText: string): boolean {
  return /^:?-+:?$/u.test(cellText.trim());
}

function parseAlignmentCell(cellText: string): TableAlignment {
  const trimmed = cellText.trim();
  const left = trimmed.startsWith(":");
  const right = trimmed.endsWith(":");

  if (left && right) {
    return "center";
  }

  if (left) {
    return "left";
  }

  if (right) {
    return "right";
  }

  return "default";
}

function matrixFromTable(table: MarkdownTable): string[][] {
  return table.rows.map((row) => row.cells.map((cell) => cell.text));
}

function buildTableLines(cells: readonly (readonly string[])[], alignments: readonly TableAlignment[]): readonly string[] {
  const columnCount = Math.max(1, alignments.length, ...cells.map((row) => row.length));
  const normalizedRows = cells.map((row) => Array.from({ length: columnCount }, (_value, index) => row[index] ?? ""));

  return [
    formatTableRow(normalizedRows[0] ?? Array.from({ length: columnCount }, () => "")),
    formatSeparatorRow(normalizeAlignments(alignments, columnCount)),
    ...normalizedRows.slice(1).map(formatTableRow),
  ];
}

function formatTableRow(cells: readonly string[]): string {
  return `| ${cells.join(" | ")} |`;
}

function formatSeparatorRow(alignments: readonly TableAlignment[]): string {
  return formatTableRow(alignments.map(formatAlignmentCell));
}

function formatAlignmentCell(alignment: TableAlignment): string {
  switch (alignment) {
    case "left":
      return ":---";
    case "center":
      return ":---:";
    case "right":
      return "---:";
    case "default":
      return "---";
  }
}

function replaceTable(
  view: EditorView,
  table: MarkdownTable,
  cells: readonly (readonly string[])[],
  alignments: readonly TableAlignment[],
  targetRowIndex: number,
  targetColumnIndex: number,
  columns?: readonly (number | null)[],
): boolean {
  if (view.state.readOnly) return false;
  const startLine = view.state.doc.line(table.startLineNumber);
  const endLine = view.state.doc.line(table.endLineNumber);
  const lines = buildTableLines(cells, alignments);
  const source = view.state.doc.toString();
  // Both changes refer to the original document. Rust resolves the direct
  // ratio, leaving inherited layout settings and shared definitions alone.
  const ratio = columns && editKmarkFormat({
    markdown: source,
    ranges: [{ anchor: startLine.from, head: startLine.from }],
    mainIndex: 0,
    action: "tableColumns",
    columns,
  });
  if (ratio?.error) return false;
  const replacedSource = `${source.slice(0, startLine.from)}${lines.join("\n")}${source.slice(endLine.to)}`;
  const result = formatMarkdownTablesInLineRanges(replacedSource, [{
    endLine: table.startLineNumber + lines.length - 1,
    startLine: table.startLineNumber,
  }]);
  const changes = [...(ratio?.changes ?? []), ...resolveMarkdownTableFormatTextChanges(source, result.text)];

  if (changes.length > 0) {
    view.dispatch({
      changes,
      annotations: isolateHistory.of("full"),
    });
  }

  selectTableCell(view, table.startLineNumber + targetRowIndex + (targetRowIndex === 0 ? 0 : 1), targetColumnIndex);
  return true;
}

function selectTableCell(view: EditorView, sourceLineNumber: number, columnIndex: number): void {
  const line = view.state.doc.line(Math.min(view.state.doc.lines, Math.max(1, sourceLineNumber)));
  const activeCell = getTableCellAtPosition(view.state, line.from);
  const table = activeCell?.table ?? findMarkdownTableAtPosition(view.state, line.from);
  const row = table?.rows.find((candidate) => candidate.lineNumber === line.number);
  const cell = row?.cells[Math.min(Math.max(0, columnIndex), row.cells.length - 1)];

  if (cell === undefined) {
    return;
  }

  const selection = EditorSelection.single(cell.contentFrom, cell.contentTo);

  view.dispatch({
    effects: EditorView.scrollIntoView(cell.contentFrom, { y: "center" }),
    selection,
  });
}

function insertMarkdownTable(view: EditorView, rowCount: number, columnCount: number): boolean {
  const position = view.state.selection.main.head;
  const line = view.state.doc.lineAt(position);
  const insertsInsideBlankLine = line.text.trim().length === 0;
  const from = insertsInsideBlankLine ? line.from : line.to;
  const to = insertsInsideBlankLine ? line.to : line.to;
  const label = t("列");
  const table = buildInsertedMarkdownTable(rowCount, columnCount, label);
  const insert = insertsInsideBlankLine
    ? table
    : `\n\n${table}${line.to < view.state.doc.length ? "\n" : ""}`;
  const tableStartLineNumber = insertsInsideBlankLine ? line.number : line.number + 2;
  const tableEndLineNumber = tableStartLineNumber + table.split("\n").length - 1;
  const source = view.state.doc.toString();
  const insertedSource = `${source.slice(0, from)}${insert}${source.slice(to)}`;
  const result = formatMarkdownTablesInLineRanges(insertedSource, [{
    endLine: tableEndLineNumber,
    startLine: tableStartLineNumber,
  }]);
  const changes = resolveMarkdownTableFormatTextChanges(source, result.text);

  if (changes.length > 0) {
    view.dispatch({
      changes: [...changes],
      annotations: [
        isolateHistory.of("full"),
        tableFormatApplied.of({ kind: "insert", block: { kind: "table", rows: rowCount, columns: columnCount, label }, values: {} }),
      ],
    });
  }
  selectTableCell(view, tableStartLineNumber + (rowCount > 1 ? 2 : 0), 0);

  return true;
}

function moveActiveTableCell(view: EditorView, direction: "left" | "right" | "down"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null) {
    return false;
  }

  if (
    direction === "down"
    && activeCell.row.kind === "body"
    && activeCell.rowIndex === activeCell.table.rows.length - 1
    && activeCell.columnIndex === activeCell.table.columnCount - 1
  ) {
    return true;
  }

  let rowIndex = activeCell.rowIndex;
  let columnIndex = activeCell.columnIndex;

  if (direction === "right") {
    columnIndex += 1;
    if (columnIndex >= activeCell.table.columnCount) {
      columnIndex = 0;
      rowIndex = Math.min(activeCell.table.rows.length - 1, rowIndex + 1);
    }
  } else if (direction === "left") {
    columnIndex -= 1;
    if (columnIndex < 0) {
      rowIndex = Math.max(0, rowIndex - 1);
      columnIndex = activeCell.table.columnCount - 1;
    }
  } else {
    rowIndex = Math.min(activeCell.table.rows.length - 1, rowIndex + 1);
  }

  return formatTableAndSelectCell(view, activeCell.table, rowIndex, columnIndex);
}

function moveActiveTableCellToEdge(view: EditorView, direction: "left" | "right" | "up" | "down"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null) {
    return false;
  }

  const rowIndex = direction === "up"
    ? 0
    : direction === "down"
      ? activeCell.table.rows.length - 1
      : activeCell.rowIndex;
  const columnIndex = direction === "left"
    ? 0
    : direction === "right"
      ? activeCell.table.columnCount - 1
      : activeCell.columnIndex;

  return formatTableAndSelectCell(view, activeCell.table, rowIndex, columnIndex);
}

function formatTableLineRange(view: EditorView, lineRange: MarkdownTableLineRange): boolean {
  if (view.state.doc.length === 0) {
    return false;
  }

  const startLine = Math.min(view.state.doc.lines, Math.max(1, lineRange.startLineNumber));
  const endLine = Math.min(view.state.doc.lines, Math.max(startLine, lineRange.endLineNumber));
  const source = view.state.doc.toString();
  const result = formatMarkdownTablesInLineRanges(source, [{
    endLine,
    startLine,
  }]);

  if (result.text === source) {
    return false;
  }

  const changes = resolveMarkdownTableFormatTextChanges(source, result.text);

  if (changes.length === 0) {
    return false;
  }

  view.dispatch({
    annotations: Transaction.addToHistory.of(false),
    changes: [...changes],
  });
  return true;
}

function formatTableAndSelectCell(
  view: EditorView,
  table: MarkdownTable,
  rowIndex: number,
  columnIndex: number,
): boolean {
  const source = view.state.doc.toString();
  const result = formatMarkdownTablesInLineRanges(source, [{
    endLine: table.endLineNumber,
    startLine: table.startLineNumber,
  }]);

  if (result.text !== source) {
    const changes = resolveMarkdownTableFormatTextChanges(source, result.text);

    if (changes.length > 0) {
      view.dispatch({
        annotations: Transaction.addToHistory.of(false),
        changes: [...changes],
      });
    }
  }

  selectTableCell(view, tableRowIndexToLineNumber(table.startLineNumber, rowIndex), columnIndex);
  return true;
}

function tableRowIndexToLineNumber(tableStartLineNumber: number, rowIndex: number): number {
  return tableStartLineNumber + rowIndex + (rowIndex === 0 ? 0 : 1);
}

function insertTableRow(view: EditorView, position: "above" | "below"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null) {
    return false;
  }

  const cells = matrixFromTable(activeCell.table);
  const newRow = Array.from({ length: activeCell.table.columnCount }, () => "");
  const insertIndex = position === "above"
    ? Math.max(1, activeCell.rowIndex)
    : Math.max(1, activeCell.rowIndex + 1);

  cells.splice(insertIndex, 0, newRow);
  return replaceTable(view, activeCell.table, cells, activeCell.table.alignments, insertIndex, activeCell.columnIndex);
}

function deleteTableRow(view: EditorView): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null || activeCell.row.kind === "header") {
    return false;
  }

  const cells = matrixFromTable(activeCell.table);

  cells.splice(activeCell.rowIndex, 1);

  if (cells.length === 1) {
    cells.push(Array.from({ length: activeCell.table.columnCount }, () => ""));
  }

  const targetRowIndex = Math.min(activeCell.rowIndex, cells.length - 1);

  return replaceTable(view, activeCell.table, cells, activeCell.table.alignments, targetRowIndex, activeCell.columnIndex);
}

function moveTableRow(view: EditorView, direction: "up" | "down"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null || activeCell.row.kind === "header") {
    return false;
  }

  const targetRowIndex = direction === "up" ? activeCell.rowIndex - 1 : activeCell.rowIndex + 1;

  if (targetRowIndex < 1 || targetRowIndex >= activeCell.table.rows.length) {
    return false;
  }

  const cells = matrixFromTable(activeCell.table);
  const movingRow = cells[activeCell.rowIndex];
  const targetRow = cells[targetRowIndex];

  cells[activeCell.rowIndex] = targetRow;
  cells[targetRowIndex] = movingRow;

  return replaceTable(view, activeCell.table, cells, activeCell.table.alignments, targetRowIndex, activeCell.columnIndex);
}

/** One permutation keeps cells, Markdown alignment and kMark widths in lockstep. */
function replaceTableColumns(
  view: EditorView,
  { table, rowIndex }: ActiveTableCell,
  columns: readonly (number | null)[],
  target: number,
): boolean {
  const cells = table.rows.map(row => columns.map(i => i === null ? "" : row.cells[i].text));
  const alignments = columns.map(i => i === null ? "default" : table.alignments[i]);
  return replaceTable(view, table, cells, alignments, rowIndex, target, columns);
}

function insertTableColumn(view: EditorView, position: "left" | "right"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null) {
    return false;
  }

  const insertIndex = position === "left" ? activeCell.columnIndex : activeCell.columnIndex + 1;
  const columns: (number | null)[] = activeCell.table.alignments.map((_, index) => index);
  columns.splice(insertIndex, 0, null);
  return replaceTableColumns(view, activeCell, columns, insertIndex);
}

function deleteTableColumn(view: EditorView): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null || activeCell.table.columnCount <= 1) {
    return false;
  }

  const targetColumnIndex = Math.min(activeCell.columnIndex, activeCell.table.columnCount - 2);
  const columns = activeCell.table.alignments.map((_, index) => index).filter(index => index !== activeCell.columnIndex);

  return replaceTableColumns(view, activeCell, columns, targetColumnIndex);
}

function moveTableColumn(view: EditorView, direction: "left" | "right"): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null) {
    return false;
  }

  const targetColumnIndex = direction === "left" ? activeCell.columnIndex - 1 : activeCell.columnIndex + 1;

  if (targetColumnIndex < 0 || targetColumnIndex >= activeCell.table.columnCount) {
    return false;
  }

  const columns = swapArrayItems(activeCell.table.alignments.map((_, index) => index), activeCell.columnIndex, targetColumnIndex);

  return replaceTableColumns(view, activeCell, columns, targetColumnIndex);
}

/** Match rectangular cell selections and deduplicate columns across cursors. */
function selectedColumnMarkers(state: EditorState): readonly MarkdownTableCell[] {
  const markers = new Map<number, MarkdownTableCell>();
  for (const range of state.selection.ranges) {
    const table = findMarkdownTableAtPosition(state, range.from);
    const last = Math.max(range.from, range.to - 1);
    if (!table || state.doc.lineAt(last).number > table.endLineNumber) return [];
    const columnAt = (position: number) => {
      const row = rowIndexAtLine(table, state.doc.lineAt(position).number);
      const cells = row < 0 ? table.separatorCells : table.rows[row].cells;
      return cells.find(cell => position <= cell.rawTo)?.columnIndex ?? table.columnCount - 1;
    };
    const start = columnAt(range.from);
    const end = columnAt(last);
    for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
      const marker = table.separatorCells[i];
      if (!marker) return [];
      markers.set(marker.contentFrom, marker);
    }
  }
  return [...markers.values()].sort((a, b) => a.contentFrom - b.contentFrom);
}

export function inspectTableColumnAlignment(state: EditorState, fallback?: string | null) {
  const values = selectedColumnMarkers(state).map(cell => {
    const alignment = parseAlignmentCell(cell.text);
    return alignment === "default" ? fallback ?? "left" : alignment;
  });
  if (!values.length) return undefined;
  const mixed = values.some(value => value !== values[0]);
  return { value: mixed ? null : values[0], mixed };
}

export const TABLE_ALIGNMENT_EVENT = "input.format.tableAlignment";

/** Touch only the delimiter row. CodeMirror maps all original ranges through the edit. */
export function setTableColumnAlignment(view: EditorView, alignment: TableAlignment): boolean {
  if (view.state.readOnly) return false;
  const markers = selectedColumnMarkers(view.state);
  if (!markers.length) return false;
  const pattern = formatAlignmentCell(alignment);
  const changes = [];
  for (const cell of markers) {
    if (cell.text.startsWith(":") !== pattern.startsWith(":")) {
      const from = cell.contentFrom;
      changes.push(pattern.startsWith(":") ? { from, insert: ":" } : { from, to: from + 1 });
    }
    if (cell.text.endsWith(":") !== pattern.endsWith(":")) {
      const to = cell.contentTo;
      changes.push(pattern.endsWith(":") ? { from: to, insert: ":" } : { from: to - 1, to });
    }
  }
  if (changes.length) view.dispatch({
    changes, userEvent: TABLE_ALIGNMENT_EVENT,
    annotations: alignment === "default" ? isolateHistory.of("full")
      : [isolateHistory.of("full"), tableFormatApplied.of({ kind: "column", alignment })],
  });
  return true;
}

function clearSelectedTableCells(view: EditorView): boolean {
  const selection = getSelectedTableCells(view.state) ?? selectedRangeFromActiveCell(view.state);

  if (selection === null) {
    return false;
  }

  const cells = matrixFromTable(selection.table);

  for (let rowIndex = selection.startRowIndex; rowIndex <= selection.endRowIndex; rowIndex += 1) {
    for (let columnIndex = selection.startColumnIndex; columnIndex <= selection.endColumnIndex; columnIndex += 1) {
      cells[rowIndex][columnIndex] = "";
    }
  }

  return replaceTable(
    view,
    selection.table,
    cells,
    selection.table.alignments,
    selection.startRowIndex,
    selection.startColumnIndex,
  );
}

function mergeSelectedTableCells(view: EditorView): boolean {
  const selection = getSelectedTableCells(view.state);

  if (selection === null || !canMergeTableCellSelection(selection)) {
    return false;
  }

  const cells = matrixFromTable(selection.table);

  for (let rowIndex = selection.startRowIndex; rowIndex <= selection.endRowIndex; rowIndex += 1) {
    for (let columnIndex = selection.startColumnIndex; columnIndex <= selection.endColumnIndex; columnIndex += 1) {
      if (rowIndex === selection.startRowIndex && columnIndex === selection.startColumnIndex) {
        continue;
      }

      cells[rowIndex][columnIndex] = columnIndex === selection.startColumnIndex ? "^" : "<";
    }
  }

  return replaceTable(
    view,
    selection.table,
    cells,
    selection.table.alignments,
    selection.startRowIndex,
    selection.startColumnIndex,
  );
}

function canMergeSelectedTableCells(state: EditorState): boolean {
  const selection = getSelectedTableCells(state);

  return selection !== null && canMergeTableCellSelection(selection);
}

function canMergeTableCellSelection(selection: TableCellSelection): boolean {
  if (selection.startRowIndex === 0) {
    return false;
  }

  if (selection.startRowIndex === selection.endRowIndex && selection.startColumnIndex === selection.endColumnIndex) {
    return false;
  }

  const cells = matrixFromTable(selection.table);

  for (let rowIndex = selection.startRowIndex; rowIndex <= selection.endRowIndex; rowIndex += 1) {
    for (let columnIndex = selection.startColumnIndex; columnIndex <= selection.endColumnIndex; columnIndex += 1) {
      if (rowIndex === selection.startRowIndex && columnIndex === selection.startColumnIndex) {
        continue;
      }

      const trimmed = cells[rowIndex][columnIndex].trim();
      if (trimmed !== "" && trimmed !== "<" && trimmed !== "^") {
        return false;
      }
    }
  }

  return true;
}

function splitMergedTableCell(view: EditorView): boolean {
  const activeCell = getActiveTableCell(view.state);

  if (activeCell === null || activeCell.row.kind === "header") {
    return false;
  }

  const region = findMergeRegionContainingCell(activeCell.table, activeCell.rowIndex, activeCell.columnIndex);

  if (region === null) {
    return false;
  }

  const cells = matrixFromTable(activeCell.table);

  for (let rowIndex = region.startRowIndex; rowIndex <= region.endRowIndex; rowIndex += 1) {
    for (let columnIndex = region.startColumnIndex; columnIndex <= region.endColumnIndex; columnIndex += 1) {
      if (rowIndex === region.startRowIndex && columnIndex === region.startColumnIndex) {
        continue;
      }

      cells[rowIndex][columnIndex] = "";
    }
  }

  return replaceTable(
    view,
    activeCell.table,
    cells,
    activeCell.table.alignments,
    region.startRowIndex,
    region.startColumnIndex,
  );
}

function getSelectedTableCells(state: EditorState): TableCellSelection | null {
  if (state.selection.ranges.length !== 1 || state.selection.main.empty) {
    return null;
  }

  const range = state.selection.main;
  const anchorCell = getTableCellAtPosition(state, range.from);
  const headCell = getTableCellAtPosition(state, Math.max(range.from, range.to - 1));

  if (anchorCell === null || headCell === null || anchorCell.table.startLineNumber !== headCell.table.startLineNumber) {
    return null;
  }

  return {
    endColumnIndex: Math.max(anchorCell.columnIndex, headCell.columnIndex),
    endRowIndex: Math.max(anchorCell.rowIndex, headCell.rowIndex),
    startColumnIndex: Math.min(anchorCell.columnIndex, headCell.columnIndex),
    startRowIndex: Math.min(anchorCell.rowIndex, headCell.rowIndex),
    table: anchorCell.table,
  };
}

function selectedRangeFromActiveCell(state: EditorState): TableCellSelection | null {
  const activeCell = getActiveTableCell(state);

  if (activeCell === null) {
    return null;
  }

  return {
    endColumnIndex: activeCell.columnIndex,
    endRowIndex: activeCell.rowIndex,
    startColumnIndex: activeCell.columnIndex,
    startRowIndex: activeCell.rowIndex,
    table: activeCell.table,
  };
}

function findMergeRegionContainingCell(
  table: MarkdownTable,
  rowIndex: number,
  columnIndex: number,
): TableCellSelection | null {
  for (let candidateRowIndex = rowIndex; candidateRowIndex >= 1; candidateRowIndex -= 1) {
    for (let candidateColumnIndex = columnIndex; candidateColumnIndex >= 0; candidateColumnIndex -= 1) {
      const region = findMergeRegionFromRoot(table, candidateRowIndex, candidateColumnIndex);

      if (
        region !== null
        && rowIndex >= region.startRowIndex
        && rowIndex <= region.endRowIndex
        && columnIndex >= region.startColumnIndex
        && columnIndex <= region.endColumnIndex
      ) {
        return region;
      }
    }
  }

  return null;
}

function findMergeRegionFromRoot(table: MarkdownTable, rowIndex: number, columnIndex: number): TableCellSelection | null {
  const rootCell = table.rows[rowIndex]?.cells[columnIndex];

  if (rootCell === undefined || isMergeMarker(rootCell.text)) {
    return null;
  }

  let endColumnIndex = columnIndex;
  while (table.rows[rowIndex]?.cells[endColumnIndex + 1]?.text.trim() === "<") {
    endColumnIndex += 1;
  }

  let endRowIndex = rowIndex;
  while (endRowIndex + 1 < table.rows.length && table.rows[endRowIndex + 1]?.cells[columnIndex]?.text.trim() === "^") {
    let rectangular = true;

    for (let scanColumnIndex = columnIndex + 1; scanColumnIndex <= endColumnIndex; scanColumnIndex += 1) {
      if (table.rows[endRowIndex + 1]?.cells[scanColumnIndex]?.text.trim() !== "<") {
        rectangular = false;
        break;
      }
    }

    if (!rectangular) {
      break;
    }

    endRowIndex += 1;
  }

  if (endRowIndex === rowIndex && endColumnIndex === columnIndex) {
    return null;
  }

  return {
    endColumnIndex,
    endRowIndex,
    startColumnIndex: columnIndex,
    startRowIndex: rowIndex,
    table,
  };
}

function pasteTabularText(event: ClipboardEvent, view: EditorView): boolean {
  const activeCell = getActiveTableCell(view.state);
  const clipboardText = event.clipboardData?.getData("text/plain") ?? "";

  if (activeCell === null || !isTabularText(clipboardText)) {
    return false;
  }

  const pastedCells = clipboardText.includes("\t")
    ? parseTsv(clipboardText)
    : parseCsv(clipboardText);

  if (pastedCells.length === 0 || pastedCells.every((row) => row.length === 0)) {
    return false;
  }

  const cells = matrixFromTable(activeCell.table).map((row) => [...row]);
  const requiredRowCount = activeCell.rowIndex + pastedCells.length;
  const requiredColumnCount = activeCell.columnIndex + Math.max(...pastedCells.map((row) => row.length));

  while (cells.length < requiredRowCount) {
    cells.push(Array.from({ length: activeCell.table.columnCount }, () => ""));
  }

  for (const row of cells) {
    while (row.length < requiredColumnCount) {
      row.push("");
    }
  }

  const alignments = [...activeCell.table.alignments];
  while (alignments.length < requiredColumnCount) {
    alignments.push("default");
  }

  for (let rowOffset = 0; rowOffset < pastedCells.length; rowOffset += 1) {
    for (let columnOffset = 0; columnOffset < pastedCells[rowOffset].length; columnOffset += 1) {
      cells[activeCell.rowIndex + rowOffset][activeCell.columnIndex + columnOffset] = pastedCells[rowOffset][columnOffset];
    }
  }

  event.preventDefault();
  return replaceTable(
    view,
    activeCell.table,
    cells,
    alignments,
    activeCell.rowIndex + pastedCells.length - 1,
    activeCell.columnIndex + pastedCells[pastedCells.length - 1].length - 1,
    requiredColumnCount > activeCell.table.columnCount
      ? alignments.map((_, index) => index < activeCell.table.columnCount ? index : null) : undefined,
  );
}

function isTabularText(text: string): boolean {
  const trimmed = text.trimEnd();

  return trimmed.includes("\t") || (trimmed.includes("\n") && trimmed.includes(","));
}

function parseTsv(text: string): readonly string[][] {
  return text.trimEnd().split(/\r?\n/u).map((line) => line.split("\t"));
}

function parseCsv(text: string): readonly string[][] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;

  for (let offset = 0; offset < text.length; offset += 1) {
    const character = text[offset];

    if (quoted) {
      if (character === "\"" && text[offset + 1] === "\"") {
        field += "\"";
        offset += 1;
        continue;
      }

      if (character === "\"") {
        quoted = false;
        continue;
      }

      field += character;
      continue;
    }

    if (character === "\"") {
      quoted = true;
      continue;
    }

    if (character === ",") {
      rows[rows.length - 1].push(field);
      field = "";
      continue;
    }

    if (character === "\n") {
      rows[rows.length - 1].push(field);
      rows.push([]);
      field = "";
      continue;
    }

    if (character !== "\r") {
      field += character;
    }
  }

  rows[rows.length - 1].push(field);

  return rows.filter((row) => row.length > 1 || row[0] !== "");
}

function isMergeMarker(text: string): boolean {
  const trimmed = text.trim();

  return trimmed === "<" || trimmed === "^";
}

function swapArrayItems<T>(items: readonly T[], leftIndex: number, rightIndex: number): T[] {
  const nextItems = [...items];
  const leftItem = nextItems[leftIndex];

  nextItems[leftIndex] = nextItems[rightIndex];
  nextItems[rightIndex] = leftItem;

  return nextItems;
}

function isHorizontalWhitespace(character: string | undefined): boolean {
  return character === " " || character === "\t";
}

function countConsecutiveCharacters(text: string, offset: number, target: string): number {
  let count = 0;

  while (text[offset + count] === target) {
    count += 1;
  }

  return count;
}

function readCodePoint(text: string, offset: number): string {
  const codePoint = text.codePointAt(offset);

  if (codePoint === undefined) {
    return "";
  }

  return String.fromCodePoint(codePoint);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

const markdownTableContextMenuTheme = EditorView.theme({
  ".cm-markdownTableContextMenu": {
    backgroundColor: "var(--surface-muted)",
    border: "1px solid var(--border)",
    borderRadius: "6px",
    boxShadow: "0 10px 28px rgb(0 0 0 / 22%)",
    color: "var(--text)",
    minWidth: "176px",
    padding: "4px",
    position: "fixed",
    zIndex: "60",
  },
  ".cm-markdownTableContextMenu__group": {
    borderBottom: "1px solid var(--border)",
    padding: "3px 0",
  },
  ".cm-markdownTableContextMenu__group:last-child": {
    borderBottom: "none",
  },
  ".cm-markdownTableContextMenu__item": {
    backgroundColor: "transparent",
    border: "none",
    borderRadius: "4px",
    color: "var(--text)",
    cursor: "pointer",
    display: "grid",
    font: "inherit",
    gap: "8px",
    gridTemplateColumns: "18px minmax(0, 1fr)",
    alignItems: "center",
    padding: "6px 10px",
    textAlign: "left",
    width: "100%",
  },
  ".cm-markdownTableContextMenu__icon": {
    color: "var(--text-soft)",
    fontSize: "0.9em",
    fontWeight: "700",
    lineHeight: "1",
    textAlign: "center",
  },
  ".cm-markdownTableContextMenu__label": {
    minWidth: "0",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  ".cm-markdownTableContextMenu__item:hover, .cm-markdownTableContextMenu__item:focus-visible": {
    backgroundColor: "color-mix(in srgb, var(--focus) 16%, transparent)",
    outline: "none",
  },
  ".cm-markdownTableContextMenu__item:disabled": {
    color: "var(--text-soft)",
    cursor: "default",
    opacity: "0.55",
  },
  ".cm-markdownTableContextMenu__item:disabled:hover": {
    backgroundColor: "transparent",
  },
  ".cm-markdownTableInsertBackdrop": {
    backgroundColor: "rgb(0 0 0 / 28%)",
    inset: "0",
    position: "fixed",
    zIndex: "70",
  },
  ".cm-markdownTableInsertDialogGroup": {
    alignItems: "flex-start",
    display: "flex",
    flexDirection: "column",
    gap: `${TABLE_INSERT_DIMENSION_LABEL_GAP_PX}px`,
    position: "absolute",
  },
  ".cm-markdownTableInsertDialog": {
    backgroundColor: "var(--surface-muted)",
    border: "1px solid var(--border)",
    borderRadius: "3px",
    boxShadow: "0 14px 36px rgb(0 0 0 / 30%)",
    color: "var(--text)",
    minHeight: `${TABLE_INSERT_GRID_CELL_PITCH_PX * 2}px`,
    minWidth: `${TABLE_INSERT_GRID_CELL_PITCH_PX * 2}px`,
    overflow: "hidden",
    position: "relative",
    resize: "both",
    height: `${INITIAL_TABLE_INSERT_GRID_ROW_COUNT * TABLE_INSERT_GRID_CELL_PITCH_PX}px`,
    width: `${INITIAL_TABLE_INSERT_GRID_COLUMN_COUNT * TABLE_INSERT_GRID_CELL_PITCH_PX}px`,
  },
  ".cm-markdownTableInsertDialog__grid": {
    backgroundColor: "var(--surface)",
    backgroundImage: [
      "linear-gradient(to right, var(--border) 1px, transparent 1px)",
      "linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
    ].join(", "),
    backgroundSize: `${TABLE_INSERT_GRID_CELL_PITCH_PX}px ${TABLE_INSERT_GRID_CELL_PITCH_PX}px`,
    cursor: "pointer",
    height: "100%",
    outline: "none",
    overflow: "hidden",
    position: "relative",
    width: "100%",
  },
  ".cm-markdownTableInsertDialog__dimensionLabel": {
    color: "var(--text)",
    fontFamily: "var(--app-font-family)",
    fontSize: "calc(var(--app-font-size) + var(--app-font-size) + var(--app-font-size))",
    fontWeight: "700",
    lineHeight: "1",
    cursor: "grab",
    touchAction: "none",
    userSelect: "none",
    zIndex: "1",
  },
  '.cm-markdownTableInsertDialog__dimensionLabel[data-dragging="true"]': {
    cursor: "grabbing",
  },
  ".cm-markdownTableInsertDialog__selection": {
    backgroundColor: "color-mix(in srgb, var(--focus) 20%, var(--surface))",
    backgroundImage: [
      "linear-gradient(to right, var(--focus) 1px, transparent 1px)",
      "linear-gradient(to bottom, var(--focus) 1px, transparent 1px)",
    ].join(", "),
    backgroundSize: `${TABLE_INSERT_GRID_CELL_PITCH_PX}px ${TABLE_INSERT_GRID_CELL_PITCH_PX}px`,
    boxShadow: "inset -1px -1px var(--focus)",
    left: "0",
    pointerEvents: "none",
    position: "absolute",
    top: "0",
  },
  ".cm-markdownTableInsertDialog__grid:focus-visible": {
    outline: "2px solid var(--focus)",
    outlineOffset: "-2px",
  },
});
