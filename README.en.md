# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Write what you mean. See the page beside it.

**Write in Markdown. Print directly on A4 or B5.**

[Try it in your browser](https://ki2neon.github.io/kMark/) · [Download the desktop app](https://github.com/Ki2Neon/kMark/releases) · [English help](https://ki2neon.github.io/kMark/help.html?lang=en)

![kMark demo showing A4 page setup, text formatting, tables, diagrams, code, a rotating 3D model and print preview](docs/screenshots/overview.gif)

**A chapter starts with `#`.** Mark a heading or a table and watch the page take shape beside your words. That’s WYSIWYM (What You See Is What You Mean).

**The page setup lives in your `.md` file.** Choose A4, A5, B5, Letter or another paper size. Set the orientation and margins. kMark keeps the settings in HTML comments like `<!-- kmark … -->`. They stay with the text and off the printed page.

**Fully offline.** With local files and media, the desktop app takes you from first draft to print. Bring photos, video, diagrams and 3D models you can rotate into the same document.

[First document](#first-document) · [Text and paragraphs](#text-and-paragraphs) · [Code highlighting](#code-highlighting) · [Tables and diagrams](#tables-and-diagrams) · [3D and printing](#3d-and-printing) · [Shortcuts and help](#shortcuts-and-help) · [Desktop files](#desktop-files)

## First document

- **[Download the desktop app](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` or `.msi`, requires WebView2), macOS (Apple silicon or Intel `.dmg`), Linux x64 (`.deb` or `.rpm`). Use the desktop app for relative paths to local files and REST or MCP integration.
  - The Windows x64 installers (`no-webview2`) require an existing WebView2 Runtime. If missing, install it separately from Microsoft before starting kMark. Microsoft offers an offline installer.
- **[Try it in your browser](https://ki2neon.github.io/kMark/)** No installation required. Browsers without direct write access download a copy when you save.

These examples cover the current source. Published builds may have fewer features. Screenshots show the Japanese interface. Use **Language** in the sidebar to choose English, Japanese, Simplified Chinese or Korean.

Paste this into the editor. Look for a bold blue line and a table in the preview. Press `Ctrl+S` (`⌘+S` on macOS) to save a `.md` file. Automatic drafts are stored separately.

```markdown
# Shipping checklist

<!-- kmark font(size:14pt) color:#1769aa -->
**Check the contents before sealing the box.**

<!-- kmark ratio:1,2 -->
| Step | Next step |
| --- | --- |
| Inspect | Pack |
```

Change `14pt` to `18pt` to compare sizes. Keep the comment directly above the paragraph. A blank line cancels this one-time setting.

Find text with `Ctrl+F` and replace it with `Ctrl+Shift+F`. Link to `## Inspection` with `[Check the goods](#inspection)`. Use `## Inspection {#check}` and `[Check the goods](#check)` to keep the link stable when you rename the heading.

![Source and preview of a seaside field guide with a schedule, flowchart and checklist](docs/screenshots/editor.png)

## Text and paragraphs

| **Format a selection** | **Edit the source** |
| --- | --- |
| ![Text selection with the toolbar color palette open](docs/screenshots/toolbar.png) | ![Completion choices for font weight in the source](docs/screenshots/completion.png) |
| Apply `**bold**`, `*italics*`, `_underline_` or `~~strikethrough~~` to a selection or your next input. Clear direct formatting restores inherited styles. Undo with `Ctrl+Z`. | `font(size:14pt)` and `font_size:14pt` mean the same thing. Click inside a value to see alternatives, then press `Tab` to accept one. |

**Underline with `Ctrl+U`.** By default `_word_` underlines and `__word__` makes text bold. Inside a word, use `pre<u>view</u>`. For standard Markdown italics, turn off **Use underscores for underline** in **Markdown syntax** settings.

For older documents that used `_word_` for italics, **More → Convert legacy italics** rewrites this markup as `*word*` throughout the document.

## Code highlighting

![Highlighted TypeScript and a color swatch next to a kMark color value](docs/screenshots/code.png)

The opening line names the language, here `typescript`. Use `Ctrl+Space` for language or code suggestions and `Tab` to accept one. In kMark settings, colors distinguish keys, values and nesting levels. Swatches show the actual colors.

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

Code highlighting carries through the editor, preview, print and portable HTML. In **Code blocks** in the sidebar, adjust typing aids or import a self-contained `.tmLanguage.json` file offline.

## Tables and diagrams

| **Adjust a table** | **Keep diagrams in the file** |
| --- | --- |
| ![Markdown for merged cells beside a pottery class timetable](docs/screenshots/table.png) | ![Mermaid diagram of coffee roasting and shipping with a checklist](docs/screenshots/diagrams.png) |
| Move between cells with `Tab`. Right-click to add rows or columns. Try `table_fit:shrink` for a table that runs past the page edge. | Render Mermaid, PlantUML or Graphviz (`dot`) from fenced code. Paste this example and change a step to update the diagram. |

````markdown
```mermaid
flowchart LR
  A[Inspect] --> B[Pack]
```
````

In the first table, `ratio:1,2` makes the second column twice as wide as the first. For three equal columns use `ratio:1,1,1`. To fix the first width, use `ratio:80px,1,1`. The example below places two blocks side by side. Switch `layout:row` to `layout:col` in paper view to split the space left on this page vertically. Oversized content shrinks to fit.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
Inspect

Pack
<!-- kmark } -->
```

[Open the A5 sample](docs/ratio-example.md)

![The remaining page split 1 to 2 vertically, with an 82 px time column](docs/screenshots/ratio.png)

## 3D and printing

| **Inspect a 3D part** | **Print to size** |
| --- | --- |
| ![3D assembly of two gears with 16 and 24 teeth](docs/screenshots/model.png) | ![Landscape page with a header and page number](docs/screenshots/paper.png) |
| On desktop, put `part.glb` beside the `.md` file and type `![Part](part.glb)`. Rotate the model in the preview to inspect it. | Switch the preview to paper mode to try the example below. Put `<!-- --- -->` on its own line for a page break. Press `Ctrl+P` to print or save as PDF where supported. |

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# Shipping checklist

Check the contents before sealing the box.
<!-- kmark } -->
```

**Share offline.** On desktop, press `F2` then `X` to package diagrams, videos and interactive models in one portable HTML file. Check the file list before saving. Links to local files can include attachments from outside the document folder. Open the resulting `.html` in a desktop browser.

## Shortcuts and help

| **Use the keyboard** | **Find an example** |
| --- | --- |
| ![Key bindings for saving, printing and exporting HTML](docs/screenshots/shortcuts.png) | ![Getting started in Help with search and four language choices](docs/screenshots/help.png) |
| Press `Ctrl+Shift+B` for the menu and `Ctrl+B` for bold. Press `F2` then `K` to change shortcuts. On macOS use `⌘` in place of `Ctrl`. | `F1` opens help in a separate window or tab. The same four languages are available. Search with `Ctrl+K` and copy an example. |

## Desktop files

- **Start with a memo.** In the menu set the startup document to Memo and choose a folder. The next regular launch creates a timestamped `.md`. Search saved memos by name or text.
- **Resolve outside edits.** Unedited files reload automatically. If you have unsaved changes, choose to load the external file, overwrite it with your edits or cancel.

## Resources

The detailed guides below are in Japanese. The in-app help is available in English.

[User guide](docs/usage.md) · [Manual](Manual/kmark-user-manual.md) · [Parameter reference](Manual/kmark-parameter-reference.md) · [Migration](Manual/kmark-parameter-reference.md#旧記法からの移行)

[External API and MCP](docs/external-api-mcp.md) · [Development](docs/development.md) · [Testing](docs/testing.md) · [MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)

[Terms of use and warranty notice](public/licenses/terms-en.txt) · [Privacy notice](public/licenses/privacy-en.txt)

Editing runs on your device. Using the hosted web app or loading remote content makes network requests.

## Still a work in progress.

I build kMark on my own. I’m still learning, and you’ll probably find a few quirks.

I want to make the best writing tool I can. So I’ll keep fixing things. And keep making it better.
