import { describe, expect, test } from "vitest";
import { EditorPreferencesController } from "../../src/application/editorPreferences/editorPreferencesController.ts";
import {
  COMMANDS, commandLabel, normalizeShortcut, resolveShortcuts, shortcutMatch, shortcutStroke, validateShortcut,
} from "../../src/domain/shortcuts.ts";
import {
  create_startup_editor_state_json, normalize_editor_preferences_json,
} from "../../src/wasm/pkg/kmark_web.js";

function normalize(state, mac = false) {
  return JSON.parse(normalize_editor_preferences_json(JSON.stringify(state), mac));
}

describe.each([false, true])("Shortcut settings (mac=%s)", mac => {
  const sanitize = shortcutOverrides => normalize({ shortcutOverrides }, mac).shortcutOverrides;

  test("every catalogue default is accepted by dispatch and Rust normalization", () => {
    const bindings = resolveShortcuts({});
    expect(Object.keys(bindings)).toHaveLength(COMMANDS.length);
    expect(sanitize(bindings)).toEqual({});
    for (const { id, defaults } of COMMANDS) {
      for (const key of defaults) {
        const result = validateShortcut(id, key, {}, mac);
        expect(result.error, id).toBeUndefined();
        expect(result.conflicts, id).toEqual([]);
        expect(normalizeShortcut(key)).toBe(key);
        expect(shortcutMatch(key, mac)).not.toBe("");
      }
    }
  });

  test("validation matches persisted Rust settings including OS-specific conflicts", () => {
    for (const key of [
      "control+s", "Cmd+S", "Shift+Alt+F17", "option+command+BracketLeft", "Mod+Ctrl+K",
      "Ctrl+Alt+Delete", "Meta+Q", "Alt+F4", "F2", "F2 K", "F2 0", "F2 0 9", "Mod+/",
      "Alt+Escape", "Mod+X", "Shift+left", "Return", "Q", "", "F25", "F01", "F9 Mod+V",
    ]) {
      const id = "format.styles";
      const check = validateShortcut(id, key, {}, mac);
      const expected = check.error || check.conflicts.length ? {} : { [id]: [normalizeShortcut(key)] };
      expect(sanitize({ [id]: [key] }), key).toEqual(expected);
    }
    expect(validateShortcut("format.styles", "Ctrl+S", {}, mac).conflicts).toEqual(mac ? [] : ["file.save"]);
    expect(validateShortcut("format.styles", "F2", {}, mac).conflicts).toContain("help.shortcuts");
    expect(validateShortcut("format.styles", "F3", { "format.styles": ["F3 G"] }, mac).conflicts)
      .toEqual(["format.styles"]);
    expect(validateShortcut("subwindow.next", "Mod+S", {}, mac).conflicts).toEqual([]);
    expect(validateShortcut("subwindow.next", "F2 1", {}, mac).conflicts).toEqual(["preview.fit"]);
  });

  test("explicit unbinding, swaps, multiple bindings and malformed entries are independent", () => {
    const overrides = {
      "file.open": ["Mod+S", "F4"], "file.save": ["Mod+O"],
      "format.bold": [], "format.styles": ["Mod+B"],
    };
    expect(sanitize({
      ...overrides, "file.memos": null, "file.new": ["bad"], unknown: ["F9"], "file.folder": [{ key: "K" }],
    })).toEqual(overrides);
    expect(resolveShortcuts(overrides)["format.bold"]).toEqual([]);
    expect(resolveShortcuts(overrides)["file.new"]).toEqual(["Mod+N"]);
    expect(sanitize(sanitize(overrides))).toEqual(overrides);
  });

  test("event capture keeps the intended physical punctuation and ignores composition", () => {
    const modifiers = mac ? { metaKey: true } : { ctrlKey: true };
    const key = { key: "?", code: "Slash", shiftKey: true, ...modifiers };
    expect(shortcutStroke(key, mac)).toBe("Mod+Shift+/");
    expect(shortcutStroke({ key: "{", shiftKey: true, ...modifiers }, mac)).toBe("Mod+Shift+[");
    expect(shortcutStroke({ key: "¥", code: "IntlYen", ...modifiers }, mac)).toBe("Mod+\\");
    expect(shortcutStroke({ key: " ", ctrlKey: true }, mac)).toBe(mac ? "Ctrl+Space" : "Mod+Space");
    expect(shortcutStroke({ ...key, isComposing: true }, mac)).toBeNull();
    expect(shortcutStroke({ ...key, keyCode: 229 }, mac)).toBeNull();
    expect(shortcutStroke({ ...key, getModifierState: name => name === "AltGraph" }, mac)).toBeNull();
    const arrow = { ...modifiers, key: "ArrowLeft", altKey: true, getModifierState: name => name === "AltGraph" };
    expect(shortcutStroke(arrow, mac)).toBe("Mod+Alt+ArrowLeft");
  });
});

test("changing shortcuts preserves legacy startup, memo and editor settings", () => {
  const controller = new EditorPreferencesController({
    preferencesGateway: { normalize }, windowsStartupTrayResidentGateway: {},
  });
  const current = normalize({ startupDocumentMode: "memo", memoDirectory: "/notes", editFontSizePx: 18 });
  const overrides = { "file.open": ["F7"] };
  const changed = controller.changeShortcutOverrides(current, overrides);
  expect(changed).toEqual({ ...current, shortcutOverrides: overrides });
  expect(controller.changeShortcutOverrides(changed, changed.shortcutOverrides)).toBe(changed);
  expect(controller.changeMemoDirectory(changed, "/other").shortcutOverrides).toEqual(overrides);
  expect(current.shortcutOverrides).toEqual({});
});

test("all commands, errors and warnings have five language variants", () => {
  const languages = ["ja", "en", "zh", "ko", "vi"];
  for (const command of COMMANDS) {
    for (const language of languages) expect(commandLabel(command, language).length).toBeGreaterThan(0);
  }
  for (const key of ["", "Q", "Mod+V", "F1"]) {
    const messages = languages.map(language => {
      const result = validateShortcut("format.styles", key, {}, false, language);
      return result.error ?? result.warning;
    });
    expect(new Set(messages).size).toBe(languages.length);
  }
});

test("new welcome pages follow the UI language and blank pages stay empty", () => {
  const startup = (mode, language) => JSON.parse(create_startup_editor_state_json(mode, undefined, language)).content;
  for (const [language, heading] of Object.entries({ ja: "ようこそ", en: "Welcome", zh: "欢迎", ko: "시작하기", vi: "Chào mừng" })) {
    expect(startup(undefined, language)).toContain(heading);
    expect(startup(undefined, language)).not.toMatch(/Ctrl\+|Mod\+/u);
    expect(startup("blank", language)).toBe("");
  }
});
