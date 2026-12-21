import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import {
  getCodeGrammarRevision, getCodePreferences, MAX_GRAMMAR_BYTES, parseCustomGrammar,
  setCodePreferences, subscribeCodePreferences,
} from "../../../src/features/code/preferences";
import { findCodeLanguage } from "../../../src/features/code/registry";
import { importGrammar } from "../../../src/features/code/settings";
import { t } from "../../../src/i18n";

const sample = {
  scopeName: "source.kmexample", name: "Code test", aliases: ["kmxsample"],
  patterns: [{ match: "READY", name: "keyword.control.kmexample" }],
};

test("settings find aliases, preserve language overrides and manage a local TextMate grammar", async () => {
  const initial = getCodePreferences();
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  const root = createRoot(host);
  const button = (label: string) =>
    [...host.querySelectorAll("button")].find(b => b.textContent?.includes(t(label)))!;
  const active = () => host.querySelector<HTMLSelectElement>(".code-settings select[size]")!.value;
  try {
    flushSync(() => root.render(<App />));
    await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10_000 });
    await userEvent.click(host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
    await userEvent.click(host.querySelector<HTMLButtonElement>('[data-menu-tab="settings"]')!);
    await vi.waitFor(() => expect(button("コードブロック")).toBeDefined());
    button("コードブロック").click();
    await vi.waitFor(() => expect(host.querySelector(".code-settings")).not.toBeNull());
    const panel = host.querySelector<HTMLElement>(".code-settings")!;
    const search = panel.querySelector<HTMLInputElement>("input[type=search]")!;
    await userEvent.fill(search, "py");
    await vi.waitFor(() => expect(active()).toBe("python"));
    expect(panel.textContent).toContain(t("スニペット"));
    const before = getCodeGrammarRevision();
    const controls = panel.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
    expect(controls).toHaveLength(3);
    for (const control of controls) flushSync(() => control.click());
    expect(getCodePreferences()).toMatchObject({ autoIndent: false, autoComplete: false, closeBrackets: false });
    const width = panel.querySelector<HTMLSelectElement>(".code-settings__indent label select")!;
    width.value = "5";
    flushSync(() => width.dispatchEvent(new Event("change", { bubbles: true })));
    expect(getCodePreferences().indents.python.width).toBe(5);
    expect(getCodeGrammarRevision()).toBe(before);
    flushSync(() => button("自動判定に戻す").click());
    expect(getCodePreferences().indents.python).toBeUndefined();

    const files = new DataTransfer();
    files.items.add(new File([JSON.stringify(sample)], "example.tmLanguage.json"));
    const picker = panel.querySelector<HTMLInputElement>("input[type=file]")!;
    picker.files = files.files;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() => expect(active()).toBe("kmexample"));
    expect(findCodeLanguage("kmxsample")?.id).toBe("kmexample");
    expect(getCodeGrammarRevision()).toBeGreaterThan(before);
    const enabled = panel.querySelector<HTMLInputElement>(".code-settings__import input[type=checkbox]")!;
    flushSync(() => enabled.click());
    expect(findCodeLanguage("kmxsample")).toBeUndefined();
    expect(active()).toBe("kmexample");
    expect(enabled.checked).toBe(false);
    flushSync(() => enabled.click());
    expect(findCodeLanguage("kmexample")?.name).toBe("Code test");
    flushSync(() => button("文法を削除").click());
    expect(findCodeLanguage("kmexample")).toBeDefined();
    flushSync(() => button("削除").click());
    expect(findCodeLanguage("kmexample")).toBeUndefined();
  } finally {
    flushSync(() => root.unmount());
    host.remove();
    setCodePreferences(initial);
  }
});

test("invalid grammar imports and write failures leave preferences untouched", async () => {
  const previous = getCodePreferences();
  for (const data of [
    { ...sample, patterns: [{ include: "source.js" }] },
    { ...sample, command: "run" },
    { ...sample, aliases: ["js"] },
  ]) {
    await expect(importGrammar(new File([JSON.stringify(data)], "sample.json"))).rejects.toThrow();
  }
  const large = new File([new Uint8Array(MAX_GRAMMAR_BYTES + 1)], "oversize.json");
  const read = vi.spyOn(large, "text");
  await expect(importGrammar(large)).rejects.toThrow("1 MiB");
  expect(read).not.toHaveBeenCalled();
  const save = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("Storage limit reached", "QuotaExceededError");
  });
  try {
    expect(() => setCodePreferences({ ...previous, autoIndent: !previous.autoIndent })).toThrow();
    expect(getCodePreferences()).toBe(previous);
  } finally {
    save.mockRestore();
  }
});

test("another window can update saved grammars, but unvalidated data never reaches the registry", () => {
  const previous = getCodePreferences();
  const listener = vi.fn();
  const unsubscribe = subscribeCodePreferences(listener);
  const key = "kmark:code-preferences:v1";
  const saveFromOtherWindow = (grammar: unknown) => {
    const newValue = JSON.stringify({ ...previous, grammars: [grammar] });
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
  };
  try {
    const custom = parseCustomGrammar(JSON.stringify(sample));
    saveFromOtherWindow(custom);
    const first = getCodePreferences();
    expect(getCodePreferences()).toBe(first);
    expect(findCodeLanguage(custom.id)?.engine).toBe("custom");
    saveFromOtherWindow({ ...custom, grammar: { ...custom.grammar, script: "unexpected" } });
    expect(findCodeLanguage(custom.id)).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(2);
  } finally {
    unsubscribe();
    setCodePreferences(previous);
  }
});
