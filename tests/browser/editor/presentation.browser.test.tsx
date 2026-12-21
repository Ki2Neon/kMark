import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";

const wait = (check: () => void) => vi.waitFor(check, { timeout: 10_000 });

function key(child: Window, key: string) {
  const { body, defaultView } = child.document;
  body.dispatchEvent(new defaultView!.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function point(child: Window, type: "pointerdown" | "pointermove" | "pointerup", button: 1 | 2,
  x: number, y: number, origin?: DOMRect) {
  const sheet = child.document.querySelector<HTMLElement>(".presenter-current .preview-section__page-scale")!;
  const rect = origin ?? sheet.getBoundingClientRect();
  sheet.dispatchEvent(new child.document.defaultView!.PointerEvent(type, {
    pointerType: "mouse", pointerId: 1, isPrimary: true, bubbles: true, cancelable: true,
    button: type === "pointermove" ? -1 : button,
    buttons: type === "pointerup" ? 0 : button === 1 ? 4 : 2,
    clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y,
  }));
}

async function panHighlight(hand: Window, output: Window) {
  let restarted = false;
  const observer = new MutationObserver(entries => {
    if (entries.some(entry => entry.oldValue === "zooming")) restarted = true;
  });
  const views = [hand, output].map(child => {
    const host = child.document.querySelector<HTMLElement>(".presenter-effects")!;
    const sheet = host.querySelector(".preview-section__page-scale")!;
    const frame = host.querySelector(".presenter-selection")!;
    observer.observe(host, { attributeOldValue: true, attributeFilter: ["data-phase"] });
    return { host, sheet, frame, page: sheet.getBoundingClientRect(), mask: frame.getBoundingClientRect() };
  });
  // Hold the original client-space origin while the paper itself moves.
  const start = views[0].page;
  const dx = -48 / start.width;
  const dy = 32 / start.height;
  try {
    point(hand, "pointerdown", 2, .25, .75, start);
    point(hand, "pointermove", 2, .25 + dx / 2, .75 + dy / 2, start);
    await wait(() => {
      for (const { sheet, page } of views) {
        expect(sheet.getBoundingClientRect().left).toBeLessThan(page.left - 1);
      }
    });
    point(hand, "pointermove", 2, .25 + dx, .75 + dy, start);
    point(hand, "pointerup", 2, .25 + dx, .75 + dy, start);
    await wait(() => {
      for (const { sheet, page } of views) {
        const moved = sheet.getBoundingClientRect();
        // Both views must settle on the same paper coordinates, even when
        // the audience's viewport has a different aspect ratio.
        expect(Math.abs(moved.left - page.left - dx * page.width)).toBeLessThan(1);
        expect(Math.abs(moved.top - page.top - dy * page.height)).toBeLessThan(1);
      }
    });
    for (const { host, sheet, frame, page, mask } of views) {
      expect(host.dataset.phase).toBe("zoomed");
      const moved = sheet.getBoundingClientRect();
      expect(moved.width).toBeCloseTo(page.width, 1);
      expect(moved.height).toBeCloseTo(page.height, 1);
      const fixed = frame.getBoundingClientRect();
      for (const field of ["left", "top", "width", "height"] as const) {
        expect(fixed[field]).toBeCloseTo(mask[field], 1);
      }
    }
    expect(restarted).toBe(false);
    expect(hand.document.querySelector(".presenter-popup")).toBeNull();
  } finally {
    observer.disconnect();
  }
}

async function presentEffects(hand: Window, output: Window, zoom: boolean, laser: boolean) {
  await wait(() => {
    for (const child of [hand, output]) {
      const root = child.document.querySelector<HTMLElement>("[data-presenter-role]")!;
      expect(root.dataset.highlighted, root.dataset.presenterRole).toBe(String(zoom));
      expect(root.dataset.laserVisible, root.dataset.presenterRole).toBe(String(laser));
    }
  });
}

function slide(child: Window, role: "presenter" | "audience", index: number, count: number, title: string, projecting = true) {
  return wait(() => {
    const root = child.document.querySelector<HTMLElement>(`[data-presenter-role="${role}"]`);
    const error = child.document.querySelector('[role="alert"]')?.textContent;
    expect(root?.dataset.slideIndex, error || role).toBe(String(index));
    expect(root!.dataset.pageCount, role).toBe(String(count));
    expect(root!.dataset.projecting, role).toBe(String(projecting));
    expect(root!.querySelector(".presenter-page-view h1")?.textContent, role).toBe(title);
    if (role === "audience") {
      expect(root!.querySelectorAll("h1")).toHaveLength(1);
      expect(root!.querySelector(".presenter-dock, [role=timer]")).toBeNull();
    }
  });
}

test("a presenter and its projection follow the same unsaved document while editor preview is hidden", async () => {
  const storage = await navigator.storage.getDirectory();
  const sandbox = await storage.getDirectoryHandle("presentation-" + crypto.randomUUID(), { create: true });
  vi.spyOn(navigator.storage, "getDirectory").mockResolvedValue(sandbox);
  const original = location.href;
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  let preview: Window | null = null;
  let presenter: Window | null = null;
  let audience: Window | null = null;
  let wire: BroadcastChannel | undefined;
  try {
    // The popups inherit the opener's path. Keep the test runner's own URL out of them.
    history.replaceState(history.state, "", "/tests/browser/editor/presentation-window.html?kmarkInitialDocument=new-untitled");
    flushSync(() => root.render(<App />));
    await wait(() => expect(host.querySelector(".cm-content")).toBeTruthy());
    const editor = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    const url = location.origin + "/kmark.svg";
    const deck = [
      "# Cover", "[Logo](" + url + ")", "<!-- --- -->", "<!-- Private briefing -->",
      "# Details", "<!-- --- -->", "# End",
    ].join("\n\n");
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: deck } });
    editor.focus();
    await userEvent.keyboard("{F8}");
    await wait(() => expect(host.querySelector(".workspace-grid--preview-hidden")).toBeTruthy());

    // Observe actual popups, with separate React roots, WASM and BroadcastChannels.
    const openEditorWindow = vi.spyOn(window, "open");
    await userEvent.keyboard("{F2}w");
    await wait(() => expect(openEditorWindow).toHaveBeenCalledOnce());
    preview = openEditorWindow.mock.results[0].value;
    if (!preview) throw new Error("Browser blocked the regular preview popup");
    await wait(() => expect(preview!.document.querySelector(".subwindow-shell")).toBeTruthy());
    const previewUrl = preview.location.href;
    openEditorWindow.mockClear();

    await userEvent.keyboard("{Control>}{Shift>}b{/Shift}{/Control}");
    const open = '[data-testid="open-presenter"]';
    await wait(() => expect(host.querySelector(open)).toBeTruthy());
    await userEvent.click(host.querySelector<HTMLButtonElement>(open)!);
    expect(openEditorWindow).toHaveBeenCalledOnce();
    presenter = openEditorWindow.mock.results[0].value;
    if (!presenter) throw new Error("Browser blocked the presenter popup");
    await slide(presenter, "presenter", 0, 3, "Cover", false);
    const comments = () => presenter!.document.querySelector('[data-panel="comments"]')!.textContent;
    expect(comments()).not.toContain("Private briefing");
    // Also check the actual projection channel. Filtering a shared deck in the
    // audience's message handler would otherwise conceal a leak in the DOM test.
    const id = new URL(presenter.location.href).searchParams.get("presentationId");
    const messages: string[] = [];
    wire = new BroadcastChannel("kmark:presentation:" + id);
    wire.onmessage = event => messages.push(JSON.stringify(event.data));
    const timer = () => Number(presenter!.document.querySelector<HTMLElement>("[data-timer-ms]")?.dataset.timerMs);
    const project = vi.spyOn(presenter, "open");
    key(presenter, "F5");
    await wait(() => expect(project).toHaveBeenCalledOnce());
    audience = project.mock.results[0].value;
    if (!audience) throw new Error("Browser blocked the audience popup");
    const both = (index: number, count: number, title: string) => Promise.all([
      slide(presenter!, "presenter", index, count, title),
      slide(audience!, "audience", index, count, title),
    ]);
    await both(0, 3, "Cover");
    expect(audience.document.querySelector(".subwindow-shell--projection")).toBeTruthy();
    expect(audience).not.toBe(preview);
    expect(timer()).toBe(0);
    presenter.document.querySelector<HTMLAnchorElement>(".presenter-current a")!.click();
    const external = (child: Window) => child.document.querySelector<HTMLIFrameElement>(".subwindow-browser-frame");
    await wait(() => {
      expect(external(presenter!)?.src).toBe(url);
      expect(external(audience!)?.src).toBe(url);
    });
    key(audience, "Escape");
    await wait(() => {
      expect(external(presenter!)).toBeNull();
      expect(external(audience!)).toBeNull();
    });
    key(presenter, "ArrowRight");
    await both(1, 3, "Details");
    await wait(() => expect(timer()).toBeGreaterThan(0));
    expect(comments()).toContain("Private briefing");

    // The controls occupy part of the hand window. Both views must center
    // the same off-center selection, even with their different aspect ratios.
    point(presenter, "pointerdown", 2, 0.1, 0.6);
    point(presenter, "pointermove", 2, 0.4, 0.9);
    point(presenter, "pointerup", 2, 0.4, 0.9);
    await presentEffects(presenter, audience, true, false);
    for (const child of [presenter, audience]) {
      await wait(() => expect(child.document.querySelector('.presenter-effects[data-phase="zoomed"]')).toBeTruthy());
    }
    expect(presenter.document.querySelector(".presenter-zoom-hint")).toBeTruthy();
    expect(audience.document.querySelector(".presenter-zoom-hint")).toBeNull();
    point(presenter, "pointerdown", 1, 0.25, 0.75);
    await presentEffects(presenter, audience, true, true);
    for (const child of [presenter, audience]) {
      const viewport = child.document.querySelector(".presenter-effects")!.getBoundingClientRect();
      const dot = child.document.querySelector(".presenter-laser")!.getBoundingClientRect();
      expect(dot.width).toBeCloseTo(14);
      expect(Math.abs(dot.left + dot.width / 2 - viewport.left - viewport.width / 2)).toBeLessThan(5);
      expect(Math.abs(dot.top + dot.height / 2 - viewport.top - viewport.height / 2)).toBeLessThan(5);
    }
    point(presenter, "pointerup", 1, 0.25, 0.75);
    await presentEffects(presenter, audience, true, false);
    await panHighlight(presenter, audience);

    // Neither window may advance until the highlight is explicitly dismissed.
    expect(presenter.document.querySelector(".presenter-slides")!.getAttribute("aria-disabled")).toBe("true");
    presenter.document.querySelector<HTMLElement>('[data-slide="2"]')!.click();
    key(presenter, "ArrowRight");
    key(audience, "ArrowRight");
    const note = deck.indexOf("briefing");
    editor.dispatch({ changes: { from: note, to: note + "briefing".length, insert: "revision" } });
    await wait(() => expect(comments()).toContain("Private revision"));
    await both(1, 3, "Details");
    await presentEffects(presenter, audience, true, false);
    key(presenter, "Escape");
    await presentEffects(presenter, audience, false, false);
    await both(1, 3, "Details");
    await wait(() => expect(presenter!.document.querySelector('.presenter-effects[data-phase="idle"]')).toBeTruthy());

    const heading = editor.state.doc.toString().indexOf("Details");
    editor.dispatch({ changes: { from: heading + "Details".length, insert: " updated" } });
    await both(1, 3, "Details updated");
    editor.dispatch({ changes: { from: 0, insert: "# Foreword\n\n<!-- --- -->\n\n" } });
    await both(2, 4, "Details updated");
    expect(comments()).toContain("Private revision");
    expect(preview.document.body.innerText).not.toContain("Private");
    expect(audience.document.body.innerHTML).not.toContain("Private");
    await wait(() => expect(messages.join("")).toContain("Details updated"));
    expect(messages.join("")).not.toContain("Private");
    key(audience, "ArrowRight");
    await both(3, 4, "End");
    expect(comments()).not.toContain("Private revision");
    key(presenter, "Escape");
    await slide(presenter, "presenter", 3, 4, "End", false);
    await wait(() => expect(audience!.closed).toBe(true));
    expect(preview.closed).toBe(false);
    expect(preview.location.href).toBe(previewUrl);
    expect(timer()).toBeGreaterThan(0);
    // A new projection reuses the current slide. Manual closure must not
    // leave the controls stuck in the projecting state.
    key(presenter, "F5");
    await wait(() => expect(project).toHaveBeenCalledTimes(2));
    audience = project.mock.results[1].value;
    await both(3, 4, "End");
    audience!.close();
    await slide(presenter, "presenter", 3, 4, "End", false);
    expect(preview.closed).toBe(false);
    expect(host.querySelector(".editor-shell__dirty-indicator")?.getAttribute("data-visible")).toBe("true");
  } finally {
    wire?.close();
    vi.restoreAllMocks();
    flushSync(() => root.unmount());
    audience?.close();
    presenter?.close();
    preview?.close();
    host.remove();
    history.replaceState(history.state, "", original);
    await storage.removeEntry(sandbox.name, { recursive: true });
  }
});
