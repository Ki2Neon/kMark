import type { HelpTopic } from "../types.ts";

export const stylesTopics: readonly HelpTopic[] = [
  {
    id: "formatting.styles",
    parent: "formatting",
    title: { ja: "書式に名前を付けて使い回す", en: "Reuse a named style", zh: "复用命名样式", ko: "이름을 붙여 서식 재사용" },
    body: {
      ja: `\`define\` を単独のコメントに書き、後の \`use\` から参照する。名前は半角英数字・\`_\`・\`-\`。定義を変えると参照先の見た目が揃う。同名を再定義すると以後の参照に効く。明示改ページを越えても使える。

一部だけ変えるなら \`use\` と同じ階層に直接値を書く。定義した値より直接指定が優先される。定義できる項目は [一覧](#reference) で確認する。`,
      en: `Put \`define\` in its own directive before any \`use\`. Names accept ASCII letters, digits, \`_\` and \`-\`. Editing the definition updates its uses. Redefining a name affects subsequent uses, even across explicit page breaks.

Set a value directly beside \`use\` for a local override. See the [reference](#reference) for settings allowed in definitions.`,
      zh: `用单独一条 \`define\` 指令定义样式，后文用 \`use\` 引用。名称可含英文字母、数字、\`_\` 和 \`-\`。修改定义会影响引用处。重新定义同名样式只影响后续引用，显式分页后仍有效。

若只改一处，在 \`use\` 同级直接指定值即可覆盖样式。可定义的项目参见 [参数表](#reference)。`,
      ko: `별도 지시문에 \`define\`을 쓰고 뒤에서 \`use\`로 참조한다. 이름에는 영문자, 숫자, \`_\`, \`-\`를 쓴다. 정의를 수정하면 참조한 곳이 함께 바뀐다. 같은 이름을 다시 정의하면 이후부터 적용되며 명시적 페이지 나누기 뒤에도 사용할 수 있다.

한 곳만 바꾸려면 \`use\` 옆에 값을 직접 지정한다. 정의할 수 있는 항목은 [참조 목록](#reference)에서 확인한다.`,
    },
    keywords: ["スタイル", "定義", "テンプレート", "preset", "define", "use", "样式", "스타일"],
    related: ["param.define", "param.use", "formatting.syntax"],
    examples: [
      {
        code: `<!-- kmark define:status font_weight:bold color:#13705a -->

<!-- kmark use:status -->
PASS · 24

<!-- kmark use:status color:#ac3722 -->
FAIL · 2`,
        result: {
          ja: "両方とも太字。PASS は緑、FAIL は直接指定した赤。",
          en: "Both lines are bold. PASS is green and the override makes FAIL red.",
          zh: "两行均为粗体。PASS 为绿色，FAIL 被覆盖为红色。",
          ko: "두 줄 모두 굵게 표시되며 PASS는 녹색, 직접 지정한 FAIL은 빨간색이다.",
        },
      },
    ],
  },
  {
    id: "formatting.layout",
    parent: "formatting",
    title: { ja: "文字揃え・枠・横並び", en: "Align text, boxes and rows", zh: "对齐文字、块与行", ko: "텍스트, 상자, 행 정렬" },
    body: {
      ja: `- \`text_align\` は枠の中の文字、\`block_align\` は枠全体。文字の背景は \`text_background\`、枠は \`block_background\`。
- 高さのある枠内は \`valign\`、用紙の本文領域内は \`page_valign\` で縦位置を選ぶ。
- 複数の段落は空行で分け、\`layout:row\` または \`layout:column\` の範囲で囲む。子の配置を \`layout_align\`、\`layout_valign\`、間隔を \`gap\` で決める。詳細では既存の配置を更新するか、選択ブロックを新しく囲む。`,
      en: `- \`text_align\` positions text inside a box. \`block_align\` positions the box. Use \`text_background\` behind letters and \`block_background\` across the box.
- For vertical placement use \`valign\` within a tall box or \`page_valign\` within the body area of a page.
- Separate paragraphs with blank lines inside a \`layout:row\` or \`layout:column\` range. Set child alignment with \`layout_align\` and \`layout_valign\` and spacing with \`gap\`. Under **More**, update an existing layout or enclose the selected blocks.`,
      zh: `- \`text_align\` 控制框内文字，\`block_align\` 控制整个框。\`text_background\` 设置文字背景，\`block_background\` 设置整块背景。
- 在有高度的框内用 \`valign\` 纵向对齐，在纸张正文区域用 \`page_valign\`。
- 在 \`layout:row\` 或 \`layout:column\` 范围内用空行隔开段落。\`layout_align\` 和 \`layout_valign\` 控制子项对齐，\`gap\` 控制间距。在详细中可更新现有布局或包围所选块。`,
      ko: `- \`text_align\`은 상자 안의 글자, \`block_align\`은 상자 전체를 정렬한다. 문자 배경에는 \`text_background\`, 상자 배경에는 \`block_background\`를 쓴다.
- 높이가 있는 상자 안에서는 \`valign\`, 용지 본문 영역에서는 \`page_valign\`으로 세로 위치를 지정한다.
- \`layout:row\` 또는 \`layout:column\` 범위 안에서 빈 줄로 단락을 나눈다. \`layout_align\`과 \`layout_valign\`으로 하위 항목을 정렬하고 \`gap\`으로 간격을 정한다. 상세에서 기존 배치를 바꾸거나 선택 블록을 새로 감쌀 수 있다.`,
    },
    keywords: ["配置", "揃え", "背景", "縦", "横", "align", "layout", "对齐", "정렬"],
    related: ["param.text_align", "param.block_align", "param.layout", "param.page_valign"],
    examples: [
      {
        code: `<!-- kmark width:80mm block_align:center text_align:right block_background:#e2f0ee color:#18463c padding:2mm -->
Total   128

<!-- kmark { layout:row(align:center valign:top) gap:6mm -->
Approved   120

Pending   8
<!-- kmark } -->`,
        result: {
          ja: "中央の枠内で合計を右揃え。下の2段落を横に並べる。",
          en: "The centered box has a right-aligned total. The two paragraphs below share a row.",
          zh: "合计在居中框内右对齐，下方两段并排显示。",
          ko: "가운데 상자 안에서 합계는 오른쪽에 맞춰지고 아래 두 단락은 나란히 표시된다.",
        },
      },
    ],
  },
  {
    id: "formatting.migration",
    parent: "formatting",
    title: { ja: "旧記法の文書を移行する", en: "Migrate legacy documents", zh: "迁移旧版写法", ko: "이전 표기 변환" },
    body: {
      ja: `開いただけでは原文は変わらない。**詳細 → 文書の旧記法を変換** を実行し、プレビューと原文を照合してから保存する。変換はまとめて元に戻せる。

- \`w\`、\`h\` は \`width\`、\`height\`。\`orientation:landscape\` は \`page_direction:horizontal\`。
- \`background_color\` は \`text_background\`。\`bg\` などは文字範囲なら \`text_background\`、ブロックなら \`block_background\`。
- \`align\` は文字・枠・並べた要素のどれを揃えるかを確認する。解釈が複数ある箇所は手で正規名に直す。`,
      en: `Opening a file leaves its source intact. Run **More → Convert legacy syntax**, compare source and preview, then save. Undo reverses the conversion in one step.

- \`w\` and \`h\` become \`width\` and \`height\`. \`orientation:landscape\` becomes \`page_direction:horizontal\`.
- Replace \`background_color\` with \`text_background\`. For \`bg\`, use \`text_background\` on inline text or \`block_background\` on a block.
- For \`align\`, decide whether to position text, a box or children in a layout. Edit ambiguous cases manually using the canonical keys.`,
      zh: `打开文件时原文保持不变。执行 **详细 → 转换旧语法**，对照原文和预览后保存。可一次撤销整次转换。

- \`w\`、\`h\` 改为 \`width\`、\`height\`。\`orientation:landscape\` 改为 \`page_direction:horizontal\`。
- \`background_color\` 改为 \`text_background\`。\`bg\` 用于文字时选 \`text_background\`，用于块时选 \`block_background\`。
- 遇到 \`align\` 时先确定要对齐文字、框还是布局内的子项。仍有歧义的地方手动改为规范键名。`,
      ko: `파일을 열기만 하면 원문이 유지된다. **상세 → 이전 구문 변환**을 실행하고 원문과 미리 보기를 비교한 후 저장한다. 한 번에 변환 전체를 실행 취소할 수 있다.

- \`w\`와 \`h\`는 \`width\`와 \`height\`로, \`orientation:landscape\`는 \`page_direction:horizontal\`로 바꾼다.
- \`background_color\`는 \`text_background\`다. \`bg\`는 문자에서는 \`text_background\`, 블록에서는 \`block_background\`를 쓴다.
- \`align\`은 글자, 상자, 배치 안의 하위 항목 중 무엇을 정렬할지 확인한다. 모호한 곳은 표준 키로 직접 바꾼다.`,
    },
    keywords: ["旧記法", "移行", "変換", "互換", "migration", "aliases", "legacy", "迁移", "이전"],
    related: ["formatting.layout", "param.page_direction", "reference"],
  },
];
