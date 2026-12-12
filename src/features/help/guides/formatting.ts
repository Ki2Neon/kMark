import type { HelpTopic } from "../types.ts";

export const formattingTopics: readonly HelpTopic[] = [
  {
    id: "formatting",
    title: { ja: "ツールバーで書式を変える", en: "Format with the toolbar", zh: "使用工具栏设置格式", ko: "도구 모음으로 서식 지정" },
    body: {
      ja: `1. 本文を選ぶ。文字を選ばずに文字書式を押すと次の入力に、段落書式はカーソルのある段落に反映される。
2. 太字・斜体・下線を切り替える。既定のキーは \`Ctrl+B\`、\`Ctrl+I\`、\`Ctrl+U\`。複数の状態を含む選択は **混在** と表示される。
3. 表、画像、図、用紙などは **詳細** から分類を選ぶかキーを検索し、対象・範囲・値を確認して **適用**。対象外なら編集欄で対象のブロックを選び直す。

## Markdown で書式を付ける
ボタンは \`**太字**\`、\`*斜体*\`、\`***太字と斜体***\`、\`~~取り消し線~~\` を優先する。手入力した記号も状態に反映する。色・下線・継承の打ち消しや、前後の記号で Markdown の解釈が変わる場合は kMark を使う。

## オフとクリアの違い
下の例で B を選ぶ。**太字** をオフにすると \`**\` が外れ、下線の打ち消しは残る。**直接書式をクリア** は選択した文字の Markdown の太字・斜体・取り消し線と文字単位の kMark 指定を外す。B は親の下線を継承する。1項目だけ外すには **詳細 → 指定を削除**。操作を戻すには \`Ctrl+Z\`。`,
      en: `1. Select text. With an empty selection, character formatting applies to the next text you type. Paragraph controls affect the current paragraph.
2. Toggle bold, italic or underline with the buttons or the default keys \`Ctrl+B\`, \`Ctrl+I\` and \`Ctrl+U\`. **Mixed** indicates that the selection contains different styles.
3. For a table, image, diagram or page, open **More**. Choose a category or search for a key. Check the target, scope and value, then **Apply**. If a control is unavailable, select the relevant block in the source.

## Format with Markdown
The toolbar prefers \`**bold**\`, \`*italics*\`, \`***both***\` and \`~~strikethrough~~\`. Buttons reflect marks you type by hand. Colors, underlines and overrides of inherited styles use kMark, as do cases where nearby punctuation would change how Markdown is read.

## Turn off or clear
Select B below. Turning off **Bold** removes \`**\` and keeps the underline override. **Clear direct formatting** removes Markdown bold, italics and strikethrough along with inline kMark styles on the selection. B inherits the underline again. For a single kMark field, choose **More → Remove setting**. Undo with \`Ctrl+Z\`.`,
      zh: `1. 选中正文。没有选区时，字符格式从接下来输入的文字开始生效，段落格式作用于当前段落。
2. 用按钮或默认快捷键 \`Ctrl+B\`、\`Ctrl+I\`、\`Ctrl+U\` 切换粗体、斜体和下划线。选区包含不同样式时显示 **混合**。
3. 对于表格、图片、图表或纸张，打开 **详细**，按类别或键名查找。确认对象、范围和值后选择 **应用**。如果不可用，请在源文档中重新选择相关块。

## 使用 Markdown 设置格式
工具栏优先使用 \`**粗体**\`、\`*斜体*\`、\`***粗斜体***\` 和 \`~~删除线~~\`。按钮也会反映手动输入的标记。颜色、下划线、覆盖继承样式以及相邻符号会影响 Markdown 解析的情况使用 kMark。

## 关闭与清除
选中下例中的 B。关闭 **粗体** 会移除 \`**\`，保留取消下划线的设置。**清除直接格式** 会移除选区中的 Markdown 粗体、斜体、删除线和行内 kMark 样式。B 将重新继承下划线。若只想移除一项 kMark 设置，可在 **详细** 中删除该项。按 \`Ctrl+Z\` 撤销操作。`,
      ko: `1. 본문을 선택한다. 선택 영역이 없으면 문자 서식은 다음 입력부터, 단락 서식은 현재 단락에 적용된다.
2. 버튼이나 기본 단축키 \`Ctrl+B\`, \`Ctrl+I\`, \`Ctrl+U\`로 굵게, 기울임꼴, 밑줄을 전환한다. 서로 다른 서식이 섞이면 **혼합**으로 표시된다.
3. 표, 이미지, 다이어그램, 용지는 **상세**에서 분류를 고르거나 키를 검색한다. 대상, 범위, 값을 확인하고 **적용**한다. 비활성 상태라면 원문에서 해당 블록을 다시 선택한다.

## Markdown으로 서식 지정하기
도구 모음은 \`**굵게**\`, \`*기울임꼴*\`, \`***굵은 기울임꼴***\`, \`~~취소선~~\`을 우선 사용한다. 직접 입력한 기호도 버튼에 반영된다. 색상, 밑줄, 상위 서식 무효화에는 kMark를 사용한다. 주변 기호가 Markdown 해석에 영향을 줄 때도 kMark를 사용한다.

## 끄기와 지우기
아래 B를 선택한다. **굵게**를 끄면 \`**\`가 사라지고 밑줄 해제 설정은 남는다. **직접 서식 지우기**는 선택한 글자의 Markdown 굵게, 기울임꼴, 취소선과 인라인 kMark 서식을 제거한다. B는 상위 밑줄을 다시 상속한다. kMark 설정 한 항목만 지울 때는 **상세**에서 해당 설정을 삭제한다. \`Ctrl+Z\`로 실행을 취소한다.`,
    },
    keywords: ["文字", "段落", "ツールバー", "太字", "斜体", "取り消し線", "bold", "italic", "strikethrough", "混在", "解除", "clear", "direct", "toolbar", "override", "格式", "서식"],
    related: ["formatting.syntax", "formatting.input", "formatting.layout", "paper.scope", "reference"],
    examples: [
      {
        code: `<!-- kmark underline:true -->
A <!-- k { underline:false -->**B**<!-- } --> C`,
        result: {
          ja: "A と C に下線が付き、B は下線のない太字。",
          en: "A and C are underlined. B is bold with no underline.",
          zh: "A 和 C 带下划线，B 为粗体且没有下划线。",
          ko: "A와 C에 밑줄이 생기고 B는 밑줄 없는 굵은 글씨가 된다.",
        },
      },
    ],
  },
  {
    id: "formatting.syntax",
    parent: "formatting",
    title: { ja: "文字・ブロック・範囲を指定する", en: "Target text, blocks and ranges", zh: "指定文本、块和范围", ko: "문자, 블록, 범위 지정" },
    body: {
      ja: `- **単発**　対象の直前の行に \`<!-- kmark キー:値 -->\`。連続する指定は結合され、空行で失効する。対象外の指定が次のブロックに繰り越されることはない。
- **複数ブロック**　開始行に \`<!-- kmark { … -->\`、終了行に \`<!-- kmark } -->\`。入れ子の終了後は外側の設定に戻る。
- **文字**　文中の文字を \`<!-- k { … -->\` と \`<!-- } -->\` で挟む。\`ruby\` はこの範囲で読みを付ける。

\`k\` は \`kmark\` の略。コード内の記法はそのまま表示される。同じキーは対象に近い指定、同じ階層の直接指定同士なら最後の有効値を使う。[用紙の範囲](#paper.scope)には別の規則がある。`,
      en: `- **One block** — Put \`<!-- kmark key:value -->\` directly above the block. Adjacent directives combine. A blank line cancels a pending directive. An inapplicable setting does not move to the next block.
- **Several blocks** — Use \`<!-- kmark { … -->\` and \`<!-- kmark } -->\` on separate lines. Closing a nested range restores the outer settings.
- **Text** — Surround a phrase with \`<!-- k { … -->\` and \`<!-- } -->\`. Use \`ruby\` here for a pronunciation guide.

\`k\` abbreviates \`kmark\`. Code displays these marks literally. The closest setting wins. Among direct settings at the same level, the last valid value wins. See [page scopes](#paper.scope) for paper settings.`,
      zh: `- **单块**　在目标的上一行写 \`<!-- kmark 键:值 -->\`。相邻的指令合并，空行使待应用的指令失效。不适用的设置不会转移给后一个块。
- **多块**　分别用独立的 \`<!-- kmark { … -->\` 和 \`<!-- kmark } -->\` 行包围。嵌套范围结束后恢复外层设置。
- **局部文字**　用 \`<!-- k { … -->\` 和 \`<!-- } -->\` 包住短语。可在这里用 \`ruby\` 标注读音。

\`k\` 是 \`kmark\` 的简写。代码内的标记按原样显示。离目标最近的设置优先，同层直接设置取最后一个有效值。纸张设置参见 [纸张范围](#paper.scope)。`,
      ko: `- **한 블록**　대상 바로 윗줄에 \`<!-- kmark 키:값 -->\`을 쓴다. 연속 지시문은 합쳐지고 빈 줄을 만나면 대기 중인 지정이 취소된다. 대상에 맞지 않는 키는 다음 블록으로 넘어가지 않는다.
- **여러 블록**　\`<!-- kmark { … -->\`와 \`<!-- kmark } -->\`를 각각 한 줄에 쓴다. 중첩 범위를 닫으면 바깥 설정이 복원된다.
- **문자**　문구를 \`<!-- k { … -->\`와 \`<!-- } -->\`로 감싼다. \`ruby\`로 읽는 법을 달 수 있다.

\`k\`는 \`kmark\`의 줄임말이다. 코드 안에서는 기호가 그대로 표시된다. 가까운 설정이 우선하며 같은 단계에서 직접 지정한 값은 마지막 유효 값이 적용된다. [용지 범위](#paper.scope)도 참조한다.`,
    },
    keywords: ["単発", "適用範囲", "囲み", "ルビ", "scope", "inline", "block", "range", "nested", "范围", "범위"],
    related: ["formatting.groups", "formatting.styles", "param.ruby", "paper.scope"],
    examples: [
      {
        code: `<!-- kmark { color:#176c61 -->
<!-- k font_weight:bold -->
Departure

Next stop — <!-- k { ruby:とうきょう -->東京<!-- } -->
<!-- kmark } -->

Arrival`,
        result: {
          ja: "緑の範囲は2段落。先頭だけ太字、東京にルビ、Arrival は範囲外。",
          en: "Two paragraphs are green. Only Departure is bold. 東京 has a reading. Arrival is outside the range.",
          zh: "前两段为绿色。仅 Departure 加粗，東京 标有读音。Arrival 在范围外。",
          ko: "두 단락이 녹색이다. Departure만 굵게 표시되고 東京에 읽는 법이 붙는다. Arrival은 범위 밖이다.",
        },
      },
    ],
  },
  {
    id: "formatting.groups",
    parent: "formatting",
    title: { ja: "設定を括弧でまとめる", en: "Group keys and write values", zh: "组合键名并填写值", ko: "키 묶기와 값 입력" },
    body: {
      ja: `\`font(size:12pt weight:bold)\` は \`font_size:12pt font_weight:bold\` と同じ。正規名を \`_\` で区切った位置で括弧を開ける。\`page(margin:15mm(top:10mm))\` は全辺を 15 mm、上だけを 10 mm にする。括弧はキーをまとめ、波括弧は本文の適用範囲を決める。

空白やコロンを含む文字列は \`"Yu Gothic"\` のように引用する。長さには \`pt\`、\`mm\`、\`px\` などの単位を付ける。単位なしの整数は長さでは px 扱い。色は \`#156c65\` や \`rgb(21, 108, 101)\`。コメント内に \`-->\` を書くと設定が終わる。`,
      en: `\`font(size:12pt weight:bold)\` expands to \`font_size:12pt font_weight:bold\`. Split a canonical name at an underscore to form a group. \`page(margin:15mm(top:10mm))\` sets 15 mm on every edge except the 10 mm top. Parentheses group keys. Braces set the range of text.

Quote strings with spaces or colons, such as \`"Yu Gothic"\`. Give lengths units such as \`pt\`, \`mm\` or \`px\`. Unitless integers in length fields mean pixels. Colors accept \`#156c65\` and \`rgb(21, 108, 101)\`. The sequence \`-->\` ends a directive even inside its text.`,
      zh: `\`font(size:12pt weight:bold)\` 等效于 \`font_size:12pt font_weight:bold\`。在规范键名的下划线处拆分即可分组。\`page(margin:15mm(top:10mm))\` 使上边距为 10 mm，其余为 15 mm。圆括号组合键，花括号确定正文范围。

含空格或冒号的字符串要加引号，如 \`"Yu Gothic"\`。长度可用 \`pt\`、\`mm\`、\`px\`，无单位整数按像素计。颜色可用 \`#156c65\` 或 \`rgb(21, 108, 101)\`。指令内的 \`-->\` 会结束整个指令。`,
      ko: `\`font(size:12pt weight:bold)\`는 \`font_size:12pt font_weight:bold\`와 같다. 표준 키 이름의 밑줄 위치에서 나눠 묶는다. \`page(margin:15mm(top:10mm))\`는 위쪽을 10 mm, 나머지를 15 mm로 설정한다. 소괄호는 키를 묶고 중괄호는 본문 범위를 결정한다.

공백이나 콜론이 있는 문자열은 \`"Yu Gothic"\`처럼 따옴표로 감싼다. 길이에는 \`pt\`, \`mm\`, \`px\` 등의 단위를 붙인다. 길이에 단위 없이 정수를 쓰면 픽셀로 처리된다. 색상에는 \`#156c65\`와 \`rgb(21, 108, 101)\`을 쓸 수 있다. \`-->\`는 지시문을 끝낸다.`,
    },
    keywords: ["括弧", "単位", "グループ", "字句", "色", "groups", "units", "quotes", "分组", "그룹"],
    related: ["formatting.syntax", "formatting.input", "group.font", "group.page"],
    examples: [
      {
        code: `<!-- kmark {
  page(size:A4 margin:15mm(top:10mm))
  font(size:12pt weight:bold)
  color:rgb(21, 108, 101)
-->
Field notes
<!-- kmark } -->`,
        result: {
          ja: "文字は深緑の12pt太字。余白は用紙表示で確認。",
          en: "The text is dark green, bold and 12 pt. Switch to paper view to check margins.",
          zh: "文字为深绿色、12 pt、粗体。在纸张视图中检查页边距。",
          ko: "진녹색 12pt 굵은 글씨다. 용지 보기에서 여백을 확인한다.",
        },
      },
    ],
  },
  {
    id: "formatting.input",
    parent: "formatting",
    title: { ja: "補完・コメント切替・警告", en: "Completion, comments and warnings", zh: "补全、注释和警告", ko: "자동 완성, 주석 및 경고" },
    body: {
      ja: `- \`Ctrl+Shift+/\` で単発、\`Ctrl+Shift+[\` で範囲の開始、\`Ctrl+Shift+]\` で終了を挿入する。
- キーや値をクリック、約 200 ms 停止、または \`Ctrl+Space\` で候補を開く。\`Tab\` で確定、\`Esc\` で閉じる。\`Enter\` は改行。上下キーで候補を選んだ後だけ候補を確定する。
- 設定内では \`(\` と引用符に閉じ記号が付く。閉じ記号を再入力して先へ進み、空の組は \`Backspace\` で消す。\`()\` 内で改行すると2文字分下がる。モバイルでは入力補助の括弧と補完を使える。
- 設定内で \`Ctrl+/\` を押すと指定を無効化し、もう一度で戻す。部分選択は設定単位に広げられる。グループを選ぶと子も含む。\`//\` は行末まで、\`/* … */\` は囲んだ部分だけを無効にする。

色分けと対応する括弧で入れ子を確認する。警告は未知のキー、重複、値不足、単位、対象外の項目、未定義のスタイル、閉じ忘れを順に調べる。`,
      en: `- Insert a directive with \`Ctrl+Shift+/\`, open a range with \`Ctrl+Shift+[\` and close it with \`Ctrl+Shift+]\`.
- Click a key or value, pause for about 200 ms or press \`Ctrl+Space\` for suggestions. \`Tab\` accepts and \`Esc\` closes. \`Enter\` starts a new line unless you selected a suggestion with the arrow keys.
- Parentheses and quotes close automatically in settings. Type the closing mark to move past it. \`Backspace\` removes an empty pair. A newline inside \`()\` indents by two spaces. On mobile use the helper buttons for parentheses and completion.
- Press \`Ctrl+/\` inside a setting to disable it and press again to restore it. Partial selections expand to whole settings. Selecting a group includes its children. \`//\` ignores the rest of a line and \`/* … */\` ignores the enclosed text.

Follow the colors and matching parentheses. Check warnings for unknown or duplicate keys, missing values, units, unsupported targets, undefined styles and unclosed ranges.`,
      zh: `- 用 \`Ctrl+Shift+/\` 插入单条指令，用 \`Ctrl+Shift+[\` 开始范围，用 \`Ctrl+Shift+]\` 结束。
- 点击键或值、停留约 200 毫秒或按 \`Ctrl+Space\` 打开候选。\`Tab\` 确认，\`Esc\` 关闭。\`Enter\` 通常换行，用方向键选择候选后可按它确认。
- 设置中的圆括号和引号会自动配对。再键入闭合符号可跳过它。\`Backspace\` 删除空对。在 \`()\` 内换行会缩进两格。移动端可用辅助栏插入括号或调用补全。
- 在设置内按 \`Ctrl+/\` 停用，再按恢复。局部选区会扩展到完整设置。选中组时包含子项。\`//\` 忽略到行尾，\`/* … */\` 仅忽略包围部分。

利用颜色和配对括号确认层级。警告出现时检查未知或重复的键、缺值、单位、适用对象、未定义的样式及未闭合的范围。`,
      ko: `- \`Ctrl+Shift+/\`로 단독 지시문을 넣고 \`Ctrl+Shift+[\`로 범위를 열고 \`Ctrl+Shift+]\`로 닫는다.
- 키나 값을 클릭하거나 약 200ms 멈추거나 \`Ctrl+Space\`를 누르면 후보가 열린다. \`Tab\`으로 확정하고 \`Esc\`로 닫는다. \`Enter\`는 줄을 바꾸며 방향키로 후보를 고른 뒤에는 후보를 확정한다.
- 설정 안의 괄호와 따옴표는 자동으로 닫힌다. 닫는 기호를 다시 치면 건너뛴다. \`Backspace\`로 빈 쌍을 지운다. \`()\` 안에서 줄을 바꾸면 두 칸 들여쓴다. 모바일 보조 막대에서 괄호와 자동 완성을 사용할 수 있다.
- 설정 안에서 \`Ctrl+/\`를 누르면 비활성화되고 다시 누르면 복원된다. 일부만 선택하면 온전한 설정으로 확장된다. 그룹을 선택하면 하위 항목도 포함된다. \`//\`는 줄 끝까지, \`/* … */\`는 감싼 부분을 무시한다.

색상과 짝이 맞는 괄호로 중첩을 확인한다. 경고가 뜨면 알 수 없는 키, 중복, 값 누락, 단위, 적용 대상, 정의하지 않은 스타일, 닫지 않은 범위를 확인한다.`,
    },
    keywords: ["コメント", "補完", "警告", "Ctrl+/", "Ctrl+Space", "comment", "diagnostics", "autocomplete", "注释", "자동완성"],
    related: ["formatting.groups", "formatting.styles", "shortcuts", "troubleshooting"],
    examples: [
      {
        code: `<!-- kmark
  // underline:true
  font(size:14pt /* weight:bold */)
-->
Draft 3`,
        result: {
          ja: "14pt のみ有効。太字と下線はコメント。",
          en: "Only 14 pt applies. Bold and underline are commented out.",
          zh: "仅 14 pt 生效。粗体和下划线已注释。",
          ko: "14pt만 적용된다. 굵게와 밑줄은 주석 처리된다.",
        },
      },
    ],
  },
];
