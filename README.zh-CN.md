# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## 写下心中所想。成稿，就在一旁。

**kMark 是一款用 Markdown 制作可打印文档和幻灯片的编辑器。**

[在浏览器中试用](https://ki2neon.github.io/kMark/) · [下载桌面版](https://github.com/Ki2Neon/kMark/releases) · [中文帮助](https://ki2neon.github.io/kMark/help.html?lang=zh)

### 边写 Markdown，边看排版效果

![在编辑区输入 Markdown 标题和正文，旁边的预览同步更新](docs/screenshots/overview.gif)

在行首输入 `#` 和一个空格，就能在右侧看到标题。用 Markdown 标明文档结构，随时查看排版效果，这就是 WYSIWYM（What You See Is What You Mean，所见即所思）。

### 从 A4 切换到 B5 再打印

![将纸张从 A4 改为 B5，切换到横向，调整页边距后打印](docs/screenshots/paper.gif)

依次按 `F2`、`P` 打开页面设置。从 A4 切换到 B5，改为横向并调整页边距，就能在预览中查看效果。还可选择 A5、Letter 或自定义尺寸。设置以 `<!-- kmark … -->` 这样的 HTML 注释保存在 `.md` 文件里，按 `Ctrl+P` 打印时不会显示。

### 从示例制作幻灯片并全屏演示

![从模板创建幻灯片，切换到全屏后逐页演示](docs/screenshots/slides.gif)

打开 **模板**，36 种示例中有 8 套幻灯片。选一套，换上自己的文字和数据，切换到纸张视图，依次按 `F2`、`W`。在新打开的预览窗口按 `F` 即可全屏演示。

[第一份文档](#第一份文档) · [文字与段落](#文字与段落) · [代码高亮](#代码高亮) · [表格与图示](#表格与图示) · [3D 与打印](#3d-与打印) · [快捷键与帮助](#快捷键与帮助) · [桌面文件管理](#桌面文件管理)

## 第一份文档

**完全离线。** 使用本地文件和素材，在桌面版中就能完成写作、预览和打印。照片、视频、图表和可旋转的 3D 模型都能放进同一份文档。

- **[下载桌面版](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` 或 `.msi`，需要 WebView2）、macOS（Apple 芯片或 Intel 版 `.dmg`）、Linux x64（`.deb` 或 `.rpm`）。本地文件的相对路径和 REST / MCP 集成请使用桌面版。
  - Windows x64 安装包（`no-webview2`）不含 WebView2 Runtime。如未安装，请在启动 kMark 前从 Microsoft 单独获取并安装。Microsoft 也提供离线安装包。
- **[在浏览器中试用](https://ki2neon.github.io/kMark/)** 无需安装。如果浏览器无法直接写回原文件，保存时会下载副本。

本文介绍当前源码中的功能。已发布版本可能有所不同。截图为日文界面。 在侧边栏的**语言**中选择简体中文、日语、英语、韩语或越南语。

将下例粘贴到编辑区，在预览中查看蓝色粗体和表格。按 `Ctrl+S`（macOS 用 `⌘+S`）保存为 `.md` 文件。自动保留的草稿单独存储。

```markdown
# 发货检查单

<!-- kmark font(size:14pt) color:#1769aa -->
**封箱前核对物品。**

<!-- kmark ratio:1:2 -->
| 工序 | 下一步 |
| --- | --- |
| 验货 | 包装 |
```

将 `14pt` 改为 `18pt` 比较字号。注释必须紧挨下一段，中间插入空行会取消这次格式设置。

按 `Ctrl+F` 搜索，按 `Ctrl+Shift+F` 替换。用 `[跳到验货](#验货)` 链接到标题 `## 验货`。如果标题可能改名，可用 `## 验货 {#check}` 和 `[跳转](#check)` 固定链接。

![海边观察笔记的源码与预览，包含日程表、流程图和任务清单](docs/screenshots/editor.png)

## 文字与段落

### 调整文字颜色和字号，重复使用格式

![修改文字颜色和字号，打开详细设置，再从历史记录将格式应用到另一段文字](docs/screenshots/formatting.gif)

选中文字后，在工具栏调整颜色或字号。在 **详细** 中还能调整行距。要重复使用某个设置，选中另一段文字，再从 **历史记录** 中选择该项。

将 `**粗体**`、`*斜体*`、`_下划线_` 或 `~~删除线~~` 应用于选区或接下来输入的文字。清除直接格式可恢复继承的样式。按 `Ctrl+Z` 撤销。

### 从候选列表中选择参数值

![打开参数的候选列表，选择并确认一个值](docs/screenshots/completion.gif)

将光标移回已有的值，按 `Ctrl+Space` 打开候选列表。用上下键选择，按 `Enter` 确认。也可在 **Edit → 确认补全的按键** 中改用 `Tab`。`font(size:14pt)` 和 `font_size:14pt` 含义相同。

**按 `Ctrl+U` 添加下划线。** 默认情况下，`_文字_` 表示下划线，`__文字__` 表示粗体。前后紧挨其他文字时可写成 `前<u>重点</u>后`。要恢复标准 Markdown 的斜体写法，请在 **Markdown 语法** 设置中关闭 **使用下划线字符标记下划线**。

如果旧文档中用 `_文字_` 表示斜体，可通过 **详细 → 转换旧版斜体语法** 将全文中的这种写法转换为 `*文字*`。

## 代码高亮

![高亮显示的 TypeScript 代码和 kMark 颜色值旁边的色块](docs/screenshots/code.png)

首行的 `typescript` 指定代码语言。按 `Ctrl+Space` 查看语言或代码候选项，按 `Enter` 确认。kMark 参数的键、值和括号层级以不同颜色显示，颜色值旁还有色块。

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

编辑区、预览、打印和便携 HTML 都会保留代码高亮。在侧边栏的 **代码块** 中调整输入辅助，或离线导入可独立使用的 `.tmLanguage.json` 文件。

## 表格与图示

### 选择表格行列数，并排放置段落

![在网格中选择表格的行列数，再将段落横向排列并调整宽度比例](docs/screenshots/layout.gif)

打开 **插入**，在网格中选择表格的行数和列数。要让段落并排显示，选中段落，选择 **横向排列**，再用 `ratio:1:2` 等比例设置左右宽度。

按 `Tab` 移动到下一单元格，右键可添加行或列。表格超出纸张宽度时，试试 `table_fit:shrink`。

### 修改代码，同步更新图示

![查看代码高亮效果，编辑 Mermaid 源码并预览更新后的流程图](docs/screenshots/diagrams.gif)

粘贴下面的示例，在高亮显示的 Mermaid 代码中修改工序名称，预览中的流程图就会更新。代码块还支持 PlantUML 和 Graphviz（`dot`）。

````markdown
```mermaid
flowchart LR
  A[验货] --> B[包装]
```
````

第一个表格中的 `ratio:1:2` 让第二列宽度为第一列的两倍。三列等宽用 `ratio:1:1:1`，固定首列宽度用 `ratio:80px:1:1`。下例左右排列两个区块。在纸张视图中将 `layout:row` 改为 `layout:col`，即可按比例上下分配当前页的剩余空间，放不下的内容会自动缩小。

```markdown
<!-- kmark { layout:row ratio:1:2 -->
验货

包装
<!-- kmark } -->
```

[打开 A5 示例](docs/ratio-example.md)

![将页面剩余高度按 1 比 2 上下分配，时间列固定为 82px](docs/screenshots/ratio.png)

## 3D 与打印

### 旋转 3D 模型，播放视频

![在预览中旋转一组齿轮的 3D 模型并播放帆船视频](docs/screenshots/media.gif)

用 Markdown 图片语法插入模型和视频，就能在预览中从不同角度查看模型、播放视频。打印时会显示模型视图和视频静帧。

在桌面版中，将 `part.glb` 放在 `.md` 文件旁，输入 `![零件](part.glb)`，即可在预览中旋转模型。

![带有页眉和页码的横向纸张预览](docs/screenshots/paper.png)

切换到纸张预览查看下例。将 `<!-- --- -->` 单独放在一行即可分页。按 `Ctrl+P` 打印，打印对话框支持时可另存为 PDF。

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# 发货检查单

封箱前核对物品。
<!-- kmark } -->
```

**离线分享。** 在桌面版中依次按 `F2`、`X`，将图示、视频和交互式模型打包成一个 HTML 文件。保存前核对清单，链接的本地文件即使位于文档文件夹外也会作为附件打包。用电脑浏览器打开生成的 `.html`。

## 快捷键与帮助

| **使用键盘** | **查找示例** |
| --- | --- |
| ![保存、打印和导出 HTML 的快捷键设置](docs/screenshots/shortcuts.png) | ![带有搜索框和四种语言选项的帮助入门页](docs/screenshots/help.png) |
| `Ctrl+Shift+B` 打开菜单，`Ctrl+B` 切换粗体。依次按 `F2`、`K` 修改快捷键。macOS 用 `⌘` 代替 `Ctrl`。 | 按 `F1` 在新窗口或标签页打开帮助。帮助也支持这五种语言，可按 `Ctrl+K` 搜索并复制示例。 |

在 **帮助 → 关于 kMark** 中查看版本和作者。点击 **检查更新** 可向 GitHub 查询桌面端最新正式版。更新需手动安装。

## 桌面文件管理

- **启动时创建备忘录。** 在菜单中把启动文档设为备忘录并选择保存文件夹。下次正常启动时会在以日期和时间命名的独立文件夹中创建 `.md`。导入的媒体也保存在此文件夹中。可按文件名或正文搜索已保存的备忘录。
- **处理外部更改。** 如果没有未保存的编辑，外部修改会自动重新加载。发生冲突时，可加载外部版本、用当前编辑覆盖，或取消。

## 参考资料

以下详细指南为日文版。应用内可查看简体中文帮助。

[操作指南](docs/usage.md) · [用户手册](Manual/kmark-user-manual.md) · [参数列表](Manual/kmark-parameter-reference.md) · [旧语法迁移](Manual/kmark-parameter-reference.md#旧記法からの移行)

[外部 API 与 MCP](docs/external-api-mcp.md) · [开发](docs/development.md) · [测试](docs/testing.md) · [MIT 许可证](LICENSE) · [第三方许可声明](THIRD-PARTY-NOTICES.md)

[使用条款与免责声明](public/licenses/terms-zh-CN.txt) · [隐私政策](public/licenses/privacy-zh-CN.txt)

文档编辑在本机进行。使用在线网页版或加载文档中的远程资源时会发起网络请求。

## 还在打磨。

kMark 由我一个人开发。我也还在学习，难免有些地方用起来不太顺手。

我想把它做成最好的写作工具。所以我会一直改，一点一点，让它更好用。
