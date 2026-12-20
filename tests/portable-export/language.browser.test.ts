import { expect, test } from "vitest";
import { getUiLanguage, setUiLanguage } from "../../src/i18n";
import { loadPortableViewerAssets } from "../../src/portable-viewer/loadPortableViewerAssets";

const examples = [
  ["ja", "ja", "ライト表示", "ダーク表示", "画像を取得できませんでした", "視点リセット", "3Dモデルを読み込めませんでした"],
  ["en", "en", "Switch to light mode", "Switch to dark mode", "Could not load the image.", "Reset view", "Could not load the 3D model"],
  ["zh", "zh-CN", "切换到浅色模式", "切换到深色模式", "无法加载图像。", "重置视角", "无法加载 3D 模型"],
  ["vi", "vi", "Chuyển sang chế độ sáng", "Chuyển sang chế độ tối", "Không thể tải hình ảnh.", "Đặt lại góc nhìn", "Không thể tải mô hình 3D"],
  ["ko", "ko", "라이트 모드로 전환", "다크 모드로 전환", "이미지를 불러오지 못했습니다.", "시점 초기화", "3D 모델을 불러올 수 없습니다"],
] as const;

test.each(examples)("portable viewer inherits %s even when opened with different preferences",
  async (language, tag, light, dark, error, reset, modelError) => {
    const before = getUiLanguage();
    const frame = document.createElement("iframe");
    try {
      setUiLanguage(language);
      const { script } = await loadPortableViewerAssets(true);
      expect(script).not.toMatch(/localStorage|useSyncExternalStore/u);
      setUiLanguage(language === "ja" ? "en" : "ja");
      document.body.append(frame);
      const doc = frame.contentDocument!;
      doc.documentElement.lang = "ja";
      doc.body.innerHTML = `
        <header><button id="kmark-theme-toggle"></button></header>
        <main class="markdown-body">
          <img data-kmark-asset-src="img">
          <div class="kmark-model-viewer" data-kmark-model-loading="eager" data-kmark-model-display-src="">
            <span class="kmark-model-status"></span>
          </div>
        </main>
        <script id="kmark-resources" type="application/json">
          [{"id":"img","fileName":"資料.png","blobId":null,"error":"画像を取得できませんでした"}]
        </script>`;
      const runtime = doc.createElement("script");
      runtime.textContent = script;
      doc.body.append(runtime);
      expect(doc.documentElement.lang).toBe(tag);
      const toggle = doc.querySelector("button")!;
      for (let i = 0; i < 2; i++) {
        const label = doc.documentElement.dataset.theme === "dark" ? light : dark;
        expect(toggle.title).toBe(label);
        expect(toggle.getAttribute("aria-label")).toBe(label);
        toggle.click();
      }
      expect(doc.querySelector(".kmark-portable-missing")?.textContent).toBe("資料.png — " + error);
      expect(doc.querySelector(".kmark-model-reset")?.textContent).toBe(reset);
      expect(doc.querySelector(".kmark-model-status")?.textContent).toBe(modelError);
    } finally {
      frame.remove();
      setUiLanguage(before);
    }
  });
