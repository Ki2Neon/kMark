import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import "../../../src/App.css";
import { COMMANDS } from "../../../src/domain/shortcuts";
import { SubWindowScreen } from "../../../src/ui/screens/SubWindowScreen";
import { ShortcutProvider, useShortcutCommands } from "../../../src/ui/shortcuts";

// Observe the actual handler maps, including entries generated for table actions,
// panels and formatting toggles. Never execute file, print or window operations.
vi.mock(import("../../../src/ui/shortcuts"), async original => {
  const api = await original();
  return { ...api, useShortcutCommands: vi.fn(api.useShortcutCommands) };
});

function registeredIds() {
  const ids = new Set<string>();
  for (const [handlers] of vi.mocked(useShortcutCommands).mock.calls) {
    for (const [id, handler] of Object.entries(handlers)) {
      expect(typeof handler, id).toBe("function");
      ids.add(id);
    }
  }
  return ids;
}

test("the editor and subwindow register exactly the commands available in their scopes", async () => {
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<App />));
    await vi.waitFor(() => expect(host.querySelector(".kmark-tools")).not.toBeNull(), { timeout: 10_000 });
    const editor = registeredIds();
    expect(editor.delete("view.dismiss")).toBe(true); // Private Escape handler.
    // The settings command is owned by the provider itself.
    host.querySelector<HTMLElement>(".cm-content")!.focus();
    await userEvent.keyboard("{F2}k");
    await vi.waitFor(() => expect(host.querySelector(".shortcut-dialog[open]")).not.toBeNull());
    editor.add("help.shortcuts");
    expect([...editor].sort()).toEqual(COMMANDS.filter(c => c.scope !== "subwindow").map(c => c.id).sort());

    flushSync(() => root.render(null));
    vi.mocked(useShortcutCommands).mockClear();
    flushSync(() => root.render(
      <ShortcutProvider subwindow><SubWindowScreen stateKey={null} /></ShortcutProvider>,
    ));
    const second = registeredIds();
    expect([...second].sort()).toEqual(
      COMMANDS.filter(c => c.scope === "subwindow" || c.scope === "preview").map(c => c.id).sort(),
    );
    expect(new Set([...editor, ...second]).size).toBe(COMMANDS.length);
  } finally {
    flushSync(() => root.unmount());
    host.remove();
  }
});
