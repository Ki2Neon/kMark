import { EditorView } from "@codemirror/view";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import App from "../../../src/App";
import { t } from "../../../src/i18n";
import { loadEditorPreferences, persistEditorPreferences } from "../../../src/infra/editorPreferences";

test("Markdown switches rerender unchanged text, preserve hidden preferences and use the default OS monospace font", async () => {
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  const root = createRoot(host);
  const initial = await loadEditorPreferences();
  const input = (label: string) => host.querySelector<HTMLInputElement>(`input[aria-label="${t(label)}"]`)!;
  const source = "_one_ __two__ <u>three</u>";
  const expectPreview = async (...tags: string[]) => {
    await vi.waitFor(() => {
      const marks = host.querySelectorAll(".section--preview .markdown-body :is(u, em, strong)");
      expect([...marks].map(mark => [mark.localName, mark.textContent])).toEqual(
        [[tags[0], "one"], [tags[1], "two"], ["u", "three"]],
      );
      expect(host.querySelectorAll(".cm-kmark-underline")).toHaveLength(tags.filter(tag => tag === "u").length + 1);
      expect(!!host.querySelector(".cm-kmark-bold")).toBe(tags[1] === "strong");
      expect(!!host.querySelector(".cm-kmark-italic")).toBe(tags[0] === "em");
    }, { timeout: 8_000 });
  };

  try {
    flushSync(() => root.render(<App />));
    await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10_000 });
    const view = EditorView.findFromDOM(host.querySelector(".cm-content")!)!;
    expect(getComputedStyle(view.contentDOM).fontFamily).toBe("monospace");
    expect(getComputedStyle(view.contentDOM).fontSize).toBe("15px");
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: source } });
    await expectPreview("u", "strong");
    flushSync(() => host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!.click());
    flushSync(() => host.querySelector<HTMLButtonElement>('[data-menu-tab="settings"]')!.click());
    await vi.waitFor(() => expect(input("アンダースコアを下線に使う")).not.toBeNull());
    const single = input("アンダースコアを下線に使う");
    const double = input("二重アンダースコアも下線にする");
    expect(input("Edit フォント").value).toBe("monospace");
    expect(single.checked).toBe(true);
    expect(double.checked).toBe(false);

    double.click();
    await expectPreview("u", "u");
    single.click();
    await expectPreview("em", "strong");
    expect(double.disabled).toBe(true);
    expect(double.checked).toBe(false);
    await vi.waitFor(async () => {
      expect(await loadEditorPreferences()).toMatchObject({
        underscoreUnderline: false,
        doubleUnderscoreUnderline: true,
      });
    });

    single.click();
    await expectPreview("u", "u");
    expect(double.disabled).toBe(false);
    expect(double.checked).toBe(true);
    double.click();
    await expectPreview("u", "strong");
    await vi.waitFor(async () => expect(await loadEditorPreferences()).toEqual(initial));
    expect(view.state.doc.toString()).toBe(source);
  } finally {
    flushSync(() => root.unmount());
    host.remove();
    await persistEditorPreferences(initial);
  }
});
