import catalogue from "./shortcutCommands.json";

export type ShortcutScope = "global" | "editor" | "kmark" | "table" | "preview" | "subwindow";
export type CommandSpec = {
  readonly id: string;
  readonly label: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly labelKo: string;
  readonly labelVi: string;
  readonly group: string;
  readonly scope: ShortcutScope;
  readonly defaults: readonly string[];
};

/** Absent means inherit. An explicit empty list unbinds the command. */
export type ShortcutOverrides = Readonly<Record<string, readonly string[]>>;
export const COMMANDS = catalogue as readonly CommandSpec[];
export type ShortcutLanguage = "ja" | "en" | "zh" | "ko" | "vi";
export function commandLabel(command: CommandSpec, language: ShortcutLanguage): string {
  return { ja: command.label, en: command.labelEn, zh: command.labelZh, ko: command.labelKo, vi: command.labelVi }[language];
}
const commandsById = new Map(COMMANDS.map(command => [command.id, command]));
const modifiers = ["Mod", "Ctrl", "Meta", "Alt", "Shift"] as const;
const names = [
  "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp",
  "Backspace", "Delete", "Insert", "Tab", "Space", "Enter", "Escape",
];
const byName = new Map(names.map(key => [key.toLowerCase(), key]));
const aliases = new Map([
  ["slash", "/"], ["backslash", "\\"], ["bracketleft", "["], ["bracketright", "]"],
  ["comma", ","], ["period", "."], ["minus", "-"], ["equal", "="], ["quote", "'"],
  ["semicolon", ";"], ["backquote", String.fromCharCode(96)], ["esc", "Escape"],
  ["return", "Enter"], ["left", "ArrowLeft"], ["right", "ArrowRight"], ["up", "ArrowUp"], ["down", "ArrowDown"],
]);
const punctuation = "\\/[],-=.';" + String.fromCharCode(96);
const shiftedPunctuation = new Map([["?", "/"], ["{", "["], ["}", "]"], ["|", "\\"]]);
const functionKey = /^F(?:[1-9]|1[0-9]|2[0-4])$/u;

function normalizeKey(name: string): string | undefined {
  if (name === " ") return "Space";
  if (name.length === 1 && (punctuation.includes(name) || /^[A-Za-z0-9]$/u.test(name))) return name.toUpperCase();
  if (functionKey.test(name.toUpperCase())) return name.toUpperCase();
  return byName.get(name.toLowerCase()) ?? aliases.get(name.toLowerCase());
}

function normalizeStroke(stroke: string, mac?: boolean): string | null {
  const tokens = stroke.split("+");
  const key = normalizeKey(tokens.pop() ?? "");
  if (!key) return null;
  const pressed = new Set<string>();
  for (const token of tokens) {
    const lower = token.toLowerCase();
    const name = lower === "cmd" || lower === "command" ? "Meta" : lower === "control" ? "Ctrl"
      : lower === "option" ? "Alt" : modifiers.find(m => m.toLowerCase() === lower);
    if (!name) return null;
    const mod = mac !== undefined && name === (mac ? "Meta" : "Ctrl") ? "Mod" : name;
    if (pressed.has(mod)) return null;
    pressed.add(mod);
  }
  return [...modifiers.filter(m => pressed.has(m)), key].join("+");
}

/** Keys keep literal Ctrl and Meta in storage. Mod expands only for dispatch. */
export function normalizeShortcut(sequence: string): string | null {
  const parts = sequence.trim().split(/\s+/u);
  if (parts.length > 2) return null;
  const strokes = parts.map(part => normalizeStroke(part));
  return strokes.includes(null) ? null : strokes.join(" ");
}

export function shortcutMatch(sequence: string, mac: boolean): string {
  const parts = sequence.trim().split(/\s+/u);
  if (parts.length > 2) return "";
  const strokes = parts.map(part => normalizeStroke(part, mac));
  return strokes.includes(null) ? "" : strokes.join(" ");
}

export type ShortcutKey = {
  readonly key: string;
  readonly code?: string;
  readonly shiftKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  readonly isComposing?: boolean;
  readonly keyCode?: number;
  readonly getModifierState?: (name: string) => boolean;
};

/** Works on event-shaped input without reading browser globals. Preserve the
 * physical key for shifted punctuation and Alt-modified letters on macOS. */
export function shortcutStroke(event: ShortcutKey, mac: boolean): string | null {
  if (event.isComposing || event.keyCode === 229 || event.key === "Dead"
    || event.key === "Process" || (event.key.length === 1 && event.getModifierState?.("AltGraph"))) return null;
  const code = event.code ?? "";
  const physical = code === "IntlYen" ? "\\" : aliases.get(code.toLowerCase())
    ?? (event.shiftKey ? shiftedPunctuation.get(event.key) : undefined);
  const key = physical ?? (/^Digit[0-9]$/u.test(code) ? code.slice(5)
    : /^Key[A-Z]$/u.test(code) && !/^[a-zA-Z]$/u.test(event.key) ? code.slice(3)
      : normalizeKey(event.key));
  if (!key) return null;
  return [
    (mac ? event.metaKey : event.ctrlKey) && "Mod",
    mac && event.ctrlKey && "Ctrl", !mac && event.metaKey && "Meta",
    event.altKey && "Alt", event.shiftKey && "Shift", key,
  ].filter(Boolean).join("+");
}

export function resolveShortcuts(overrides: ShortcutOverrides): ShortcutOverrides {
  return Object.fromEntries(COMMANDS.map(command => [command.id, overrides[command.id] ?? command.defaults]));
}

export function shortcutScopesOverlap(a: ShortcutScope, b: ShortcutScope): boolean {
  return a === b || a === "preview" || b === "preview" || (a !== "subwindow" && b !== "subwindow");
}

export function shortcutSequencesConflict(a: string, b: string, mac: boolean): boolean {
  const left = shortcutMatch(a, mac);
  const right = shortcutMatch(b, mac);
  return !!left && !!right && (left === right || left.startsWith(right + " ") || right.startsWith(left + " "));
}

export type ShortcutValidation = {
  readonly conflicts: readonly string[];
  readonly error?: string;
  readonly warning?: string;
};

export function validateShortcut(
  id: string, sequence: string, overrides: ShortcutOverrides, mac = false,
  language: ShortcutLanguage = "ja",
): ShortcutValidation {
  const message = (ja: string, en: string, zh: string, ko: string, vi: string) => ({ ja, en, zh, ko, vi })[language];
  const command = commandsById.get(id);
  const matched = shortcutMatch(sequence, mac);
  const fail = (error: string): ShortcutValidation => ({ conflicts: [], error });
  if (!command) return fail(message("不明なコマンド", "Unknown command", "未知命令", "알 수 없는 명령", "Lệnh không xác định"));
  if (!matched) return fail(message(
    "キーの組み合わせを1つまたは2つ指定", "Enter one or two key combinations.",
    "请输入一到两个按键组合。", "키 조합을 한 개 또는 두 개 입력하세요.", "Nhập một hoặc hai tổ hợp phím.",
  ));
  const [first, second] = matched.split(" ");
  const key = first.slice(first.lastIndexOf("+") + 1);
  const allowBare = command.scope === "subwindow" || (command.scope === "table" && ["Tab", "Enter", "Delete"].includes(key));
  if (!allowBare && !functionKey.test(key) && !/^(?:Mod|Ctrl|Meta|Alt)\+/u.test(first)) {
    return fail(message(
      "文字入力や移動に使うキーには修飾キーが必要", "Typing and navigation keys require a modifier.",
      "输入和导航键需要搭配修饰键。", "입력 및 이동 키에는 보조 키가 필요합니다.", "Phím nhập văn bản và điều hướng cần có phím bổ trợ.",
    ));
  }
  for (const stroke of [first, second].filter(Boolean)) {
    if (stroke.endsWith("Escape") || /^(?:Mod\+[ACVX]|Alt\+(?:Tab|F4)|Ctrl\+Alt\+Delete|Mod\+Alt\+Delete)$/u.test(stroke)
      || (mac && ["Mod+Q", "Mod+Tab"].includes(stroke))) return fail(message(
      "OS や基本編集で使用するキーは割り当て不可", "This key is reserved for the system or basic editing.",
      "此按键由系统或基本编辑操作保留。", "시스템 또는 기본 편집에 예약된 키입니다.", "Phím này dành riêng cho hệ thống hoặc thao tác chỉnh sửa cơ bản.",
    ));
  }
  const conflicts = COMMANDS.filter(other => other.id !== id && shortcutScopesOverlap(command.scope, other.scope)
    && (overrides[other.id] ?? other.defaults).some(value => shortcutSequencesConflict(value, sequence, mac)))
    .map(other => other.id);
  const own = overrides[id] ?? command.defaults;
  if (own.some(value => shortcutMatch(value, mac) !== matched && shortcutSequencesConflict(value, sequence, mac))) {
    conflicts.push(id);
  }
  const warning = /^(?:F(?:1|3|5|6|10|11|12)|(?:Mod|Ctrl)\+(?:Shift\+)?(?:Space|[DFGJKLNOPQRSTUW]|[0-9])|Alt\+(?:D|ArrowLeft|ArrowRight))$/u.test(first)
    ? message(
      "OS、ブラウザ、入力方式の設定が優先される場合あり",
      "The system, browser, or input method may take precedence.",
      "系统、浏览器或输入法的设置可能优先。", "시스템, 브라우저 또는 입력기 설정이 우선할 수 있습니다.", "Hệ thống, trình duyệt hoặc bộ gõ có thể được ưu tiên.",
    ) : undefined;
  return warning ? { conflicts, warning } : { conflicts };
}
