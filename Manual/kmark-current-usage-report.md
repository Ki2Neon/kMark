# kmark Current Usage Report

## 結論

- kmark実行主体: Rust `kmark-core`
- 編集側は選択状態、入力確定、補完、警告を扱う。プレビュー側は描画、用紙分割、印刷を扱う
- 正規名、対象、候補、入力制約は Rust 定義から生成し、ツールバー・補完・診断・マニュアルで共有

## Architecture Core

| Layer | 責務 | File |
| --- | --- | --- |
| Domain/Renderer | Markdown parse kmark parse HTML生成 page DTO生成 | `crates/kmark-core/src/render_markdown_preview.rs` |
| Schema | kmark parameter定義 JSON生成 | `crates/kmark-core/src/kmark_param_schema.rs` |
| 構文解析 | キー・値の原文位置、括弧、コメント、構文エラーを解析し、有効な設定を出現順に展開 | `crates/kmark-core/src/kmark_syntax.rs` |
| 書式編集 | 実効値・適用範囲と編集差分 | `crates/kmark-core/src/kmark_format.rs` |
| 比率 | 固定長と比率の検証・表の列幅と配置用グリッドの生成 | `crates/kmark-core/src/kmark_ratio.rs`、`crates/kmark-core/src/kmark_ratio_render.rs` |
| 対象の判定 | 表の列数と外側の配置範囲を分離し、比率の個数を照合 | `crates/kmark-core/src/kmark_format_ratio.rs` |
| 値の検証 | 描画時の値パーサーを再利用 | `crates/kmark-core/src/kmark_values.rs` |
| WASM Adapter | browser実行用renderer wrapper | `crates/kmark-web/src/lib.rs` |
| Tauri Adapter | Rust command DTO変換 | `src-tauri/src/commands/markdown_render.rs` |
| Frontend Adapter | Tauri/WASM切替 image URL正規化 | `src/adapters/browser/browserMarkdownPreviewRenderer.ts` |
| UI | preview描画 A4 pagination page番号 TOC page補完 table fit | `src/ui/components/MarkdownPreview.tsx` |
| Editor Feature | kmark補完 validation | `src/features/kmark-completion/*` |
| 書式ツールバー | 選択・操作・編集履歴を CodeMirror に接続 | `src/adapters/editor/codeMirrorKmarkFormatting.ts` |
| コードブロック | Markdown 内のコード範囲とコメント記法・インデントの既定値 | `crates/kmark-core/src/code_blocks.rs` |
| コード設定 | TextMate 文法の検証と端末別の設定 | `crates/kmark-web/src/code_preferences.rs`、`src/features/code/preferences.ts` |
| 色分け | 言語識別子と別名の照合、コードと kMark 設定の色分け | `src/features/code/registry.ts`、`src/features/kmark-completion/core/kmarkHighlight.ts` |
| 用紙内の縦分割 | 本文領域の残量を計測し、各枠の描画寸法を調整 | `src/adapters/browser/browserPageRatio.ts` |

## Tauri Adapter

| Flow | 内容 |
| --- | --- |
| Browser standard | `renderMarkdownPreview` -> WASM renderer |
| Tauri app | `renderMarkdownPreview` -> `render_markdown_preview` command |
| 編集 | デスクトップ・ブラウザで同じ WebAssembly (WASM) 経由の Rust 書式編集を使用。変更差分を既存文書セッションに反映 |
| プレビュー | 文書のリビジョンに対応する全文または差分を通常・用紙モード別に描画 |
| 3D変換 | Rust 側で対象と有効な変換設定を確定。デスクトップ側がファイルを処理 |
| Image | relative path は Markdown file path 基準で `file://` 化 frontendで `convertFileSrc` |

## Render Flow

1. `collect_kmark_toc_document`
2. `split_markdown_pages`
3. page segmentごと `DocumentPageConfig::resolve_page`
4. `pulldown-cmark` event収集
5. `HtmlEmitter` が kmark comment / Markdown event をHTML化
6. Frontend `MarkdownPreview` が standard/A4 modeへ描画

## Markdown Support

| Feature | 状態 |
| --- | --- |
| table | enabled |
| footnote | enabled |
| strikethrough | enabled |
| `_語_` と `__語__` | 初期設定は下線と太字。二重も下線に変更できる。標準Markdownモードは斜体と太字。`crates/kmark-core/src/markdown_syntax.rs` で解釈を共有 |
| `<u>語</u>` | 属性なしで同じ段落・セル内に対があるとき下線を適用。下線ボタンは単語内や標準モードでこの記法を使う |
| task list | enabled |
| heading attributes | enabled |
| inline unsafe HTML | suppressed |
| unsafe link | `javascript:`等 suppressed |
| safe line break HTML | `<br>` normalized |

## kmark Comment Detection

| 対象 | 条件 |
| --- | --- |
| 単独行 | `<!-- kmark ... -->` または `<!-- k ... -->` |
| 文字範囲 | `<!-- k { ... -->本文<!-- } -->`。終了記号はブロック範囲と別に扱う |
| コードフェンス・インラインコード・字下げコード | 書式処理を行わない |
| 複数行の設定 | 開始行が `<!-- kmark` または `<!-- k`。単独の設定を `-->` まで複数行に分割可能 |
| 通常の複数行 HTML コメント | 書式・改ページ・定義として処理しない |
| 設定内のコメント | 行コメント `//` または入れ子可能な `/* ... */`。引用符内の記号と URL 中の `//` はそのまま保持 |

## キーの展開

正規名を `_` で分けた配列を各項目の `path` に、正規名の先頭から各区切りまでを `paramGroups` に出力する。たとえば `page_number_font_size` のグループは `page`、`page_number`、`page_number_font`。ツールバーの分類に使う `group` とは独立している。

- `page(number(font_size:10pt))` と `page_number_font_size:10pt` は同じキーへ展開する。`ratio` は `layout:row ratio:1:2` のように独立したキーで指定する。表の直前も同じ書式。
- `page(margin:15mm(top:10mm))` は親と子の順で `page_margin:15mm page_margin_top:10mm` に展開する。
- 未知または閉じていないグループ内の指定は描画に使わない。入力途中の位置と未完のグループは補完・警告のため保持する。
- 文字範囲・段落・用紙などの適用先、重複判定、継承は展開後の正規名を基準にする。

## Scope/Page Split挙動

| 操作 | 挙動 |
| --- | --- |
| `<!-- --- -->` | 手動page分割 first column限定 trailing space可 |
| page設定scope開始 | 既存content後にpage config差分があればsegment分割 |
| page設定scope終了 | 差分があればsegment分割 |
| 範囲内の改ページ | 次の区間に有効な書式と定義を引き継ぐ |
| `page_number_reset:true` | scope開始segmentだけ有効 次segmentでは解除 |
| standalone page directive | content前なら以降pageへ適用 |

## Parameter Application Rules

| Rule | 内容 |
| --- | --- |
| single | 直後target eventへ1回適用 |
| blank line | single pending破棄 |
| consecutive comment | merge 後勝ち |
| scope | stack管理 nested可 |
| EOF | unclosed scopeを自動close |
| unknown key | renderer無視 |
| invalid value | renderer無視 |
| duplicate | 最後の有効値を適用。グループ記法との重複も警告 |
| preset | `define`保存 `use`展開 |

## Block Target

| Markdown block | single適用 |
| --- | --- |
| paragraph | 有 |
| heading | 有 |
| blockquote | 有 callout rootにも適用 |
| code block | 有 root `<pre>` |
| list | 有 root `<ul>/<ol>` |
| table | 有 root `<table>` |
| footnote definition | 有 |
| definition list | 有 |
| image | 有 `<img>` style + paragraph style |

## UI Rendering Notes

| 項目 | 内容 |
| --- | --- |
| `page_fit` | A4 frame CSS variableから本文領域幅/高を解決 |
| `page_fit_contain` | max幅/高 + contain |
| `align`・`valign` | 画像・動画は縦横比を保って枠内で揃える。動画のポスターも同じ位置と余白を使う |
| `margin_*`・`padding_*` | `top`・`right`・`bottom`・`left` で一辺を上書き。同じ階層の一括指定より優先 |
| `page_valign` | A4 paginationでspacer挿入し上/中央/下配置 |
| `table_fit:auto` | overflow時 padding縮小後 font縮小 |
| `table_fit:shrink` | 最小paddingからfont縮小 |
| 表の `ratio` | 区切り行の列数と一致したとき `colgroup` で幅を指定する |
| 配置範囲の `ratio` | 分割領域の寸法を決める。段落は既定で内容に合わせ、入れ子のレイアウトは親の領域を使う。個別の寸法指定が優先される。`wrap:true` なら同じ並びを繰り返す |
| `layout_align`・`layout_valign` | 各分割領域内にブロックを配置する。開始行の指定は下位にも引き継ぎ、下位の開始行やブロック直前で指定した軸だけを上書きする。分割なしでは作用しない |
| `layout:col ratio:1:2` | `column` と同じ縦分割。用紙では先行する本文の下に残った領域を分け、収まらない内容を縮小する |
| 目次ページ列 | 自動改ページ後に見出しを参照。リンクの有無に依存しない |
| ページ番号 | 用紙表示・用紙印刷で有効。用紙端からの距離は `page_number_margin_*` |

## Completion/Validation

| 機能 | 内容 |
| --- | --- |
| trigger | `<!-- kmark` comment内 cursor |
| kMark 設定の対象外 | コードブロック内、インラインコード内、設定コメントを閉じた後 |
| 設定の色分け | 文字列・数値・単位・真偽値・選択値などを区別。階層ごとの括弧と対応箇所を強調し、固定色に見本を表示 |
| コードの補完 | 開始行では言語名、コード内では対応言語の候補。`Ctrl+Space` で手動起動。未指定・未知の言語はプレーンテキスト |
| コードの表示 | `kmark` フェンス内の設定は例として表示。`mermaid`・`plantuml`・`dot` は図を生成。ほかの対応言語は編集・プレビュー・印刷・ポータブルHTMLで色分け |
| context推定 | 連続コメント・空行・定義・文字範囲の位置と、直後の Markdown 対象を組み合わせる |
| グループ補完 | 入れ子の位置までの接頭辞を除いたキー名・グループ名を提示 |
| 既存指定の編集 | `Ctrl+Space` で候補表示。確定キー（初期値 `Enter`、Edit で `Tab` に変更可）で確定、`Esc` で閉じる |
| 一時無効化 | `Ctrl+/` で設定単位にコメント化・解除 |
| value候補 | enum boolean length color size preset font family ratio |
| style補完 | その位置より前の有効な `define` を `use:` の候補にする |
| warning | 未知キー、重複、値なし、不正値、対象外、未定義の参照、範囲の不一致 |

## Current Limitations

| 制約 | 影響 |
| --- | --- |
| same-comment `}` | scope終了扱いなし 別行close必須 |
| 色の関数 | `rgb()` `rgba()` は数値の引数、`var()` は変数名だけ許可 |
| page length単位限定 | `%` `em` `rem` 未対応 |
| `page_width`片方のみ | width/height両方ないとcustom寸法反映なし |
| 旧キー `3d_poster` `3d_shadow` | 描画機能なし。公開候補から除外 |
| legacy `text` `stamp` | 表示生成なし |

## Manual Verification Assets

| File | 目的 |
| --- | --- |
| `markdown_test/kmark_page_layout_test.md` | page scope layout 手動確認 |
| `markdown_test/kmark_page_number_test.md` | page番号位置/format 手動確認 |
| `markdown_test/page_number_font_size_test.md` | page番号font size 手動確認 |
| `markdown_test/kmark_text_decoration_test.md` | text/box/image/table装飾 手動確認 |
| `markdown_test/kmark_text_decoration_check.md` | 装飾漏れ防止確認 |
| `markdown_test/kmark_grouped_parameters_test.md` | 複数行・括弧の入れ子・親子指定・コメント・従来表記との比較 |

## Maintenance Notes

Rust の定義を変更したら次の順で再生成する。マニュアルは生成マーカー間のみ更新する。

```sh
cargo run --quiet -p kmark-core --example generate_kmark_param_schema -- --write
node tools/generate-kmark-reference.mjs
cargo test -p kmark-core kmark_param_schema
cargo test -p kmark-core kmark_values
node tools/generate-kmark-reference.mjs --check
pnpm run test:frontend-unit
```

| 作業 | 必須確認 |
| --- | --- |
| parameter追加 | `kmark_param_schema.rs` 更新 |
| frontend schema更新 | generator output `kmark-param-schema.json` 同期 |
| renderer挙動変更 | Rust unit test追加 |
| completion変更 | schema/context/suggestion validation更新 |
| Manual更新 | `Manual/kmark-parameter-reference.md` と実装差分確認 |
