# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## Write what you mean. See the page beside it.

**kMark is a Markdown editor for print-ready documents and slide decks.**

[Try it in your browser](https://ki2neon.github.io/kMark/) · [Download the desktop app](https://github.com/Ki2Neon/kMark/releases) · [English help](https://ki2neon.github.io/kMark/help.html?lang=en)

### Preview Markdown as you type

![Typing headings, list items and bold text in Markdown updates the adjacent preview](docs/screenshots/overview.gif)

Start a line with `#` and a space for a heading, or `-` and a space for a list. You describe the structure in Markdown and see the result beside it as you type. That’s WYSIWYM (What You See Is What You Mean) in practice.

### Switch from A4 to B5 and print

![Changing the paper size from A4 to B5, switching to landscape and adjusting the margins before printing](docs/screenshots/paper.gif)

Press `F2` then `P` to open page setup. Switch from A4 to B5, turn the page sideways and adjust the margins in the preview. A5, Letter and custom sizes are also available. Settings stay in your `.md` file as HTML comments like `<!-- kmark … -->` and stay off the page when you print with `Ctrl+P`.

### Start with a sample and present full screen

![Creating slides from a template and advancing through them in a full-screen preview](docs/screenshots/slides.gif)

Open **Templates** and choose one of the eight slide decks among the 36 samples. Replace the text and figures, switch to paper view and press `F2` then `W`. In the new preview window, press `F` to go full screen.

[First document](#first-document) · [Text and paragraphs](#text-and-paragraphs) · [Code highlighting](#code-highlighting) · [Tables and diagrams](#tables-and-diagrams) · [3D and printing](#3d-and-printing) · [Shortcuts and help](#shortcuts-and-help) · [Desktop files](#desktop-files)

## First document

**Fully offline.** With local files and media, the desktop app takes you from first draft to print. Bring photos, video, diagrams and 3D models you can rotate into the same document.

- **[Download the desktop app](https://github.com/Ki2Neon/kMark/releases)** Windows x64 (`.exe` or `.msi`, requires WebView2), macOS (Apple silicon or Intel `.dmg`), Linux x64 (`.deb` or `.rpm`). Use the desktop app for relative paths to local files and REST or MCP integration.
  - The Windows x64 installers (`no-webview2`) require an existing WebView2 Runtime. If missing, install it separately from Microsoft before starting kMark. Microsoft offers an offline installer.
- **[Try it in your browser](https://ki2neon.github.io/kMark/)** No installation required. Browsers without direct write access download a copy when you save.

These examples cover the current source. Published builds may have fewer features. Screenshots show the Japanese interface. Use **Language** in the sidebar to choose English, Japanese, Simplified Chinese, Korean or Vietnamese.

Paste this into the editor. Look for a bold blue line and a table in the preview. Press `Ctrl+S` (`⌘+S` on macOS) to save a `.md` file. Automatic drafts are stored separately.

```markdown
# Shipping checklist

<!-- kmark font(size:14pt) color:#1769aa -->
**Check the contents before sealing the box.**

<!-- kmark ratio:1:2 -->
| Step | Next step |
| --- | --- |
| Inspect | Pack |
```

Change `14pt` to `18pt` to compare sizes. Keep the comment directly above the paragraph. A blank line cancels this one-time setting.

Find text with `Ctrl+F` and replace it with `Ctrl+Shift+F`. Link to `## Inspection` with `[Check the goods](#inspection)`. Use `## Inspection {#check}` and `[Check the goods](#check)` to keep the link stable when you rename the heading.

![Source and preview of a seaside field guide with a schedule, flowchart and checklist](docs/screenshots/editor.png)

## Text and paragraphs

### Reuse text colors, sizes and spacing

![Changing text color and size, adjusting detailed settings and applying a recent format to another selection](docs/screenshots/formatting.gif)

Select text to change its color or size on the toolbar. Open **More** to adjust details such as line spacing. To repeat a change, select another passage and choose the setting from **History**.

Apply `**bold**`, `*italics*`, `_underline_` or `~~strikethrough~~` to a selection or your next input. Clear direct formatting restores inherited styles. Undo with `Ctrl+Z`.

### Choose a value from the suggestions

![Opening suggestions for an existing parameter, choosing a value and accepting it](docs/screenshots/completion.gif)

Place the cursor inside a value and press `Ctrl+Space`. Use the arrow keys to choose an entry and `Enter` to accept it. To use `Tab` instead, change **Edit → Accept suggestion with**. The forms `font(size:14pt)` and `font_size:14pt` are equivalent.

**Underline with `Ctrl+U`.** By default `_word_` underlines and `__word__` makes text bold. Inside a word, use `pre<u>view</u>`. For standard Markdown italics, turn off **Use underscores for underline** in **Markdown syntax** settings.

For older documents that used `_word_` for italics, **More → Convert legacy italics** rewrites this markup as `*word*` throughout the document.

## Code highlighting

![Highlighted TypeScript and a color swatch next to a kMark color value](docs/screenshots/code.png)

The opening line names the language, here `typescript`. Use `Ctrl+Space` for language or code suggestions and `Enter` to accept one. In kMark settings, colors distinguish keys, values and nesting levels. Swatches show the actual colors.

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

### Insert a table and arrange paragraphs side by side

![Selecting rows and columns on a grid, placing paragraphs side by side and adjusting their widths](docs/screenshots/layout.gif)

Open **Insert** and choose the table dimensions on the grid. For side-by-side paragraphs, select the text, choose **Row layout** and set the widths with a ratio such as `ratio:1:2`.

Move between cells with `Tab`. Right-click to add rows or columns. Try `table_fit:shrink` for a table that runs past the page edge.

### Update a diagram by editing its code

![Syntax highlighting and a flowchart updating as the Mermaid source changes](docs/screenshots/diagrams.gif)

The editor highlights code such as TypeScript. Paste the Mermaid example below and rename a step. The flowchart updates in the preview. Fenced code blocks also support PlantUML and Graphviz (`dot`).

````markdown
```mermaid
flowchart LR
  A[Inspect] --> B[Pack]
```
````

In the first table, `ratio:1:2` makes the second column twice as wide as the first. For three equal columns use `ratio:1:1:1`. To fix the first width, use `ratio:80px:1:1`. The example below places two blocks side by side. Switch `layout:row` to `layout:col` in paper view to split the space left on this page vertically. Oversized content shrinks to fit.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
Inspect

Pack
<!-- kmark } -->
```

[Open the A5 sample](docs/ratio-example.md)

![The remaining page split 1 to 2 vertically, with an 82 px time column](docs/screenshots/ratio.png)

## 3D and printing

### Rotate a 3D model and play a video

![Rotating a pair of gears in the preview and playing a video of a sailboat](docs/screenshots/media.gif)

Use Markdown image syntax to include models and videos. Inspect the model from different angles and play the video in the preview. Printouts show a view of the model and a still frame from the video.

On desktop, put the files beside the `.md` file and type `![Part](part.glb)` or `![Sailboat](sea.webm)`.

![Landscape page with a header and page number](docs/screenshots/paper.png)

Switch the preview to paper mode to try the example below. Put `<!-- --- -->` on its own line for a page break. Press `Ctrl+P` to print or save as PDF where supported.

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
| Press `Ctrl+Shift+B` for the menu and `Ctrl+B` for bold. Press `F2` then `K` to change shortcuts. On macOS use `⌘` in place of `Ctrl`. | `F1` opens help in a separate window or tab. The same five languages are available. Search with `Ctrl+K` and copy an example. |

**Help → About kMark** shows the version and author. **Check for updates** asks GitHub for the latest stable desktop release. Install updates manually.

## Desktop files

- **Start with a memo.** In the menu set the startup document to Memo and choose a folder. The next regular launch creates a timestamped folder for the new `.md` and its imported media. Search saved memos by name or text.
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
