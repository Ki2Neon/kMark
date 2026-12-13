# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## 写下心中所想。成稿，就在一旁。

**用 Markdown 写作。A4、B5，直接打印。**

[在浏览器中试用](https://ki2neon.github.io/kMark/) · [下载桌面版](https://github.com/Ki2Neon/kMark/releases) · [中文帮助](https://ki2neon.github.io/kMark/help.html?lang=zh)

![kMark 操作演示，从设置 A4 纸张到调整文字样式、插入表格、图表、代码和 3D 模型，再到打印预览](docs/screenshots/overview.gif)

**一章，从一个 `#` 开始。** 用 Markdown 标出标题和表格，身旁的页面便渐渐成形。这就是 WYSIWYM（What You See Is What You Mean，所见即所思）。

**连页边距也保存在同一个 `.md` 文件里。** 选择 A4、A5、B5、Letter 等纸张大小，调整方向和页边距。kMark 将这些设置和文字颜色写入 `<!-- kmark … -->` 这样的 HTML 注释，随正文保存。注释不会打印出来。

**完全离线。** 使用本地文件和素材，在桌面版中就能完成写作、预览和打印。照片、视频、图表和可旋转的 3D 模型都能放进同一份文档。

[第一份文档](#第一份文档) · [文字与段落](#文字与段落) · [代码高亮](#代码高亮) · [表格与图示](#表格与图示) · [3D 与打印](#3d-与打印) · [快捷键与帮助](#快捷键与帮助) · [桌面文件管理](#桌面文件管理)

## 第一份文档

- **[下载桌面版](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` 或 `.msi`，需要 WebView2）、macOS（Apple 芯片或 Intel 版 `.dmg`）、Linux x64（`.deb` 或 `.rpm`）。本地文件的相对路径和 REST / MCP 集成请使用桌面版。
  - Windows x64 安装包（`no-webview2`）不含 WebView2 Runtime。如未安装，请在启动 kMark 前从 Microsoft 单独获取并安装。Microsoft 也提供离线安装包。
- **[在浏览器中试用](https://ki2neon.github.io/kMark/)** 无需安装。如果浏览器无法直接写回原文件，保存时会下载副本。

本文介绍当前源码中的功能。已发布版本可能有所不同。截图为日文界面。 在侧边栏的**语言**中选择简体中文、日语、英语或韩语。

将下例粘贴到编辑区，在预览中查看蓝色粗体和表格。按 `Ctrl+S`（macOS 用 `⌘+S`）保存为 `.md` 文件。自动保留的草稿单独存储。

```markdown
# 发货检查单

<!-- kmark font(size:14pt) color:#1769aa -->
**封箱前核对物品。**

<!-- kmark ratio:1,2 -->
| 工序 | 下一步 |
| --- | --- |
| 验货 | 包装 |
```

将 `14pt` 改为 `18pt` 比较字号。注释必须紧挨下一段，中间插入空行会取消这次格式设置。

按 `Ctrl+F` 搜索，按 `Ctrl+Shift+F` 替换。用 `[跳到验货](#验货)` 链接到标题 `## 验货`。如果标题可能改名，可用 `## 验货 {#check}` 和 `[跳转](#check)` 固定链接。

![海边观察笔记的源码与预览，包含日程表、流程图和任务清单](docs/screenshots/editor.png)

## 文字与段落

| **设置选中文字的格式** | **直接编辑源文** |
| --- | --- |
| ![选中文字后打开工具栏的文字颜色面板](docs/screenshots/toolbar.png) | ![在源码中补全字体粗细的候选值](docs/screenshots/completion.png) |
| 将 `**粗体**`、`*斜体*`、`_下划线_` 或 `~~删除线~~` 应用于选区或接下来输入的文字。清除直接格式可恢复继承的样式。按 `Ctrl+Z` 撤销。 | `font(size:14pt)` 与 `font_size:14pt` 含义相同。点击现有值的中间位置查看候选项，按 `Tab` 确认。 |

**按 `Ctrl+U` 添加下划线。** 默认情况下，`_文字_` 表示下划线，`__文字__` 表示粗体。前后紧挨其他文字时可写成 `前<u>重点</u>后`。要恢复标准 Markdown 的斜体写法，请在 **Markdown 语法** 设置中关闭 **使用下划线字符标记下划线**。

如果旧文档中用 `_文字_` 表示斜体，可通过 **详细 → 转换旧版斜体语法** 将全文中的这种写法转换为 `*文字*`。

## 代码高亮

![高亮显示的 TypeScript 代码和 kMark 颜色值旁边的色块](docs/screenshots/code.png)

首行的 `typescript` 指定代码语言。按 `Ctrl+Space` 查看语言或代码候选项，按 `Tab` 确认。kMark 参数的键、值和括号层级以不同颜色显示，颜色值旁还有色块。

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

| **调整表格** | **用文本维护图示** |
| --- | --- |
| ![陶艺课时间表和跨行、跨列合并单元格的语法](docs/screenshots/table.png) | ![从咖啡烘焙到发货的 Mermaid 流程图和核对清单](docs/screenshots/diagrams.png) |
| 按 `Tab` 移动到下一单元格，右键可添加行或列。表格超出纸张宽度时，试试 `table_fit:shrink`。 | 支持从代码块绘制 Mermaid、PlantUML 和 Graphviz（`dot`）。粘贴下例，修改工序名称即可更新图示。 |

````markdown
```mermaid
flowchart LR
  A[验货] --> B[包装]
```
````

第一个表格中的 `ratio:1,2` 让第二列宽度为第一列的两倍。三列等宽用 `ratio:1,1,1`，固定首列宽度用 `ratio:80px,1,1`。下例左右排列两个区块。在纸张视图中将 `layout:row` 改为 `layout:col`，即可按比例上下分配当前页的剩余空间，放不下的内容会自动缩小。

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
验货

包装
<!-- kmark } -->
```

[打开 A5 示例](docs/ratio-example.md)

![将页面剩余高度按 1 比 2 上下分配，时间列固定为 82px](docs/screenshots/ratio.png)

## 3D 与打印

| **查看三维零件** | **按纸张尺寸打印** |
| --- | --- |
| ![16 齿和 24 齿齿轮组合的 3D 模型](docs/screenshots/model.png) | ![带有页眉和页码的横向纸张预览](docs/screenshots/paper.png) |
| 在桌面版中，将 `part.glb` 放在 `.md` 文件旁，输入 `![零件](part.glb)`，即可在预览中旋转模型。 | 切换到纸张预览查看下例。将 `<!-- --- -->` 单独放在一行即可分页。按 `Ctrl+P` 打印，打印对话框支持时可另存为 PDF。 |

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
| `Ctrl+Shift+B` 打开菜单，`Ctrl+B` 切换粗体。依次按 `F2`、`K` 修改快捷键。macOS 用 `⌘` 代替 `Ctrl`。 | 按 `F1` 在新窗口或标签页打开帮助。帮助也支持这四种语言，可按 `Ctrl+K` 搜索并复制示例。 |

## 桌面文件管理

- **启动时创建备忘录。** 在菜单中把启动文档设为备忘录并选择保存文件夹。下次正常启动时会创建以日期和时间命名的 `.md`。可按文件名或正文搜索已保存的备忘录。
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
