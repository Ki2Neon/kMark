# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

**把 Markdown 笔记整理成带图表和页码的讲义。**

在 kMark 中，可以一边编辑源文，一边查看打印版式。工具栏会将 `**粗体**` 直接写入 `.md` 文件，文字颜色和页面设置则保存在 kMark 注释中，方便微调数值或对比版本。

[在浏览器中试用](https://ki2neon.github.io/kMark/) · [下载桌面版](https://github.com/Ki2Neon/kMark/releases) · [中文帮助](https://ki2neon.github.io/kMark/help.html?lang=zh)

![海边观察笔记的源码与预览，包含日程表、流程图和任务清单](docs/screenshots/editor.png)

[第一份文档](#第一份文档) · [文字与段落](#文字与段落) · [表格与图示](#表格与图示) · [3D 与打印](#3d-与打印) · [快捷键与帮助](#快捷键与帮助) · [桌面文件管理](#桌面文件管理)

## 第一份文档

- **[下载桌面版](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` 或 `.msi`，需要 WebView2）、macOS（Apple 芯片或 Intel 版 `.dmg`）、Linux x64（`.AppImage`、`.deb` 或 `.rpm`）。本地文件的相对路径和 REST / MCP 集成请使用桌面版。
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

## 文字与段落

| **设置选中文字的格式** | **直接编辑源文** |
| --- | --- |
| ![选中文字后打开工具栏的文字颜色面板](docs/screenshots/toolbar.png) | ![在源码中补全字体粗细的候选值](docs/screenshots/completion.png) |
| `**粗体**`、`*斜体*`、`~~删除线~~` 作用于选区或接下来输入的文字。清除直接格式会移除这些标记和行内 kMark 样式，恢复继承的样式。按 `Ctrl+Z` 撤销。 | `font(size:14pt)` 与 `font_size:14pt` 含义相同。点击现有值的中间位置查看候选项，按 `Tab` 确认。 |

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
