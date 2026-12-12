import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test } from "vitest";
import { setUiLanguage, t } from "../../src/i18n.ts";
import { dialogLabels } from "../../src/i18n/dialogs.ts";
import { UnsavedExitDialog } from "../../src/ui/components/UnsavedExitDialog.tsx";
import { ExternalFileConflictDialog } from "../../src/ui/components/ExternalFileConflictDialog.tsx";
import { PortableExportDialog } from "../../src/ui/components/PortableExportDialog.tsx";
import { SavedMemosPanel } from "../../src/ui/components/SavedMemosPanel.tsx";

afterEach(() => setUiLanguage("ja"));

test("dialog translations preserve every substitution field", () => {
  const fields = text => (text.match(/\{\w+\}/gu) ?? []).sort();
  for (const [source, translations] of Object.entries(dialogLabels)) {
    expect(translations).toHaveLength(3);
    for (const translation of translations) {
      expect(translation.trim()).not.toBe("");
      expect(fields(translation)).toEqual(fields(source));
    }
  }
});

test.each(["ja", "en", "zh", "ko"])("dialog labels in %s preserve filenames and values", language => {
  setUiLanguage(language);
  const fileName = "保存(S)$&.md";
  const output = renderToStaticMarkup(createElement(UnsavedExitDialog, { fileName }));
  expect(output).toContain(t("未保存の変更"));
  expect(output).toContain("保存(S)$&amp;.md");
  expect(output).not.toContain("{file}");
  const conflict = renderToStaticMarkup(createElement(ExternalFileConflictDialog, { fileName: "保存(S)" }));
  expect(conflict).toContain("<strong>保存(S)</strong>");
  expect(conflict).toContain(t("未保存の編集を破棄"));
  const memos = renderToStaticMarkup(createElement(SavedMemosPanel, { directory: null, revision: 1 }));
  expect(memos).toContain(t("メモのファイル名と本文を検索"));
  expect(memos).toContain(t("検索中"));
  const state = {
    phase: "review",
    review: {
      totalBytes: 100_000_001, estimatedHtmlBytes: 160_000_000, large: true,
      entries: [{
        id: "one", name: "保存(S)", origin: "/notes/保存(S)", location: "4行",
        issue: "ファイルが見つかりません", kind: "image", size: null,
      }],
    },
  };
  const review = renderToStaticMarkup(createElement(PortableExportDialog, { state }));
  expect(review).toContain(t("ファイルが見つかりません"));
  expect(review).toContain(t("{line}行").replace("{line}", "4"));
  expect(review).toContain("/notes/保存(S)");
  expect(review).not.toMatch(/\{(?:line|count|bytes)\}/u);
  if (language !== "ja") {
    expect(review).not.toContain("素材が100 MBを超えています");
    expect(conflict).not.toContain("外部の内容を読み込む");
    expect(memos).not.toContain("検索中");
  }
});
