# kmark User Manual

## 結論

- kmark: Markdown内HTML commentでpreview/print表現を制御する拡張記法
- 主用途: 文字装飾 画像寸法 表配置 用紙設定 page番号 目次 callout
- 書式: `<!-- kmark key:value key:value -->`
- 用紙系parameter: `用紙` preview / print で最大効果

## ツールバーで書式を変える

1. 編集欄で対象を選択。選択しない場合、文字の書式は次の入力から、段落の書式は現在の段落に反映される。
2. ツールバーからフォント、文字サイズ、太字、斜体、下線、取り消し線、色、配置、行間を指定する。編集欄にはコメントを表示し、プレビューで結果を確認できる。
3. **詳細** で分類を選ぶか、名前・キーを検索する。値と適用範囲を確認し **適用** を押す。操作できない項目は対象外と表示される。

複数の書式が混ざった選択は「混在」と表示される。太字は `Ctrl+B`、斜体は `Ctrl+I`、下線は `Ctrl+U` でも切り替えられる。macOS は `Ctrl` の代わりに `⌘` を使う。

**操作例**　下線のある段落で「例外」だけを選び、下線ボタンをオフにする。

```markdown
<!-- kmark { underline:true -->
前半<!-- k { underline:false -->例外<!-- } -->後半
<!-- kmark } -->
```

「例外」を選び **直接書式をクリア** を押すと、その語も段落の下線を継承する。元の `**太字**` や `*斜体*` は書式操作で削除されない。特定の項目だけを戻す場合は **詳細 → 指定を削除** を使う。

段落の本文すべてを選ぶと、直前の単発コメントで指定した文字書式もクリアできる。文字範囲で上書きした項目はその上書きだけを外す。段落の配置、用紙、スタイル定義は保持する。

用紙の変更範囲は現在の用紙設定範囲、設定がなければ文書全体。**文書全体**、**明示改ページ区間**、**選択ブロック** に切り替えられる。内容量に応じて増える物理ページは書式範囲の境界にならない。

- **文書全体** は途中にある同じ項目の指定も更新する。たとえば用紙の向きを変更しても各区間の余白は残る。
- **明示改ページ区間** は前後の `<!-- --- -->` で区切る。**選択ブロック** は選択が一部だけでもその段落・表・図の全体を含む。
- レイアウトやページ番号リセットの開始・終了の片側だけを含むと、配置や番号が変わるため適用を中止する。境界で選択を分けて適用する。

**詳細 → 文書の旧記法を変換** は同じ意味と判別できる旧記法をまとめて更新する。[対応表と移行手順](kmark-parameter-reference.md#旧記法からの移行) を参照。

## 基本記法

### 複数行とグループ記法

同じ設定を複数の書き方で指定できる。たとえばヘッダーの文字サイズは `page_header_font_size:10pt`、`page(header_font_size:10pt)`、`page(header(font(size:10pt)))` のいずれでも同じ結果になる。

次の例では横向きの A4 に、左ヘッダーと本文の文字サイズを設定する。余白は左右 15 mm、上 10 mm、下 20 mm。コメントにした下線と太字は適用されない。

```markdown
<!-- kmark {
  page(
    size:A4 direction:horizontal
    margin:15mm(top:10mm bottom:20mm)
    header:true(left:"仕様書" font(size:10pt color:#666))
  )
  // underline:true
  font(size:12pt /* weight:bold */)
  color:rgb(24, 58, 96)
-->
本文
<!-- kmark } -->
```

- 単独行の設定は `<!-- kmark` または `<!-- k` で始め、`-->` まで複数行に分けられる。通常の HTML コメントやコード内の例は処理されない。文中の文字範囲は従来どおり行内に書く。
- `()` は設定名の共通部分をまとめる。親にも値がある場合、`margin:15mm(top:10mm)` のように値の後ろに子項目を続ける。親の値を削除しても子項目の指定が残り、最後の子項目を削除しても親の値が残る。
- 本文への適用範囲は `{` と終了コメントで決める。`page(...)` などの括弧だけでは本文の範囲は変わらない。
- 行末までを一時的に無効にするには、行頭や空白の後に `//` を置く。一部分または複数行を無効にする `/* ... */` は入れ子にもできる。引用符の中の `//` や `/*`、URL 中の `//` は文字列として扱う。
- 既存の正規名とグループ記法を混在できる。グループ内で使える名前は [パラメータ一覧](kmark-parameter-reference.md#全項目) の正規名を `_` で区切ったもの。

[動作確認用の文書](../markdown_test/kmark_grouped_parameters_test.md) を開くと、表・インライン装飾・ヘッダーの例も試せる。

### 単発指定

- 目的: 直後1blockだけ装飾
- 有効対象: paragraph heading list blockquote code table image callout toc
- 条件: kmark comment と対象block 間に空行なし

```markdown
<!-- kmark color:#c00 font_size:14pt font_weight:bold -->
重要本文
```

```markdown
<!-- kmark width:80mm block_align:center -->
![基板写真](board.png)
```

### 連続指定

- 目的: 長い指定を複数行へ分割
- 規則: 連続する kmark comment は merge
- 競合: 後勝ち

```markdown
<!-- kmark width:60mm -->
<!-- kmark height:40mm -->
<!-- kmark width:80mm -->
![写真](image.png)
```

- 結果: `width:80mm height:40mm`

### 空行Guard

- 空行あり: 単発指定は無効

```markdown
<!-- kmark color:red -->

この本文は赤くならない
```

### Scope指定

- 目的: 複数blockへ同じ指定を適用
- 開始: `<!-- kmark { ... -->`
- 終了: `<!-- kmark } -->`
- EOF: 未close scope は自動close
- nested scope: 外側設定を継承 内側が上書き

```markdown
<!-- kmark { color:#900 border_size:1px border_color:#c88 padding:2mm -->
本文A

# 見出しB
<!-- kmark } -->
```

### Scope注意

- 現行renderer: 開始comment内の末尾 `}` は scope close として扱わない
- close: 必ず別行 `<!-- kmark } -->`

```markdown
<!-- kmark { layout:row gap:8mm -->
![A](a.png)
![B](b.png)
<!-- kmark } -->
```

### Page Break

- 手動page区切り: first column の `<!-- --- -->`
- trailing space: 許容
- fenced code内: page break扱いなし

```markdown
# 1ページ目
<!-- --- -->
# 2ページ目
```

## 値の書き方

| 種別 | 書式 | 例 | 注意 |
| --- | --- | --- | --- |
| boolean | `true` `false` | `wrap:true` | 小文字のみ |
| enum | 固定候補 | `text_align:center` | 候補外は無視 |
| length | 数値+単位 | `12pt` `10mm` `50%` | 一般lengthは単位なし数値=px |
| page length | 物理長 | `210mm` `8.5in` | `%` `em` 不可 |
| color | 色コード・色名・制限付き関数 | `#c00` `red` | `rgb()` `rgba()` `var(--name)` に対応 |
| string | 必要時quote | `font_family:"Yu Gothic"` | 空白含む値は quote 推奨 |
| identifier | ASCII名 | `define:thumb` | `A-Z a-z 0-9 _ -` |

## よく使うWorkflow

### 文字を強調

```markdown
<!-- kmark color:#c00000 font_size:14pt font_weight:bold -->
社外秘
```

### 文字枠を作る

```markdown
<!-- kmark block_background:#fff0f0 border_size:2px border_color:#c00 radius:4px padding:2mm -->
CONFIDENTIAL
```

### 画像サイズを指定

```markdown
<!-- kmark width:80mm height:45mm radius:3mm shadow:sm -->
![装置写真](device.png)
```

### 用紙全体を設定

```markdown
<!-- kmark { page_size:A4 page_direction:vertical page_margin:16mm page_font_size:10.5pt -->
# 表紙
<!-- kmark } -->
```

### 横向きページだけ作る

```markdown
通常ページ

<!-- kmark { page_size:A4 page_direction:horizontal page_margin:12mm -->
# 横向き表

| 項目 | 値 |
| --- | --- |
| A | 1 |
<!-- kmark } -->

通常ページへ戻る
```

### 本文が用紙から溢れる場合

- 用紙Previewでは、本文が収まらないと継続ページを自動追加
- 段落・リスト項目・表の行・コードの行・目次の項目をページ境界で分割
- `<!-- --- -->` は明示的な改ページとして維持。自動継続ページは直前ページの用紙設定を継承
- Page番号と目次のPage番号は、自動追加後のページ列を基に表示

### Page番号を出す

```markdown
<!-- kmark { page_number:bottom-center page_number_format:"{page} / {total}" -->
# 本文
<!-- kmark } -->
```

### 章ごとにPage番号をreset

```markdown
<!-- kmark { page_number:bottom-center page_number_reset:true page_number_start:1 -->
# 第1章
<!-- kmark } -->

<!-- --- -->

<!-- kmark { page_number:bottom-center page_number_reset:true page_number_start:1 -->
# 第2章
<!-- kmark } -->
```

### 目次を作る

```markdown
<!-- kmark toc:true toc_title:"目次" toc_min_depth:1 toc_depth:3 -->

# 1章
## 1.1
### 1.1.1
```

- 目次対象: directive位置より後の見出し
- link有効時: 見出しのIDへ移動。ID未指定の見出しは名称から自動生成
- heading_number有効時: 見出し番号を目次にも表示
- 用紙preview: 目次page番号列を補完

### 見出しへリンクする

```markdown
[エラーコード](#エラーコード)
[設定項目](#設定-項目)

## エラーコード
## 設定 項目
```

- 目次を使わなくても、見出し名からリンク先IDを自動生成
- 英字は小文字化、空白は `-` に変換、記号は除去。同名見出しの2件目以降は `-1`, `-2` を追加
- 明示ID `{#manual}` がある見出しはそのIDを優先
- 旧 `#kmark-heading-*` 形式の手書きリンクは見出し名由来のIDへ変更

### 表を詰める

```markdown
<!-- kmark table_cell_padding_x:1mm table_cell_padding_y:0.3mm line_height:1.05 font_size:8.5pt table_fit:shrink table_layout:fixed -->
| Pin | Name | Note |
| ---: | --- | --- |
| 1 | COM | relay common |
```

### 横並び画像を作る

各画像の幅は `width`、画像間の余白は `gap` で指定する。囲んだ画像をグループとして中央に寄せ、上端を揃えるには、開始行に `layout_align:center layout_valign:top` を指定する。

```markdown
<!-- kmark { layout:row gap:8mm layout_align:center layout_valign:top wrap:true width:45mm -->
![A](a.png)
![B](b.png)
![C](c.png)
<!-- kmark } -->
```

### 段落と文字の位置を別々に指定する

次の例では、幅 80 mm の段落を中央に置き、その中の文字を右に寄せる。

```markdown
<!-- kmark width:80mm block_align:center text_align:right -->
発行日　2026年4月1日
```

- **文字揃え** (`text_align`) は段落・見出し・表などの中で文字を揃える。ツールバーの左揃え・中央揃え・右揃えはこの指定を変更する。
- **ブロックの配置** (`block_align`) は段落や画像などのブロック自体を移動する。ブロックと親の幅が同じ場合、横位置は変わらない。
- **レイアウト** (`layout_align`、`layout_valign`) は範囲内の子要素をまとめて配置する。**詳細** から現在のレイアウトを更新するか、選択したブロックを新しく囲む。
- 高さを指定したブロック内の縦揃えには `valign`、用紙内でのブロックの縦位置には `page_valign` を使う。

### Styleを定義して再利用

```markdown
<!-- kmark define:thumb width:45mm height:30mm radius:2mm shadow:sm -->

<!-- kmark use:thumb -->
![写真A](a.png)

<!-- kmark use:thumb height:40mm -->
![写真B](b.png)
```

- `define`: 現在parameter setを保存
- `use`: 保存済みparameter setを適用
- `use` + 直接指定: 直接指定が勝つ

### Callout

```markdown
> [!NOTE]
> 補足情報

> [!WARNING] 電源投入前の注意
> 配線を確認する
```

| Type | default title |
| --- | --- |
| `NOTE` | `Note` |
| `TIP` | `Tip` |
| `IMPORTANT` | `Important` |
| `WARNING` | `Warning` |
| `CAUTION` | `Caution` |

```markdown
<!-- kmark width:80% block_align:center page_valign:bottom -->
> [!IMPORTANT] 重要
> この内容は重要
```

## 表示Mode差

| Mode | kmark効果 |
| --- | --- |
| 通常preview | HTML装飾 画像 表 文字 目次 callout |
| 用紙preview | 通常効果 + page size margin page番号 A4 pagination |
| print | 用紙preview由来のpage frame/page番号を反映 |

## 文書の検索と置換

- メイン画面で `Ctrl+F` を押すと編集欄の検索パネルが開く。`Ctrl+Shift+F` は置換を開く。macOS では `Ctrl` の代わりに `⌘` を使う。
- 検索語と置換後の文字を入力する。検索語が空の状態で置換を開くと、先に検索語の入力欄へ移る。置換対象には Markdown の記号や kMark の設定も含まれるため、まとめて置き換える前に一致箇所を確認する。
- `Esc` でパネルを閉じる。編集中のファイルへの保存は `Ctrl+S`。

## 見出しへのリンク

目次を作らなくても、プレビューで文書内の見出しへ移動できる。たとえば `## 検品手順` は `[検品へ](#検品手順)` で参照する。英字は小文字、半角空白はハイフンになる。

見出しの文言が後で変わる場合は、次のように固定IDを付ける。見出しから自動生成したIDよりも明示したIDが優先される。以前の `#kmark-heading-数字` 形式で書いたリンクは、見出し名または固定IDに合わせて修正する。

```markdown
[検品へ](#check)

## 検品手順 {#check}
納品書と内容物を照合する。
```

## 外部変更への対応

デスクトップ版で開いているファイルを別のアプリで変更すると、未編集なら自動で再読込する。未保存の変更があるときは、次の選択肢が表示される。

| 操作 | 結果 |
| --- | --- |
| 外部の内容を読み込む | 未保存の編集を破棄し、ディスク上の内容を読み込む |
| 現在の編集を保存 | 外部の変更を編集中の内容で上書きする |
| キャンセル | どちらも上書きせず、判断を保留する |

## 起動時にメモを作る

1. デスクトップ版で `Ctrl+Shift+B` を押し、メニューの **起動時の文書** を **メモ** に変更する。
2. **メモ保存先** で保存フォルダーを指定する。ファイルを指定せずに次回起動すると、日時を名前にした新しい `.md` が作られる。
3. 本文を入力して保存する。**保存したメモ** ではファイル名と本文のどちらからでも探して開き直せる。

自動的に新規メモを用意する必要がなくなったら、**起動時の文書** を **untitled** に戻す。

## ポータブルHTML

```markdown
![組立図](images/assembly.png)

<!-- kmark video_poster:images/assembly.png -->
![操作動画](demo.mp4)

![部品モデル](models/part.obj)

[仕様書をダウンロード](../spec.pdf)
```

1. デスクトップ版で **ファイル → ポータブルHTMLを書き出す** を選ぶ。既定のショートカットは `F2` の後に `X`。相対パスは文書の保存フォルダーを基準に解決する。未保存の文書に相対参照がある場合は基準フォルダーを選ぶ。
2. 同梱一覧でファイル名・取得元・容量・推定HTMLサイズを確認する。同一内容は1回分として集計する。素材の合計が100 MBを超える場合は、続行するか中止するかを選ぶ。
3. 同梱できない素材がある場合は、参照先を修正してやり直すか、**代替表示付きで保存** で該当箇所に説明を入れる。保存先を選び、完成した `.html` を配布する。

### 素材とリンク

- 画像記法で参照したローカル素材と、ログイン不要で直接取得できるHTTPS素材を取り込む。Mermaid・PlantUML・Graphvizは書き出し時に図へ変換する。
- 動画は元の形式で格納する。再生には閲覧PCのブラウザがその動画のコーデックに対応している必要がある。
- OBJでは、参照するMTLとテクスチャをそろえる。面別の色・透過・光沢・凹凸を3D表示に反映する。FBXの変換には書き出し側でAssimpまたはBlenderを使う。
- 本文のローカルファイルリンクは添付になる。例の `../spec.pdf` は親フォルダーから取り込み、受け手がリンクを押すと `spec.pdf` として保存できる。別のMarkdownへの直接リンクもそのファイル自体を添付する。見出しリンクとWebリンクは移動先を維持する。

### 閲覧

PCのブラウザでHTMLを直接開くと連続表示になる。初期配色は閲覧PCの設定に従う。画面上部のツールバーで、月アイコンを押すとダーク表示、太陽アイコンを押すとライト表示になる。文字には閲覧PCのフォントを使用する。3Dモデルはドラッグやホイールで操作し、**視点リセット** で初期位置に戻せる。

## ショートカットとヘルプ

`F2` を押して離し、続けて `K` を押すとショートカット設定が開く。割り当てを変更した後は、この画面で現在のキーを確認できる。

サイドバーの **言語** で日本語・英語・簡体字中国語・韓国語を選ぶと、文書の内容を保ったまま画面表示が切り替わる。

`F1` または `F2` に続けて `H` を押すと、デスクトップ版は別ウィンドウ、ブラウザ版は別タブでヘルプが開く。ヘルプも同じ4言語に対応。`Ctrl+K`（macOS は `⌘+K`）で項目や設定名を検索できる。ヘルプから開いたままの文書に例を挿入するか、コピーして試す。

## 補完と入力操作

編集欄で `<!-- kmark ` と入力し、対象に応じた候補を選ぶ。括弧内では残りのキー名を入力する。たとえば `page(` の中では `direction` を選び、値に `horizontal` を指定する。入力済みの名前や値の途中にもカーソルを置ける。

| 操作 | 結果 |
| --- | --- |
| キー・値をクリック、またはカーソルを約 200 ミリ秒止める | その位置の候補を表示 |
| `Ctrl+Space` | 補完候補を手動で表示 |
| `Tab` | 選択中の候補を確定 |
| `Enter` | 改行。上下キーで候補を選択した後はその候補を確定 |
| `Esc` | 候補を閉じ、次にカーソルを移動するか内容を編集するまで自動表示を停止 |
| `Ctrl+/` | 選択した設定をコメント化、またはコメントを解除。一部だけを選んだ場合は設定単位に広げる。グループ全体や複数行も選択可能 |
| `(`、`"`、`'` | 対応する閉じ記号も挿入。末尾で同じ閉じ記号を入力すると既存の記号を飛び越える。空の対の内側で `Backspace` を押すと両方削除 |
| 括弧内の改行 | 半角空白 2 個で字下げ。空の `()` 内では閉じ括弧の前に編集行を作る |

端末のフォントは `font_family` などで候補に出る。キーや値、コメントは色で区別され、対応する括弧を確認できる。モバイルの入力補助からも括弧の入力や補完の呼び出しができる。

未知の設定・重複・値不足・未定義のスタイル・範囲の閉じ忘れを警告する。列挙値、数値の範囲、単位、適用対象が誤っている場合も、編集欄で該当箇所を確認する。

## Troubleshooting

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| 指定が効かない | commentと対象block間に空行 | 空行削除 |
| グループ内の指定がすべて効かない | グループ名の誤り、閉じ括弧の不足 | 結合したキーが正規名になるか、対応する `)` があるか確認 |
| 複数行の設定が効かない | 開始行に `kmark` または `k` がない | 先頭行を `<!-- kmark` とし、終了記号の後の本文は次の行に置く |
| page番号が出ない | 通常preview | 用紙preview/print確認 |
| scopeが終わらない | close行不足 | `<!-- kmark } -->` 追加 |
| 画像がpage幅からはみ出す | 固定幅過大 | `width:page_fit` または `width:page_fit_contain` |
| 表が横にはみ出す | table幅過大 | `table_fit:shrink` または cell padding縮小 |
| 値が無視される | 値grammar不一致 | parameter reference確認 |
| 旧記法 `text` `stamp` が出ない | 表示機能なし | 本文に文字を入力し `color` `block_background` `border_*` を指定 |

## Non-Goal

- kmark commentは任意CSS注入ではない
- `style:` `onclick:` 等は無視対象
- `url()` や任意の式を色として指定できない
- standalone shape block syntax は現行rendererに存在しない
