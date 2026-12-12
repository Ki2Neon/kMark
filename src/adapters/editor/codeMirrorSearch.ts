import { getSearchQuery, openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { t, type UiLanguage } from "../../i18n";

export function openCodeMirrorSearch(view: EditorView): boolean {
  return openSearchPanel(view);
}

export function openCodeMirrorReplace(view: EditorView): boolean {
  openSearchPanel(view);

  // Start in Find when no query exists; otherwise focus the replacement field.
  if (getSearchQuery(view.state).search.length > 0) {
    const replaceField = view.dom.querySelector<HTMLInputElement>(".cm-search input[name=replace]");
    replaceField?.focus();
    replaceField?.select();
  }

  return true;
}

const searchPhrases = {
  Find: "検索",
  Replace: "置換後",
  next: "次へ",
  previous: "前へ",
  all: "すべて選択",
  "match case": "大文字小文字を区別",
  regexp: "正規表現",
  "by word": "単語単位",
  replace: "置換",
  "replace all": "すべて置換",
  close: "閉じる",
  "Go to line": "指定行へ移動",
  go: "移動",
  "current match": "現在の一致箇所",
  "on line": "行",
  "replaced match on line $": "$ 行目を置換",
  "replaced $ matches": "$ 件を置換",
  Completions: "補完候補",
};

export function editorPhrases(language: UiLanguage): Extension {
  return EditorState.phrases.of(Object.fromEntries(
    Object.entries(searchPhrases).map(([key, value]) => [key, t(value, language)]),
  ));
}

export const CODE_MIRROR_SEARCH_EXTENSION: Extension = [
  search({ top: true }),
  // Find and Replace are registered with the screen's shortcut dispatcher.
  keymap.of(searchKeymap.filter(binding => binding.run !== openSearchPanel)),
];

/** CodeMirror redraws panels when phrases change. Preserve field selection and uncommitted text. */
export function preserveSearchPanel(view: EditorView) {
  const panel = view.dom.querySelector(".cm-search");
  if (!panel) return;
  const active = view.dom.ownerDocument.activeElement;
  const name = active && panel.contains(active) && active.getAttribute("name");
  const fields = [...panel.querySelectorAll<HTMLInputElement>("input.cm-textfield")].map(
    ({ name, value, selectionStart, selectionEnd, selectionDirection }) =>
      ({ name, value, selectionStart, selectionEnd, selectionDirection }),
  );
  return () => {
    if (name) view.dom.querySelector<HTMLElement>(`.cm-search [name="${name}"]`)?.focus();
    else if (active instanceof HTMLElement) active.focus({ preventScroll: true });
    for (const field of fields) {
      const next = view.dom.querySelector<HTMLInputElement>(`.cm-search input[name="${field.name}"]`);
      if (!next) continue;
      next.value = field.value;
      next.setSelectionRange(field.selectionStart, field.selectionEnd, field.selectionDirection ?? "none");
    }
  };
}
