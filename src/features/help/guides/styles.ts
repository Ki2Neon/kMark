import type { HelpTopic } from "../types.ts";

export const stylesTopics: readonly HelpTopic[] = [
  {
    id: "formatting.styles",
    parent: "formatting",
    title: { ja: "書式に名前を付けて使い回す", en: "Reuse a named style", zh: "复用命名样式", ko: "이름을 붙여 서식 재사용", vi: "Dùng lại kiểu có tên" },
    body: {
      ja: `ツールバーの **詳細 → スタイル** を開く。一覧にある \`define\` と \`use\` でスタイルを管理する。

\`define\` を単独のコメントに書き、後の \`use\` から参照する。名前は半角英数字・\`_\`・\`-\`。定義を変えると参照先の見た目が揃う。同名を再定義すると以後の参照に効く。明示改ページを越えても使える。

一部だけ変えるなら \`use\` と同じ階層に直接値を書く。定義した値より直接指定が優先される。定義できる項目は [一覧](#reference) で確認する。`,
      en: `Choose **More → Styles** on the toolbar to find \`define\` and \`use\`.

Put \`define\` in its own directive before any \`use\`. Names accept ASCII letters, digits, \`_\` and \`-\`. Editing the definition updates its uses. Redefining a name affects subsequent uses, even across explicit page breaks.

Set a value directly beside \`use\` for a local override. See the [reference](#reference) for settings allowed in definitions.`,
      zh: `在工具栏中选择 **详细 → 样式**，可在列表中找到 \`define\` 和 \`use\`。

用单独一条 \`define\` 指令定义样式，后文用 \`use\` 引用。名称可含英文字母、数字、\`_\` 和 \`-\`。修改定义会影响引用处。重新定义同名样式只影响后续引用，显式分页后仍有效。

若只改一处，在 \`use\` 同级直接指定值即可覆盖样式。可定义的项目参见 [参数表](#reference)。`,
      ko: `도구 모음에서 **상세 → 스타일**을 열면 목록에 \`define\`과 \`use\`가 표시된다.

별도 지시문에 \`define\`을 쓰고 뒤에서 \`use\`로 참조한다. 이름에는 영문자, 숫자, \`_\`, \`-\`를 쓴다. 정의를 수정하면 참조한 곳이 함께 바뀐다. 같은 이름을 다시 정의하면 이후부터 적용되며 명시적 페이지 나누기 뒤에도 사용할 수 있다.

한 곳만 바꾸려면 \`use\` 옆에 값을 직접 지정한다. 정의할 수 있는 항목은 [참조 목록](#reference)에서 확인한다.`,
      vi: `Mở **Thêm → Kiểu** trên thanh công cụ. Dùng \`define\` trong chú thích riêng trước nơi dùng kiểu. Tham chiếu tên bằng \`use\`. Trường ghi trực tiếp được ưu tiên hơn trường cùng tên trong kiểu. Xem [Tra cứu tham số](#reference).`,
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
          vi: "Hai dòng đều đậm. PASS màu xanh lục, còn FAIL được đổi thành đỏ.",
        },
      },
    ],
  },
  {
    id: "formatting.layout",
    parent: "formatting",
    title: { ja: "ブロックの配置と文字揃え", en: "Position blocks and align text", zh: "块的放置与文字对齐", ko: "블록 배치와 글자 정렬", vi: "Đặt vị trí khối và căn chữ" },
    body: {
      ja: `- **詳細** で複数の段落を囲み、\`layout:row\` で横並び、\`layout:column\` で縦並びにする。間隔は \`gap\` で指定する。
- 全体の寸法・余白・装飾は開始行の直前に、直下の子のものは開始行に書く。開始行の \`layout_align\` と \`layout_valign\` は下位にも引き継がれ、指定した軸だけを上書きできる。
- 寸法を省略した段落は文字と内側余白に合わせる。\`ratio\` で分けた各領域の中央にブロックを置くには \`layout:row(align:center valign:center)\`。\`layout_align\` と \`layout_valign\` でも指定できる。
- \`margin\` はブロックの外側、\`padding\` は内側の余白。\`width:fit\` や \`height:fit\` で縮めたブロックは \`margin:auto\` で枠の中央に置ける。
- ブロック内の横揃えは \`align\`、縦揃えは \`valign\`。文字の背景は \`text_background\`、枠は \`block_background\`。用紙の本文領域内での縦位置は \`page_valign\`。
- \`x\` は左右、\`y\` は上下に適用する。同じ階層では個別の辺、軸、一括指定の順に優先する。\`padding:2mm(x:4mm left:8mm)\` なら上下各2mm、右4mm、左8mm。`,
      en: `- In **More**, enclose the paragraphs in a \`layout:row\` or \`layout:column\` scope. Set the spacing with \`gap\`.
- Set size, spacing and decoration above the opening line for the whole layout or on it for direct children. Nested layouts inherit \`layout_align\` and \`layout_valign\` from the opening line. Override either axis independently.
- Paragraphs fit their text and padding by default. Use \`layout:row(align:center valign:center)\` to center blocks in their \`ratio\` slots. The same settings are available as \`layout_align\` and \`layout_valign\`.
- Use \`margin\` outside a block and \`padding\` inside. Center a block sized with \`width:fit\` or \`height:fit\` using \`margin:auto\`.
- Inside a block, use \`align\` horizontally and \`valign\` vertically. Use \`text_background\` behind letters and \`block_background\` across the box. Use \`page_valign\` for vertical placement in the body of a page.
- Use \`x\` for left and right, \`y\` for top and bottom. At the same level, sides override axes and axes override shorthand. With \`padding:2mm(x:4mm left:8mm)\`, the top and bottom each get 2 mm, the right 4 mm and the left 8 mm.`,
      zh: `- 在**详细**中将多个段落放入同一范围，用 \`layout:row\` 横排或 \`layout:column\` 竖排。用 \`gap\` 设置间距。
- 在起始行的上一行设置布局整体的尺寸、边距和装饰，在起始行设置直接子块的这些属性。嵌套布局会继承起始行的 \`layout_align\` 和 \`layout_valign\`，可单独覆盖任一方向。
- 段落默认按文字和内边距确定大小。使用 \`layout:row(align:center valign:center)\` 将块放在各自 \`ratio\` 分区的中央。也可使用 \`layout_align\` 和 \`layout_valign\`。
- \`margin\` 设置外边距，\`padding\` 设置内边距。用 \`width:fit\` 或 \`height:fit\` 缩小块后，可用 \`margin:auto\` 将块居中。
- 块内水平对齐用 \`align\`，垂直对齐用 \`valign\`。文字背景用 \`text_background\`，整块背景用 \`block_background\`。纸张正文区域中的垂直位置用 \`page_valign\`。
- \`x\` 同时设置左右，\`y\` 同时设置上下。同一层级按单边、轴、整体的顺序优先。\`padding:2mm(x:4mm left:8mm)\` 表示上下各 2 mm、右侧 4 mm、左侧 8 mm。`,
      ko: `- **상세**에서 여러 단락을 묶고 \`layout:row\`로 가로 배치하거나 \`layout:column\`으로 세로 배치한다. 간격은 \`gap\`으로 지정한다.
- 레이아웃 전체의 크기와 여백, 꾸밈은 시작 줄 바로 위에, 바로 아래 자식 블록의 설정은 시작 줄에 쓴다. 하위 레이아웃은 시작 줄의 \`layout_align\`과 \`layout_valign\`을 상속하며 각 축을 따로 바꿀 수 있다.
- 문단은 기본적으로 글자와 안쪽 여백에 맞춰진다. \`layout:row(align:center valign:center)\`로 각 \`ratio\` 칸의 중앙에 블록을 배치한다. \`layout_align\`과 \`layout_valign\`으로도 지정할 수 있다.
- \`margin\`은 바깥 여백, \`padding\`은 안쪽 여백이다. \`width:fit\` 또는 \`height:fit\`으로 줄인 블록은 \`margin:auto\`로 가운데에 놓는다.
- 블록 내부는 \`align\`으로 가로 정렬하고 \`valign\`으로 세로 정렬한다. 글자 배경에는 \`text_background\`, 블록 배경에는 \`block_background\`를 쓴다. 용지 본문 영역의 세로 위치는 \`page_valign\`으로 정한다.
- \`x\`는 좌우, \`y\`는 상하를 지정한다. 같은 단계에서는 개별 변, 축, 전체 순으로 우선한다. \`padding:2mm(x:4mm left:8mm)\`는 위아래 각각 2mm, 오른쪽 4mm, 왼쪽 8mm를 적용한다.`,
      vi: `- Trong **Thêm**, nhóm các đoạn bằng \`layout:row\` để xếp ngang hoặc \`layout:column\` để xếp dọc. Đặt khoảng cách bằng \`gap\`.
- Ghi kích thước, lề và trang trí cho cả bố cục ngay trên dòng mở và cho các khối con trực tiếp ở dòng mở. Bố cục lồng nhau kế thừa \`layout_align\` và \`layout_valign\` từ dòng mở. Có thể ghi đè từng trục riêng.
- Đoạn văn mặc định vừa với chữ và lề trong. Dùng \`layout:row(align:center valign:center)\` để đặt khối ở giữa mỗi ô chia bằng \`ratio\`. Có thể viết \`layout_align\` và \`layout_valign\`.
- Dùng \`margin\` cho lề ngoài và \`padding\` cho lề trong. Dùng \`margin:auto\` để căn giữa khối đã thu nhỏ bằng \`width:fit\` hoặc \`height:fit\`.
- Trong khối, dùng \`align\` để căn ngang và \`valign\` để căn dọc. Dùng \`text_background\` cho nền chữ, \`block_background\` cho nền khối và \`page_valign\` cho vị trí dọc trong vùng văn bản của trang.
- Dùng \`x\` cho trái và phải, \`y\` cho trên và dưới. Ở cùng cấp, ưu tiên từng cạnh, sau đó đến trục rồi đến giá trị chung. Với \`padding:2mm(x:4mm left:8mm)\`, trên và dưới mỗi bên 2 mm, bên phải 4 mm và bên trái 8 mm.`,
    },
    keywords: ["配置", "揃え", "背景", "縦", "横", "align", "margin", "padding", "layout", "layout_align", "layout_valign", "对齐", "정렬"],
    related: ["formatting.ratio", "group.layout", "param.align", "param.valign", "group.margin", "group.padding", "param.layout", "param.page_valign"],
    examples: [
      {
        code: `<!-- kmark width:80mm margin:0 auto align:right block_background:#e2f0ee color:#18463c padding:2mm -->
Total   128

<!-- kmark height:32mm -->
<!-- kmark { layout:row(align:center valign:center) ratio:1:1:1 gap:4mm -->
<!-- kmark layout_valign:top -->
A

B

<!-- kmark layout_valign:bottom -->
C
<!-- kmark } -->`,
        result: {
          ja: "中央の枠内で合計を右揃え。下の行では A は上端、B は中央、C は下端に並ぶ。",
          en: "The centered box has a right-aligned total. In the next row, A sits at the top, B in the middle and C at the bottom.",
          zh: "合计在居中框内右对齐。下一行 A 靠上，B 居中，C 靠下。",
          ko: "가운데 상자 안에서 합계는 오른쪽에 맞춰진다. 다음 행에서 A는 위쪽, B는 가운데, C는 아래쪽에 놓인다.",
          vi: "Khung căn giữa có tổng số căn phải. Ở hàng dưới, A nằm trên, B ở giữa và C nằm dưới.",
        },
      },
      {
        code: `<!-- kmark height:60mm -->
<!-- kmark { layout:col ratio:1:1 -->
<!-- kmark height:100% border_size:1px valign:center -->
A

<!-- kmark layout_valign:center border_size:1px -->
B
<!-- kmark } -->`,
        result: {
          ja: "上の段落は高さ 30 mm で、A が上下中央に揃う。下の段落は B に合わせた高さで、枠線ごと中央に置かれる。",
          en: "A is vertically centered in a 30 mm tall box. The box around B fits its text and sits halfway down the lower slot.",
          zh: "上方的段落高 30 mm，A 在其中垂直居中。下方的段落高度适应文字 B，整个边框在下方区域垂直居中。",
          ko: "위쪽 단락의 높이는 30mm이고 A는 그 안에서 세로 중앙에 맞춰진다. 아래쪽 단락은 B에 맞는 높이로 테두리와 함께 아래 칸의 세로 중앙에 놓인다.",
          vi: "A nằm giữa theo chiều dọc trong khung cao 30 mm. Khung dưới vừa với chữ B và nằm giữa ô dưới theo chiều dọc.",
        },
      },
    ],
  },
  {
    id: "formatting.ratio",
    parent: "formatting",
    title: { ja: "表・画像・用紙を比率で分ける", en: "Divide table columns, images and page space", zh: "按比例分配表格列宽、图片和页面空间", ko: "비율로 표 열, 이미지 및 용지 공간 나누기", vi: "Chia cột bảng, ảnh và không gian trang" },
    body: {
      ja: `## ツールバーで設定する
1. 表のセルにカーソルを置くか、並べるブロックを選ぶ。**詳細** で \`ratio\` を検索する。
2. **適用範囲** を **表の列幅**、**横に分割**、**縦に分割** から選ぶ。初期値は各列・各枠とも \`1\`。値を確認して **適用** を押す。**均等分割** で等分に戻し、**指定を削除** で比率だけを外せる。

## 横幅と列幅
1. [表](#writing.tables) の直前や配置範囲の開始行で \`ratio\` の候補を確定すると、列数や項目数に合わせて \`1\` が入る。3列なら \`<!-- kmark ratio:1:1:1 -->\`。セル結合前の列数で数える。\`ratio:\` を手入力すると、補った値が選択され、そのまま打ち替えられる。
2. 画像や段落を左右に並べるには、範囲に \`layout:row ratio:1:2\` を指定する。範囲の開始行を \`<!-- k { ratio:1:2 -->\` とだけ書いても横並びになる。空行で分けたブロックが1枠ずつ入る。画像や動画も同じ行や連続した行ならまとめて1枠。旧原稿で枠数が合わなければ警告を表示し、原稿は変更しない。入れ子の表や配置の比率は別に指定する。
3. 単位なしの正の整数は比率。固定長なら正の数に \`px\`、\`pt\`、\`pc\`、\`mm\`、\`cm\`、\`in\` を付ける。\`10.5mm\` のように小数も使える。\`gap\` と固定長を除いた残りを比率で分ける。

比率の個数が合っていれば、列や項目の移動・削除に合わせて比率も変わる。追加分は \`1\`。共有スタイルや \`wrap:true\` の繰り返しは維持する。

## 用紙の残りを上下に分ける
\`layout:col\` は \`layout:column\` の短縮形。\`ratio\` を加えると、[用紙表示と印刷](#paper.print) では見出しや本文の下に残る高さを使う。収まらない表や文章は枠内に縮小する。文字が小さすぎたら、比率を変えるか、直前に \`<!-- --- -->\` の行を挿入して新しいページから始める。連続表示では高さを内容に合わせる。全体の高さを固定するには開始行のすぐ上に \`<!-- k height:120mm -->\` と書く。

## 配置が変わらないとき
比率の個数と列数やブロック数を合わせる。\`0\`、負数、単位なしの小数、空の項目は使えない。配置範囲で \`wrap:true\` を使うと、指定した比率を次の行（縦並びでは次の列）で繰り返す。`,
      en: `## Set proportions from the toolbar
1. Put the caret in a table cell or select the blocks to arrange. Open **More** and search for \`ratio\`.
2. Under **Apply to**, choose **Table columns**, **Split horizontally** or **Split vertically**. Each entry starts at \`1\`. Check the values and choose **Apply**. Choose **Equal sizes** to reset them or **Remove setting** to clear just the ratio.

## Divide a row or table
1. Accept the \`ratio\` suggestion just above a [table](#writing.tables) or in a layout’s opening comment. Each column or item gets a weight of \`1\`. Three columns before merging give \`<!-- kmark ratio:1:1:1 -->\`. Typing \`ratio:\` also selects the inserted values so you can replace them.
2. Put \`layout:row ratio:1:2\` on a scope to arrange images or paragraphs side by side. A scope opened with \`<!-- k { ratio:1:2 -->\` defaults to a horizontal row. Each block separated by a blank line gets one slot. Images and videos on the same or consecutive lines share a slot. If an older document has a different number of weights, a warning appears and the source stays unchanged. Set ratios separately for tables and layouts inside a slot.
3. Positive integers are weights. For fixed lengths, add \`px\`, \`pt\`, \`pc\`, \`mm\`, \`cm\` or \`in\` to a positive number, such as \`10.5mm\`. The weights divide the space left after \`gap\` and fixed lengths.

When the counts match, moving or deleting columns or items also moves or deletes their weights. New entries get \`1\`. Shared styles and repeating patterns with \`wrap:true\` stay unchanged.

## Divide the remaining page height
\`layout:col\` is short for \`layout:column\`. Add \`ratio\` to divide the space below earlier headings and text in [paper view and print](#paper.print). Oversized tables and text shrink to fit their slots. If text becomes too small, change the weights or put \`<!-- --- -->\` on its own line before the layout to start a new page. Continuous view sizes the layout to its content. To set the layout height, write \`<!-- k height:120mm -->\` immediately above its opening line.

## If the layout does not change
Check that the number of entries matches the columns or blocks. Avoid zero, negative values, unitless fractions and empty entries. Inside a layout, \`wrap:true\` repeats the weights on the next row or, for stacked items, the next column.`,
      zh: `## 使用工具栏设置比例
1. 将光标放入单元格或选中需要排列的块。打开 **详细** 并搜索 \`ratio\`。
2. 在 **应用范围** 中选择 **表格列宽**、**横向分割** 或 **纵向分割**。各项初始值为 \`1\`。确认数值后点击 **应用**。点击 **均分** 恢复等分，点击 **移除设置** 只清除比例。

## 分配横向空间和列宽
1. 在[表格](#writing.tables)正上方或布局范围的起始注释里确认 \`ratio\` 候选项，每列或每项都会自动填入 \`1\`。合并单元格前有三列时，结果为 \`<!-- kmark ratio:1:1:1 -->\`。手动输入 \`ratio:\` 后，自动填入的值会被选中，可直接改写。
2. 在范围内指定 \`layout:row ratio:1:2\`，即可左右并排放置图片或段落。范围起始行只写 \`<!-- k { ratio:1:2 -->\` 时默认为横排。用空行分隔各块，每块占一格。同一行或连续行的图片和视频共用一格。旧文档的比例数量不匹配时会显示警告，原文保持不变。嵌套的表格和布局需要单独设置比例。
3. 无单位的正整数表示比例。固定长度为正数加 \`px\`、\`pt\`、\`pc\`、\`mm\`、\`cm\` 或 \`in\`，可以带小数，如 \`10.5mm\`。扣除 \`gap\` 和固定长度后，按比例分配剩余空间。

比例项数与列数或布局项数一致时，移动或删除列或布局项会同步调整比例。新增项的比例为 \`1\`。共享样式和 \`wrap:true\` 的重复模式保持不变。

## 上下分配当前页的剩余高度
\`layout:col\` 是 \`layout:column\` 的简写。加上 \`ratio\` 后，[纸张视图和打印](#paper.print)会分配标题和正文下方的剩余高度。表格或文字放不下时会自动缩小。如果文字太小，可调整比例，或在布局前单独写一行 \`<!-- --- -->\` 从新页开始。连续视图根据内容决定高度，要固定整体高度，请在起始行的上一行写 \`<!-- k height:120mm -->\`。

## 布局没有变化时
检查比例项数是否与列数或块数一致。不能使用零、负数、无单位的小数或空项。布局中的 \`wrap:true\` 会在下一行重复使用这些比例，竖排则在下一列重复。`,
      ko: `## 도구 모음에서 비율 설정하기
1. 표 안의 셀에 커서를 두거나 배치할 블록을 선택하고 **상세**에서 \`ratio\`를 검색한다.
2. **적용 범위**에서 **표 열 너비**, **가로로 나누기**, **세로로 나누기** 중 하나를 고른다. 각 항목의 초깃값은 \`1\`이다. 값을 확인한 뒤 **적용**을 누른다. **균등 분할**로 균등하게 되돌리고 **설정 제거**로 비율만 지울 수 있다.

## 가로 공간과 열 너비 나누기
1. [표](#writing.tables) 바로 위나 레이아웃 시작 주석에서 \`ratio\` 후보를 확정하면 열이나 항목마다 \`1\`이 들어간다. 셀 병합 전 열이 3개면 \`<!-- kmark ratio:1:1:1 -->\`이 된다. \`ratio:\`를 직접 입력하면 자동으로 채운 값이 선택되어 바로 바꿀 수 있다.
2. 범위에 \`layout:row ratio:1:2\`를 지정하면 이미지나 단락을 좌우로 놓을 수 있다. 범위 시작 줄에 \`<!-- k { ratio:1:2 -->\`만 써도 가로로 배치된다. 빈 줄로 나눈 블록마다 한 칸을 쓴다. 같은 줄이나 연속된 줄의 이미지와 동영상은 한 칸을 공유한다. 기존 문서의 비율 개수가 맞지 않으면 경고를 표시하고 원문은 유지한다. 중첩된 표와 레이아웃은 비율을 따로 지정한다.
3. 단위 없는 양의 정수는 비율이다. 고정 길이는 양수 뒤에 \`px\`, \`pt\`, \`pc\`, \`mm\`, \`cm\`, \`in\`을 붙인다. \`10.5mm\`처럼 소수도 쓸 수 있다. \`gap\`과 고정 길이를 제외한 나머지를 비율대로 나눈다.

비율 개수와 열 또는 항목 수가 같으면 열이나 항목을 이동하거나 삭제할 때 비율도 함께 바뀐다. 추가한 항목의 비율은 \`1\`이다. 공유 스타일과 \`wrap:true\`의 반복 패턴은 그대로 유지된다.

## 페이지에 남은 높이 나누기
\`layout:col\`은 \`layout:column\`의 줄임말이다. \`ratio\`를 추가하면 [용지 보기와 인쇄](#paper.print)에서 앞에 작성한 제목과 본문 아래 남은 높이를 나눈다. 칸보다 큰 표와 글은 축소한다. 글자가 너무 작으면 비율을 조정하거나 레이아웃 앞에 \`<!-- --- -->\`을 한 줄로 넣어 새 페이지에서 시작한다. 연속 보기에서는 내용에 맞춰 높이가 정해진다. 전체 높이를 고정하려면 시작 줄 바로 위에 \`<!-- k height:120mm -->\`을 쓴다.

## 배치가 바뀌지 않을 때
비율 개수와 열 또는 블록 수가 같은지 확인한다. 0, 음수, 단위 없는 소수, 빈 항목은 쓸 수 없다. 레이아웃에 \`wrap:true\`를 지정하면 다음 행에 같은 비율을 반복한다. 세로 배치는 다음 열에 반복한다.`,
      vi: `## Đặt tỷ lệ trên thanh công cụ
1. Đặt con trỏ trong ô hoặc chọn các khối. Mở **Thêm** và kiểm tra **Áp dụng cho**.
2. Chọn **Cột trong bảng**, **Chia theo chiều ngang** hoặc **Chia theo chiều dọc**. Chọn **Kích thước bằng nhau** để chia đều.
3. Mỗi phần có giá trị ban đầu là \`1\`. Kiểm tra các giá trị rồi nhấn **Áp dụng**. Dùng **Xóa thiết lập** để bỏ tỷ lệ.

Khi chọn gợi ý \`ratio\` ngay trên bảng hoặc trong chú thích mở bố cục, mỗi cột hoặc mục nhận giá trị \`1\`. Với ba cột trước khi gộp ô, kết quả là \`<!-- kmark ratio:1:1:1 -->\`. Nếu gõ \`ratio:\`, bạn có thể ghi đè ngay các giá trị được tự động chọn.

Khi số giá trị khớp với số cột hoặc mục, tỷ lệ thay đổi theo thao tác di chuyển hoặc xóa. Mục mới nhận giá trị \`1\`. Kiểu dùng chung và mẫu lặp với \`wrap:true\` được giữ nguyên.

## Chia chiều rộng và chiều cao
Mỗi khối cách nhau bằng dòng trống chiếm một ô. Ảnh và video trên cùng một dòng hoặc các dòng liên tiếp dùng chung một ô. Nếu số tỷ lệ trong tài liệu cũ không khớp, ứng dụng cảnh báo và giữ nguyên văn bản gốc.

Dùng trọng số nguyên dương hoặc độ dài cố định, phân cách bằng dấu hai chấm. Với \`layout:column\`, thêm \`ratio\` để chia chiều cao còn lại của trang sau khi trừ khoảng cách. Xem [Bảng](#writing.tables) và [In](#paper.print).`,
    },
    keywords: ["ratio", "layout:row", "layout:col", "layout:column", "wrap", "gap", "分割比率", "列幅", "均等", "縮小", "column width", "weights", "列宽", "비율"],
    related: ["formatting.layout", "param.ratio", "writing.tables", "paper.scope", "param.wrap"],
    examples: [
      {
        code: `<!-- kmark ratio:80px:1:3 -->
| ID | Item | Notes |
| ---: | :--- | :--- |
| 1 | A | Checked |`,
        result: {
          ja: "番号の列を 80 px に固定し、残りを1対3に分ける。表が幅 800 px なら列幅は 80、180、540 px。",
          en: "The first column takes 80 px. The other two share the remaining width in a 1 to 3 ratio. An 800 px table gives widths of 80, 180 and 540 px.",
          zh: "首列固定为 80 px，剩余宽度按 1 比 3 分配。表宽为 800 px 时，列宽分别为 80、180 和 540 px。",
          ko: "첫 열은 80px로 고정하고 나머지 너비를 1 대 3으로 나눈다. 표 너비가 800px이면 각 열은 80, 180, 540px이다.",
          vi: "Cột đầu rộng 80 px. Hai cột còn lại theo tỷ lệ 1:3. Với bảng rộng 800 px, ba cột rộng 80, 180 và 540 px.",
        },
      },
      {
        code: `<!-- kmark { layout:row ratio:1:2 gap:4mm -->
<!-- kmark border_size:1px padding:4px -->
A

<!-- kmark border_size:1px padding:4px -->
B
<!-- kmark } -->`,
        result: {
          ja: "左右の枠の幅が1対2になる。A と B をそれぞれ画像の記法に置き換えても同じ配分。",
          en: "B gets twice as much width as A. Replace each label with Markdown for an image to use the same proportions for pictures.",
          zh: "B 的宽度是 A 的两倍。将两个标签分别替换为 Markdown 图片语法，图片也会按相同比例分配空间。",
          ko: "B는 A의 두 배 너비를 차지한다. A와 B를 각각 Markdown 이미지 표기로 바꿔도 같은 비율을 쓴다.",
          vi: "B rộng gấp đôi A. Thay nhãn bằng cú pháp ảnh Markdown để chia ảnh theo cùng tỷ lệ.",
        },
      },
      {
        code: `# Report

<!-- kmark { layout:col ratio:1:2 gap:7mm -->
| ID | Item |
| ---: | :--- |
| 1 | A |

<!-- kmark border_size:1px padding:4px -->
Notes
<!-- kmark } -->`,
        result: {
          ja: "用紙表示で見出しの下に 223 mm 残れば、7 mm の間隔を引いて上の枠は 72 mm、下の枠は 144 mm になる。",
          en: "In paper view, if 223 mm remain below the heading, the 7 mm gap leaves 72 mm for the upper slot and 144 mm for the lower slot.",
          zh: "在纸张视图中，如果标题下方还剩 223 mm，扣除 7 mm 间距后，上方分得 72 mm，下方分得 144 mm。",
          ko: "용지 보기에서 제목 아래에 223mm가 남으면 7mm 간격을 제외하고 위 칸에 72mm, 아래 칸에 144mm를 할당한다.",
          vi: "Nếu còn 223 mm dưới tiêu đề, trừ khoảng cách 7 mm sẽ còn 72 mm cho ô trên và 144 mm cho ô dưới.",
        },
      },
    ],
  },
  {
    id: "formatting.migration",
    parent: "formatting",
    title: { ja: "旧記法の文書を移行する", en: "Migrate legacy documents", zh: "迁移旧版写法", ko: "이전 표기 변환", vi: "Chuyển đổi tài liệu cũ" },
    body: {
      ja: `開いただけでは原文は変わらない。**詳細 → 文書の旧記法を変換** を実行し、プレビューと原文を照合してから保存する。変換はまとめて元に戻せる。

- \`w\`、\`h\` は \`width\`、\`height\`。\`orientation:landscape\` は \`page_direction:horizontal\`。
- \`background_color\` は \`text_background\`。\`bg\` などは文字範囲なら \`text_background\`、ブロックなら \`block_background\`。
- 次の旧指定は警告して無視し、自動変換しない。\`block_align\`・\`block_valign\` とその括弧記法は [ブロックの配置](#formatting.layout) を参照。\`layout_ratio\`・\`table_ratio\` と括弧内の比率は \`ratio:1:2\` と書き直す。
- 画像・動画の \`object_position:top_right\`・\`pos:top_right\` は \`align:right valign:top\` に書き換える。旧指定は自動変換されない。`,
      en: `Opening a file leaves its source intact. Run **More → Convert legacy syntax**, compare source and preview, then save. Undo reverses the conversion in one step.

- \`w\` and \`h\` become \`width\` and \`height\`. \`orientation:landscape\` becomes \`page_direction:horizontal\`.
- Replace \`background_color\` with \`text_background\`. For \`bg\`, use \`text_background\` on inline text or \`block_background\` on a block.
- kMark warns about retired keys and skips them during rendering and migration. For \`block_align\`, \`block_valign\` and their grouped forms, see [block placement](#formatting.layout). Replace \`layout_ratio\`, \`table_ratio\` and grouped ratios with a plain field such as \`ratio:1:2\`.
- Replace \`object_position:top_right\` or \`pos:top_right\` with \`align:right valign:top\` on images and videos. This change is manual.`,
      zh: `打开文件时原文保持不变。执行 **详细 → 转换旧语法**，对照原文和预览后保存。可一次撤销整次转换。

- \`w\`、\`h\` 改为 \`width\`、\`height\`。\`orientation:landscape\` 改为 \`page_direction:horizontal\`。
- \`background_color\` 改为 \`text_background\`。\`bg\` 用于文字时选 \`text_background\`，用于块时选 \`block_background\`。
- 旧参数会触发警告，渲染时忽略，不自动转换。\`block_align\`、\`block_valign\` 及其括号写法参见[块的位置](#formatting.layout)。将 \`layout_ratio\`、\`table_ratio\` 和括号内的比例改写为 \`ratio:1:2\`。
- 图片和视频的 \`object_position:top_right\` 或 \`pos:top_right\` 需手动改为 \`align:right valign:top\`。`,
      ko: `파일을 열기만 하면 원문이 유지된다. **상세 → 이전 구문 변환**을 실행하고 원문과 미리 보기를 비교한 후 저장한다. 한 번에 변환 전체를 실행 취소할 수 있다.

- \`w\`와 \`h\`는 \`width\`와 \`height\`로, \`orientation:landscape\`는 \`page_direction:horizontal\`로 바꾼다.
- \`background_color\`는 \`text_background\`다. \`bg\`는 문자에서는 \`text_background\`, 블록에서는 \`block_background\`를 쓴다.
- 폐기된 키는 경고 후 무시하며 자동 변환하지 않는다. \`block_align\`, \`block_valign\`과 괄호 표기는 [블록 배치](#formatting.layout)를 참고한다. \`layout_ratio\`, \`table_ratio\`와 괄호 안의 비율은 \`ratio:1:2\`처럼 쓴다.
- 이미지와 동영상의 \`object_position:top_right\` 또는 \`pos:top_right\`를 \`align:right valign:top\`으로 직접 바꾼다.`,
      vi: `Khi mở tệp, mã nguồn được giữ nguyên. Chọn **Thêm → Chuyển đổi cú pháp cũ**, so sánh mã nguồn và bản xem trước rồi lưu. Có thể hoàn tác toàn bộ trong một bước.

- kMark cảnh báo, bỏ qua và không tự chuyển đổi các khóa cũ. Xem [vị trí khối](#formatting.layout) cho \`block_align\`, \`block_valign\` và dạng nhóm. Thay \`layout_ratio\`, \`table_ratio\` và tỷ lệ trong ngoặc bằng \`ratio:1:2\`.
- Với ảnh và video, hãy đổi thủ công \`object_position:top_right\` hoặc \`pos:top_right\` thành \`align:right valign:top\`.`,
    },
    keywords: ["旧記法", "移行", "変換", "互換", "migration", "aliases", "legacy", "迁移", "이전"],
    related: ["formatting.underline", "formatting.layout", "param.page_direction", "reference"],
  },
];
