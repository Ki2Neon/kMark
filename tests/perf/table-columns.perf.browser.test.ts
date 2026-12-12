import { EditorState } from "@codemirror/state";
import { expect, test } from "vitest";
import { inspectTableColumnAlignment } from "../../src/features/table-assist/adapter/codeMirrorMarkdownTableEditExtension";
import { elapsedMilliseconds, reportPerformance } from "./support/report";

test("table alignment follows the cursor across a large table and refreshes after editing a marker", () => {
  const rows = 5000;
  const header = "| A | B | C |\n| :--- | :---: | ---: |\n";
  const row = "| X | Y | Z |\n";
  let state = EditorState.create({ doc: header + row.repeat(rows) });
  const start = performance.now();
  expect(inspectTableColumnAlignment(state)?.value).toBe("left");
  const indexMs = elapsedMilliseconds(start);
  const move = performance.now();
  for (let i = 0; i < 100; i++) {
    const anchor = header.length + i * (rows / 100) * row.length + row.indexOf("Y");
    state = state.update({ selection: { anchor } }).state;
    expect(inspectTableColumnAlignment(state)?.value).toBe("center");
  }
  const move100Ms = elapsedMilliseconds(move);
  const from = header.indexOf(":---:");
  state = state.update({ changes: { from, to: from + 1 } }).state;
  expect(inspectTableColumnAlignment(state)?.value).toBe("right");
  reportPerformance("table-alignment", "chromium-headless", { rows, indexMs, move100Ms });
});
