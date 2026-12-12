# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

**Markdownで書いた作業メモを、図表入りの配布資料に。**

kMarkは、原稿と印刷時の仕上がりを並べて確認できるエディター。ツールバーで太字にすると `.md` に `**太字**`、文字色や用紙設定は kMark コメントとして残る。後から数値を調整したり、変更箇所を比較したりできる。

[ブラウザで試す](https://ki2neon.github.io/kMark/) · [デスクトップ版を入手](https://github.com/Ki2Neon/kMark/releases) · [日本語ヘルプ](https://ki2neon.github.io/kMark/help.html?lang=ja)

![海辺の観察ノートのMarkdownと、時刻表・フロー図・チェックリストを並べたプレビュー](docs/screenshots/editor.png)

[最初の文書](#最初の文書) · [文字と段落の書式](#文字と段落の書式) · [表と図](#表と図) · [3Dと印刷](#3dと印刷) · [ショートカットとヘルプ](#ショートカットとヘルプ) · [デスクトップでのファイル管理](#デスクトップでのファイル管理)

## 最初の文書

- **[デスクトップ版を入手](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` / `.msi`、WebView2 必須）、macOS（Apple Silicon / Intel の `.dmg`）、Linux x64（`.AppImage` / `.deb` / `.rpm`）。ローカル素材の相対パスや REST / MCP 連携に対応。
- **[ブラウザで試す](https://ki2neon.github.io/kMark/)** インストール不要。ファイルに直接上書きできないブラウザでは、保存時にダウンロードされる。

このページは開発中の機能を含む。公開版で使える機能はバージョンにより異なる。サイドバーの **言語** で日本語・英語・簡体字中国語・韓国語を選べる。

次の例を編集欄に貼り付け、青い太字と表をプレビューで確認。`Ctrl+S`（macOS は `⌘+S`）で `.md` に保存する。下書きの自動保持とは別にファイル保存が必要。

```markdown
# 出荷前の確認

<!-- kmark font(size:14pt) color:#1769aa -->
**梱包前に同梱品を確認する**

<!-- kmark ratio:1,2 -->
| 工程 | 次の作業 |
| --- | --- |
| 検品 | 梱包 |
```

コメントと本文の間に空行を入れると、直後の段落への書式指定が外れる。`14pt` を `18pt` に変えると文字の大きさを比較できる。

`Ctrl+F` で文書内を検索し、`Ctrl+Shift+F` で置換。見出し `## 検品` へ移動するリンクは `[検品へ](#検品)` と書く。見出しを変更してもリンクを保つには `## 検品 {#check}` と `[検品へ](#check)` を使う。

## 文字と段落の書式

| **選択した語を装飾** | **記法を直接編集** |
| --- | --- |
| ![本文を選んでツールバーの文字色パレットを開いた状態](docs/screenshots/toolbar.png) | ![font の weight で太さの候補と説明を表示](docs/screenshots/completion.png) |
| `**太字**`、`*斜体*`、`~~取り消し線~~` は選択した語か次の入力に適用。「直接書式をクリア」でこれらの記号と文字の kMark 指定を外し、親の書式に戻す。`Ctrl+Z` で元に戻せる。 | `font(size:14pt)` は `font_size:14pt` と同じ意味。値の途中をクリックして候補を開き、`Tab` で確定する。 |

## 表と図

| **表を整える** | **図の変更もテキストで管理** |
| --- | --- |
| ![陶芸教室の時間割と、行・列をまたぐセルの記法](docs/screenshots/table.png) | ![焙煎から出荷までの流れを示すMermaid図とチェックリスト](docs/screenshots/diagrams.png) |
| `Tab` で次のセルへ移動。表内を右クリックして行や列を追加できる。用紙からはみ出す表には `table_fit:shrink` を試す。 | Mermaid、PlantUML、Graphviz（`dot`）をコードブロックから描画。下の例を貼り付け、工程名を書き換えて試せる。 |

````markdown
```mermaid
flowchart LR
  A[検品] --> B[梱包]
```
````

最初の表の `ratio:1,2` は2列目を1列目の2倍の幅にする。3列を均等にするなら `ratio:1,1,1`、先頭を固定するなら `ratio:80px,1,1`。下の例は左右に分割する。`layout:row` を `layout:col` に変えると、用紙では現在のページの残りを上下に分け、収まらない内容を縮小する。

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
検品

梱包
<!-- kmark } -->
```

[この用紙のサンプルを開く](docs/ratio-example.md)

![A5の残りを上下1対2に分け、表の時刻列を82pxに固定した例](docs/screenshots/ratio.png)

## 3Dと印刷

| **部品を立体で確認** | **用紙に合わせて印刷** |
| --- | --- |
| ![16歯と24歯の歯車を組み合わせた3Dモデル](docs/screenshots/model.png) | ![横向きの用紙でヘッダーとページ番号を確認](docs/screenshots/paper.png) |
| デスクトップ版で `.md` と `part.glb` を同じフォルダーに置き、`![部品](part.glb)` と書く。プレビュー内でモデルを回転できる。 | 「プレビュー → 表示形式 → 用紙」で次の例を確認。`<!-- --- -->` の単独行で改ページし、`Ctrl+P` で印刷。印刷先が対応していればPDFに保存できる。 |

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# 出荷前の確認

梱包前に同梱品を確認する
<!-- kmark } -->
```

**オフラインで配布する** — デスクトップ版で `F2` → `X` と押し、図・動画・3Dを1つのポータブルHTMLにまとめる。本文からリンクしたローカルファイルは文書のフォルダー外でも添付される。保存前に同梱一覧を確認し、完成した `.html` をPCのブラウザで開く。

## ショートカットとヘルプ

| **キーボードで操作** | **書き方を調べる** |
| --- | --- |
| ![保存・印刷・HTML出力などのキー割り当て](docs/screenshots/shortcuts.png) | ![項目検索と4言語の切替ボタンがあるヘルプの入門ページ](docs/screenshots/help.png) |
| `Ctrl+Shift+B` でメニュー、`Ctrl+B` で太字。`F2` を離して `K` を押すとキー割り当てを変更できる。macOS は `Ctrl` の代わりに `⌘`。 | `F1` でヘルプが別ウィンドウまたは別タブに開く。ヘルプも同じ4言語に対応。`Ctrl+K` で検索し、例をコピーして試せる。 |

## デスクトップでのファイル管理

- **起動時のメモ** — メニューで「起動時の文書」を「メモ」に設定し、「メモ保存先」を指定する。次回の通常起動で日時付きの `.md` が作られる。「保存したメモ」で本文や名前を検索できる。
- **外部からの変更** — 未編集のファイルは自動で再読込。未保存の変更がある場合は、外部の内容を読む、今の編集で上書きする、キャンセルする、のいずれかを選ぶ。

## 関連資料

操作方法やパラメータの詳細は以下を参照。

[操作ガイド](docs/usage.md) · [利用マニュアル](Manual/kmark-user-manual.md) · [全パラメータ](Manual/kmark-parameter-reference.md) · [旧記法からの移行](Manual/kmark-parameter-reference.md#旧記法からの移行)

[外部APIとMCP](docs/external-api-mcp.md) · [開発](docs/development.md) · [テスト](docs/testing.md) · [MITライセンス](LICENSE) · [第三者ライセンス](THIRD-PARTY-NOTICES.md)
