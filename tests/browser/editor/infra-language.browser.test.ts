import { afterEach, expect, test, vi } from "vitest";
import { prepareKmarkModelViewers } from "../../../src/adapters/browser/browserModelRenderer";
import { getUiLanguage, LANGUAGES, setUiLanguage, t } from "../../../src/i18n";
import { readMarkdownFile } from "../../../src/infra/fileTransfer";
import { toCommandErrorMessage } from "../../../src/infra/tauriCommand";

const initialLanguage = getUiLanguage();
afterEach(() => {
  setUiLanguage(initialLanguage);
  vi.restoreAllMocks();
});

test("Vietnamese can be selected and restored from a change in another window", () => {
  const key = "kmark:ui:language:v1";
  expect(LANGUAGES.vi).toBe("Tiếng Việt");
  setUiLanguage("vi");
  expect(localStorage.getItem(key)).toBe("vi");
  expect(document.documentElement.lang).toBe("vi");
  expect(t("名前を付けて保存")).toBe("Lưu thành");
  setUiLanguage("ja");
  localStorage.setItem(key, "vi");
  window.dispatchEvent(new StorageEvent("storage", { key, newValue: "vi" }));
  expect(getUiLanguage()).toBe("vi");
  expect(t("言語")).toBe("Ngôn ngữ");
});

test("desktop errors, file confirmations and preview status use the active language and preserve user data", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {});
  const confirmOpen = vi.spyOn(window, "confirm").mockReturnValue(false);
  const file = new File([new Uint8Array(1024 * 1024)], "$&{size} 資料.md");
  for (const [language, printError, loadingError, question] of [
    ["en", "Printing failed.", "Could not load the 3D model", "Open the file?"],
    ["zh", "打印失败。", "无法加载 3D 模型", "是否打开文件？"],
    ["ko", "인쇄에 실패했습니다.", "3D 모델을 불러올 수 없습니다", "파일을 여시겠습니까?"],
    ["vi", "In thất bại.", "Không thể tải mô hình 3D", "Mở tệp này?"],
    ["ja", "印刷に失敗しました。", "3Dモデルを読み込めませんでした", "開きますか？"],
  ] as const) {
    setUiLanguage(language);
    expect(toCommandErrorMessage(null, "印刷に失敗しました。")).toBe(printError);
    expect(toCommandErrorMessage({ code: "print", message: "印刷に失敗しました。" }, "")).toBe(printError);
    expect(toCommandErrorMessage(new Error(file.name), "")).toBe(file.name);
    expect(await readMarkdownFile(file)).toBeNull();
    const prompt = confirmOpen.mock.calls[confirmOpen.mock.calls.length - 1][0];
    expect(prompt).toContain(file.name);
    expect(prompt).toContain(question);
    const host = document.createElement("div");
    host.innerHTML = '<div class="kmark-model-viewer" data-kmark-model-display-src="" data-kmark-model-alt="資料" '
      + 'data-kmark-model-source="資料.glb"><div class="kmark-model-status"></div></div>';
    const release = prepareKmarkModelViewers(host, { forceEagerLoading: true });
    expect(host.textContent).toContain(loadingError);
    expect(host.textContent).toContain("資料.glb");
    release();
  }
});
