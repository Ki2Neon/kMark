# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## 寫下心中所想。成品，就在身旁。

**kMark 是一款可用 Markdown 製作列印文件與投影片的編輯器。**

[在瀏覽器試用](https://ki2neon.github.io/kMark/) · [下載桌面版](https://github.com/Ki2Neon/kMark/releases) · [簡體中文說明](https://ki2neon.github.io/kMark/help.html?lang=zh)

### 一邊寫 Markdown，一邊看排版效果

![輸入 Markdown 標題與內文，旁邊的預覽隨即更新](docs/screenshots/overview.gif)

在行首輸入 `#` 和一個空格，就能在右側看到標題。用 Markdown 標示文件結構，隨時查看排版效果，這就是 WYSIWYM（What You See Is What You Mean，所見即所思）。

### 從 A4 改成 B5 再列印

![將紙張從 A4 改為 B5，切換為橫向並調整邊界後列印](docs/screenshots/paper.gif)

依序按 `F2`、`P` 開啟頁面設定。將 A4 改為 B5，切換至橫向並調整邊界，即可預覽排版效果。也能選用 A5、Letter 或自訂尺寸。設定以 `<!-- kmark … -->` 這類 HTML 註解儲存在 `.md` 檔案裡，按 `Ctrl+P` 列印時不會顯示。

### 從範例製作投影片，以全螢幕播放

![用範本建立投影片，在全螢幕預覽中逐頁播放](docs/screenshots/slides.gif)

開啟範本庫，36 種範例中有 8 套投影片。選一套，換上自己的文字與數據，切換至紙張檢視，再依序按 `F2`、`W`。在新開的預覽視窗按 `F` 即可全螢幕播放。

[第一份文件](#第一份文件) · [文字與段落](#文字與段落) · [程式碼醒目提示](#程式碼醒目提示) · [表格與圖解](#表格與圖解) · [3D 與列印](#3d-與列印) · [快速鍵與說明](#快速鍵與說明) · [桌面版檔案管理](#桌面版檔案管理)

## 第一份文件

**完全離線。** 桌面版搭配本機檔案與素材，就能從寫作、預覽一路到列印。照片、影片、圖表和能旋轉的 3D 模型都能放在同一份文件。

- **[下載桌面版](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` 或 `.msi`，需要 WebView2）、macOS（Apple 晶片或 Intel 版 `.dmg`）、Linux x64（`.deb` 或 `.rpm`）。使用本機檔案相對路徑或整合 REST / MCP 時，請選桌面版。
  - Windows x64 安裝程式（`no-webview2`）不含 WebView2 Runtime。若尚未安裝，請先向 Microsoft 取得並安裝，再啟動 kMark。Microsoft 也提供離線安裝程式。
- **[在瀏覽器試用](https://ki2neon.github.io/kMark/)** 免安裝。若瀏覽器無法直接寫回原檔，儲存時會下載副本。

本頁介紹目前原始碼的功能，已發布的版本可能有所不同。畫面擷取自日文介面。 從側邊欄的**語言**選項選擇簡體中文、日文、英文、韓文或越南文。

將下例貼到編輯區，確認預覽出現藍色粗體和表格。按 `Ctrl+S`（macOS 為 `⌘+S`）另存 `.md` 檔。自動保留的草稿會分開儲存。

```markdown
# 出貨檢查表

<!-- kmark font(size:14pt) color:#1769aa -->
**封箱前核對內容物。**

<!-- kmark ratio:1:2 -->
| 作業 | 下一步 |
| --- | --- |
| 驗貨 | 包裝 |
```

將 `14pt` 改成 `18pt` 比較字級。註解要緊接在段落上方，中間留空行就會取消這次格式設定。

`Ctrl+F` 可搜尋，`Ctrl+Shift+F` 可取代。用 `[前往驗貨](#驗貨)` 連到標題 `## 驗貨`。若標題可能更名，可指定 `## 驗貨 {#check}`，並用 `[前往](#check)` 連結。

![海邊觀察筆記的原始碼與預覽，包含行程表、流程圖和工作清單](docs/screenshots/editor.png)

## 文字與段落

### 調整文字色彩與字級，重複使用格式

![調整文字色彩和字級，開啟詳細設定，再從歷程記錄將格式套用至另一段文字](docs/screenshots/formatting.gif)

選取文字後，從工具列調整色彩或字級。開啟詳細設定還能調整行距。要沿用某項設定，選取另一段文字，再從歷程記錄選取該項。

將 `**粗體**`、`*斜體*`、`_底線_` 或 `~~刪除線~~` 套用到選取的文字或接著輸入的文字。清除直接格式可回復繼承的樣式。按 `Ctrl+Z` 復原。

### 從建議清單選取參數值

![開啟參數的建議清單，選取並確認數值](docs/screenshots/completion.gif)

將游標移回現有的值，按 `Ctrl+Space` 開啟建議清單。用上下方向鍵選取，按 `Enter` 確認。也能在 **Edit** 設定中將確認鍵改成 `Tab`。`font(size:14pt)` 與 `font_size:14pt` 的意義相同。

**按 `Ctrl+U` 加上底線。** 預設以 `_文字_` 加上底線，`__文字__` 表示粗體。前後緊接其他文字時，可以寫成 `前<u>重點</u>後`。如要回復標準 Markdown 的斜體寫法，請到 Markdown 語法設定關閉以底線字元加上底線的選項。

如果舊文件中用 `_文字_` 表示斜體，可從工具列的進階設定將整份文件的舊版斜體寫法轉為 `*文字*`。

## 程式碼醒目提示

![以不同色彩標示的 TypeScript 程式碼，以及 kMark 色彩值旁的色票](docs/screenshots/code.png)

第一行的 `typescript` 指定程式語言。按 `Ctrl+Space` 查看語言或程式碼建議，按 `Enter` 確認。kMark 會用顏色區分參數名稱、值和括號層次，並在色彩值旁顯示色票。

````markdown
<!-- kmark font(size:13pt weight:bold) color:#117464 -->
TypeScript

```typescript
function total(prices: number[]): number {
  return prices.reduce((sum, price) => sum + price, 0)
}

console.log(total([450, 1200, 800])) // 2450
```
````

編輯區、預覽、列印與可攜式 HTML 都會保留程式碼的色彩標示。在側邊欄的程式碼區塊設定中，可調整輸入輔助或離線匯入能獨立使用的 `.tmLanguage.json` 檔案。

## 表格與圖解

### 選取表格大小，並排顯示段落

![在方格中選取表格的列數和欄數，再並排顯示段落並調整寬度比例](docs/screenshots/layout.gif)

開啟插入選單，在方格中選取表格的列數和欄數。若要並排顯示段落，選取段落後套用橫向排列，再用 `ratio:1:2` 等比例設定左右寬度。

按 `Tab` 移到下一個儲存格，按右鍵可新增列或欄。表格超出紙張寬度時，可試用 `table_fit:shrink`。

### 修改程式碼，同步更新圖解

![檢視程式碼的色彩標示，編輯 Mermaid 原始碼並預覽更新後的流程圖](docs/screenshots/diagrams.gif)

貼上下方範例，在以色彩標示的 Mermaid 程式碼中修改步驟名稱，預覽中的流程圖就會更新。程式碼區塊也支援 PlantUML 和 Graphviz（`dot`）。

````markdown
```mermaid
flowchart LR
  A[驗貨] --> B[包裝]
```
````

第一個表格的 `ratio:1:2` 會讓第二欄寬度為第一欄的兩倍。三欄等寬用 `ratio:1:1:1`，固定首欄寬度用 `ratio:80px:1:1`。下例將兩個區塊並排。在紙張檢視中將 `layout:row` 改成 `layout:col`，即可按比例上下分配目前頁面剩餘的空間，放不下的內容會自動縮小。

```markdown
<!-- kmark { layout:row ratio:1:2 -->
驗貨

包裝
<!-- kmark } -->
```

[開啟 A5 範例](docs/ratio-example.md)

![將頁面剩餘高度依 1 比 2 上下分配，時間欄固定為 82px](docs/screenshots/ratio.png)

## 3D 與列印

### 旋轉 3D 模型，播放影片

![在預覽中旋轉一組齒輪的 3D 模型並播放帆船影片](docs/screenshots/media.gif)

用 Markdown 圖片語法插入模型和影片，就能在預覽中從不同角度檢視模型、播放影片。列印時會顯示模型的視角與影片的靜態影像。

使用桌面版時，將 `part.glb` 和 `.md` 放在同一資料夾。輸入 `![零件](part.glb)`，即可在預覽中旋轉模型。

![含頁首和頁碼的橫向紙張預覽](docs/screenshots/paper.png)

切換到紙張預覽查看下例。將 `<!-- --- -->` 單獨放在一行即可分頁。按 `Ctrl+P` 列印，若系統支援也能另存為 PDF。

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# 出貨檢查表

封箱前核對內容物。
<!-- kmark } -->
```

**離線分享。** 桌面版依序按 `F2`、`X`，將圖解、影片和互動式模型匯出成單一 HTML 檔。請先檢查清單，連結到的本機檔案即使在文件資料夾之外也會一併附上。以電腦瀏覽器開啟匯出的 `.html`。

## 快速鍵與說明

| **使用鍵盤** | **查找範例** |
| --- | --- |
| ![儲存、列印與匯出 HTML 的快速鍵設定](docs/screenshots/shortcuts.png) | ![含搜尋框與四種語言選項的說明入門頁](docs/screenshots/help.png) |
| 按 `Ctrl+Shift+B` 開啟選單，`Ctrl+B` 切換粗體。依序按 `F2`、`K` 即可自訂快速鍵。macOS 以 `⌘` 取代 `Ctrl`。 | 按 `F1` 在新視窗或分頁開啟說明。說明同樣支援這五種語言，按 `Ctrl+K` 即可搜尋並複製範例。 |

在 **幫助 → 關於 kMark** 中查看版本和作者。按下 **檢查更新** 可向 GitHub 查詢桌面版最新正式版本。更新需手動安裝。

## 桌面版檔案管理

- **啟動時新增備忘錄。** 在選單中將啟動文件設為備忘錄，指定儲存資料夾。下次正常啟動時會在以日期時間命名的獨立資料夾中建立 `.md`。匯入的媒體也會儲存在同一個資料夾中。已儲存的備忘錄可依檔名或內文搜尋。
- **處理外部變更。** 若沒有尚未儲存的編輯內容，檔案會自動重新載入。發生衝突時，可選擇載入外部版本、以目前編輯內容覆寫，或取消。

## 參考資料

以下詳細指南以日文撰寫，應用程式內另有簡體中文說明。

[操作指南](docs/usage.md) · [使用手冊](Manual/kmark-user-manual.md) · [參數一覽](Manual/kmark-parameter-reference.md) · [舊語法移轉](Manual/kmark-parameter-reference.md#旧記法からの移行)

[外部 API 與 MCP](docs/external-api-mcp.md) · [開發](docs/development.md) · [測試](docs/testing.md) · [MIT 授權條款](LICENSE) · [第三方授權聲明](THIRD-PARTY-NOTICES.md)

[使用條款與免責聲明](public/licenses/terms-zh-TW.txt) · [隱私權政策](public/licenses/privacy-zh-TW.txt)

文件在本機編輯。使用線上網頁版或載入文件中的遠端資源時會發出網路請求。

## 還沒完成。

kMark 是我一個人開發的。我還在學，有些地方用起來難免有點怪。

我想做出最好的寫作工具。所以，我會一直修，一點一點，讓它更好。
