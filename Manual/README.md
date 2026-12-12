# kMark Manual

## 目的

- 対象は書式ツールバー、直接記述、補完、警告、プレビュー、印刷
- [複数行とグループ記法](kmark-user-manual.md#複数行とグループ記法) と [補完と入力操作](kmark-user-manual.md#補完と入力操作) を掲載
- 根拠:
  - `crates/kmark-core/src/render_markdown_preview.rs`
  - `crates/kmark-core/src/kmark_param_schema.rs`
  - `crates/kmark-core/src/kmark_syntax.rs`
  - `src/features/kmark-completion/schema/kmark-param-schema.json`
  - `src/features/kmark-completion/core/validateKmarkDirective.ts`
  - `src/ui/components/MarkdownPreview.tsx`
  - `markdown_test/*.md`

## 文書構成

| File | 内容 |
| --- | --- |
| [利用マニュアル](kmark-user-manual.md) | ツールバー・記法の使い方と注意点 |
| [パラメータ一覧](kmark-parameter-reference.md) | 正規名と括弧を使った表記、全項目の値・適用範囲・旧記法からの移行 |
| [処理範囲と検証](kmark-current-usage-report.md) | 解析・描画・用紙・印刷と定義の更新方法 |

## 最短例

```markdown
<!-- kmark color:#c00 font(size:14pt weight:bold) -->
重要本文

<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# 横向きページ
<!-- kmark } -->
```

## 重要原則

- 設定は Markdown 本文の `<!-- kmark ... -->` に書く。`kmark` は `k` と省略できる
- 括弧は名前の共通部分をまとめる。`font(size:14pt)` と `font_size:14pt` は同じ意味
- 単発指定は直後のブロックに適用。空行で失効
- 範囲指定は `<!-- kmark { ... -->` から `<!-- kmark } -->` まで適用
- 用紙指定は用紙プレビューと印刷で確認
- 無効な値や未知のキーは描画時に無視し、編集欄で警告
