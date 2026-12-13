# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## 書くのは、意味。仕上がりは、すぐ隣。

**Markdownで書く。A4にも、B5にも、そのまま印刷。**

[ブラウザで試す](https://ki2neon.github.io/kMark/) · [デスクトップ版を入手](https://github.com/Ki2Neon/kMark/releases) · [日本語ヘルプ](https://ki2neon.github.io/kMark/help.html?lang=ja)

![A4用紙の設定から、文字装飾、表と図、コード、3Dモデルの回転、印刷プレビューまでを見せるkMarkの操作デモ](docs/screenshots/overview.gif)

**見出しは、ひとつの `#` から。** 「ここは見出し」「ここは表」。Markdownで文章の構造を示すと、隣のプレビューで紙面が整う。これが、WYSIWYM（What You See Is What You Mean）という考え方。

**用紙も、余白も、ひとつの `.md` に。** A4、A5、B5、Letterなどから用紙を選び、縦横の向きや余白も指定できる。設定は `<!-- kmark … -->` というHTMLコメントで本文と一緒に保存。紙には仕上がりだけが残る。

**完全オフライン。** デスクトップ版なら、手元のファイルと素材で、執筆からプレビュー、印刷まで。写真、動画、図、回して見られる3Dモデルも、同じ文書に置ける。

[最初の文書](#最初の文書) · [文字と段落の書式](#文字と段落の書式) · [コードの色分け](#コードの色分け) · [表と図](#表と図) · [3Dと印刷](#3dと印刷) · [ショートカットとヘルプ](#ショートカットとヘルプ) · [デスクトップでのファイル管理](#デスクトップでのファイル管理)

## 最初の文書

- **[デスクトップ版を入手](https://github.com/Ki2Neon/kMark/releases)** Windows x64（`.exe` / `.msi`、WebView2 必須）、macOS（Apple Silicon / Intel の `.dmg`）、Linux x64（`.deb` / `.rpm`）。ローカル素材の相対パスや REST / MCP 連携に対応。
  - Windows x64 版（`no-webview2`）には WebView2 Runtime が含まれない。未導入の PC には Microsoft から別途入手して事前にインストールする。オフライン用のインストーラーも利用可能。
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

![海辺の観察ノートのMarkdownと、時刻表・フロー図・チェックリストを並べたプレビュー](docs/screenshots/editor.png)

## 文字と段落の書式

| **選択した語を装飾** | **記法を直接編集** |
| --- | --- |
| ![本文を選んでツールバーの文字色パレットを開いた状態](docs/screenshots/toolbar.png) | ![font の weight で太さの候補と説明を表示](docs/screenshots/completion.png) |
| `**太字**`、`*斜体*`、`_下線_`、`~~取り消し線~~`。文字を選ぶか、次に入力する文字の書式を選ぶ。「直接書式をクリア」で親の書式に戻し、`Ctrl+Z` で操作を取り消せる。 | `font(size:14pt)` は `font_size:14pt` と同じ意味。値の途中をクリックして候補を開き、`Tab` で確定する。 |

**下線は `Ctrl+U`。** 初期設定では `_語_` が下線、`__語__` が太字。前後に文字が続くときは `前<u>重要</u>後` と書ける。標準Markdownの斜体に戻すには、設定の **Markdown記法** で **アンダースコアを下線に使う** をオフにする。

以前の文書で `_語_` を斜体に使っていたら、**詳細 → 旧斜体記法を変換** で `*語*` に一括変換できる。[下線との使い分けと移行手順](Manual/kmark-user-manual.md#旧文書の斜体を保つ)

## コードの色分け

![TypeScript の色分けと kMark の色指定の横に表示された色見本](docs/screenshots/code.png)

開始行の `typescript` が言語の指定。`Ctrl+Space` で言語名やコードの候補を開き、`Tab` で確定する。kMark の設定はキー・値・括弧の深さで色分けされ、色の値には見本が付く。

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

コードの色分けは編集欄、プレビュー、印刷、ポータブルHTMLに反映。サイドバーの **コードブロック** で入力支援を切り替え、単独で使える `.tmLanguage.json` をオフラインで追加できる。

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

[利用規約と免責事項](public/licenses/terms-ja.txt) · [プライバシーポリシー](public/licenses/privacy-ja.txt)

文書の編集は端末内で完結する。Web版の利用や、文書内の外部素材の読み込みでは通信が発生する。

## まだ、完成じゃない。

kMarkは、ひとりで開発しています。作り手も、まだまだ修行中です。ちょっと変なところも、きっとあります。

でも、最高の書く道具を作りたい。だから、どんどん直す。どんどん、良くする。
