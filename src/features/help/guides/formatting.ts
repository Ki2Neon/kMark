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
ボタンは \`**太字**\`、\`*斜体*\`、\`***太字と斜体***\`、\`~~取り消し線~~\` を優先する。手入力した記号も状態に反映する。[下線](#formatting.underline) は既定で \`_語_\`。色や継承の打ち消し、前後の記号で Markdown の解釈が変わる場合は kMark を使う。

## オフとクリアの違い
下の例で B を選ぶ。**太字** をオフにすると \`**\` が外れ、下線の打ち消しは残る。**直接書式をクリア** は選択した文字の 太字・斜体・下線・取り消し線の記号や \`<u>\` タグと文字単位の kMark 指定を外す。B は親の下線を継承する。1項目だけ外すには **詳細 → 指定を削除**。操作を戻すには \`Ctrl+Z\`。`,
      en: `1. Select text. With an empty selection, character formatting applies to the next text you type. Paragraph controls affect the current paragraph.
2. Toggle bold, italic or underline with the buttons or the default keys \`Ctrl+B\`, \`Ctrl+I\` and \`Ctrl+U\`. **Mixed** indicates that the selection contains different styles.
3. For a table, image, diagram or page, open **More**. Choose a category or search for a key. Check the target, scope and value, then **Apply**. If a control is unavailable, select the relevant block in the source.

## Format with Markdown
The toolbar prefers \`**bold**\`, \`*italics*\`, \`***both***\` and \`~~strikethrough~~\`. Buttons reflect marks you type by hand. [Underline](#formatting.underline) uses \`_word_\` by default. Colors and overrides of inherited styles use kMark, as do cases where nearby punctuation would change how Markdown is read.

## Turn off or clear
Select B below. Turning off **Bold** removes \`**\` and keeps the underline override. **Clear direct formatting** removes bold, italic, underline and strikethrough markers, \`<u>\` tags and inline kMark styles on the selection. B inherits the underline again. For a single kMark field, choose **More → Remove setting**. Undo with \`Ctrl+Z\`.`,
      zh: `1. 选中正文。没有选区时，字符格式从接下来输入的文字开始生效，段落格式作用于当前段落。
2. 用按钮或默认快捷键 \`Ctrl+B\`、\`Ctrl+I\`、\`Ctrl+U\` 切换粗体、斜体和下划线。选区包含不同样式时显示 **混合**。
3. 对于表格、图片、图表或纸张，打开 **详细**，按类别或键名查找。确认对象、范围和值后选择 **应用**。如果不可用，请在源文档中重新选择相关块。

## 使用 Markdown 设置格式
工具栏优先使用 \`**粗体**\`、\`*斜体*\`、\`***粗斜体***\` 和 \`~~删除线~~\`。按钮也会反映手动输入的标记。[下划线](#formatting.underline) 默认写为 \`_文字_\`。颜色、覆盖继承样式以及相邻符号会影响 Markdown 解析的情况使用 kMark。

## 关闭与清除
选中下例中的 B。关闭 **粗体** 会移除 \`**\`，保留取消下划线的设置。**清除直接格式** 会移除选区中的粗体、斜体、下划线、删除线标记、\`<u>\` 标签和行内 kMark 样式。B 将重新继承下划线。若只想移除一项 kMark 设置，可在 **详细** 中删除该项。按 \`Ctrl+Z\` 撤销操作。`,
      ko: `1. 본문을 선택한다. 선택 영역이 없으면 문자 서식은 다음 입력부터, 단락 서식은 현재 단락에 적용된다.
2. 버튼이나 기본 단축키 \`Ctrl+B\`, \`Ctrl+I\`, \`Ctrl+U\`로 굵게, 기울임꼴, 밑줄을 전환한다. 서로 다른 서식이 섞이면 **혼합**으로 표시된다.
3. 표, 이미지, 다이어그램, 용지는 **상세**에서 분류를 고르거나 키를 검색한다. 대상, 범위, 값을 확인하고 **적용**한다. 비활성 상태라면 원문에서 해당 블록을 다시 선택한다.

## Markdown으로 서식 지정하기
도구 모음은 \`**굵게**\`, \`*기울임꼴*\`, \`***굵은 기울임꼴***\`, \`~~취소선~~\`을 우선 사용한다. 직접 입력한 기호도 버튼에 반영된다. [밑줄](#formatting.underline)의 기본 표기는 \`_단어_\`이다. 색상과 상위 서식 무효화에는 kMark를 사용한다. 주변 기호가 Markdown 해석에 영향을 줄 때도 kMark를 사용한다.

## 끄기와 지우기
아래 B를 선택한다. **굵게**를 끄면 \`**\`가 사라지고 밑줄 해제 설정은 남는다. **직접 서식 지우기**는 선택한 글자의 굵게, 기울임꼴, 밑줄, 취소선 기호와 \`<u>\` 태그 및 인라인 kMark 서식을 제거한다. B는 상위 밑줄을 다시 상속한다. kMark 설정 한 항목만 지울 때는 **상세**에서 해당 설정을 삭제한다. \`Ctrl+Z\`로 실행을 취소한다.`,
    },
    keywords: ["文字", "段落", "ツールバー", "太字", "斜体", "取り消し線", "bold", "italic", "strikethrough", "混在", "解除", "clear", "direct", "toolbar", "override", "格式", "서식"],
    related: ["formatting.underline", "formatting.syntax", "formatting.input", "formatting.layout", "paper.scope", "reference"],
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
    id: "formatting.underline",
    parent: "formatting",
    title: { ja: "下線と旧斜体記法の変換", en: "Underline text and convert legacy italics", zh: "添加下划线与转换旧版斜体语法", ko: "밑줄 표시와 이전 기울임꼴 문법 변환" },
    body: {
      ja: `## 下線を引く
文字を選択し **下線** または \`Ctrl+U\`（macOS は \`⌘+U\`）を押す。未選択なら次の入力に適用する。初期設定では \`_重要_\` と書き込む。\`前_重要_後\` のように語の途中では Markdown の区切りと認識されないため、ボタンは \`前<u>重要</u>後\` と書き込む。

文字を選んで \`_\` を入力すると、その両側に \`_\` が付く。本文中で \`Ctrl+Space\` を押して \`underline\` を選ぶと、設定に応じた下線のひな形を挿入できる。

## アンダースコアの意味を切り替える
サイドバーで **Markdown記法** を開く。設定を切り替えると既存の記法の表示が変わる。原稿は書き換わらない。
- **アンダースコアを下線に使う** は初期状態でオン。\`_語_\` は下線、\`__語__\` は太字。
- **二重アンダースコアも下線にする** をオンにすると、どちらも下線になる。
- 最初の設定をオフにすると標準Markdownに戻る。\`_語_\` は斜体、\`__語__\` は太字。下線ボタンは \`<u>語</u>\` を使う。

どの設定でも \`*語*\` は斜体、\`**語**\` は太字、\`<u>語</u>\` は下線。タグは属性なしで、同じ段落やセルの中で閉じる。ヘルプの例は初期設定で表示し、文書に挿入すると現在の設定が反映される。

## 以前の文書の斜体を保つ
1. \`_語_\` を斜体として使っていた文書を開く。下線として書いた \`_語_\` も対象になるため、混在していないか確認する。
2. ツールバーの **詳細** で **旧斜体記法を変換** を選び、確認後に実行する。文書内の判別できる \`_語_\` を \`*語*\` に変換する。\`__語__\`、コード、リンク先は対象外。
3. プレビューを確認して保存する。まとめて戻すには \`Ctrl+Z\`。`,
      en: `## Underline text
Select text and press **Underline** or \`Ctrl+U\` (\`⌘+U\` on macOS). Without a selection, the setting applies to your next input. The default markup is \`_word_\`. Inside a word, Markdown reads \`pre_view_\` literally, so the button writes \`pre<u>view</u>\`.

Select text and type \`_\` to surround it with underscores. In the editor, press \`Ctrl+Space\` and choose \`underline\` to insert a snippet for your current setting.

## Choose how underscores work
Open **Markdown syntax** in the sidebar. Changing the setting reinterprets existing text and leaves the source untouched.
- **Use underscores for underline** is on by default. \`_word_\` is underlined and \`__word__\` is bold.
- Enable **Underline double underscores too** to underline both forms.
- Turn the first option off for standard Markdown. \`_word_\` is italic and \`__word__\` is bold. The underline button writes \`<u>word</u>\`.

In every mode \`*word*\` is italic, \`**word**\` is bold and \`<u>word</u>\` is underlined. Use plain tags without attributes and close them in the same paragraph or table cell. Help examples use the defaults. Insert an example to see it with your settings.

## Keep italics in older documents
1. Open a document that used \`_word_\` for italics. Check for any underlines written the same way, as the conversion would change those too.
2. In the toolbar choose **More** and **Convert legacy italics**, then confirm. This converts recognized \`_word_\` spans throughout the document to \`*word*\`. It leaves \`__word__\`, code and link destinations intact.
3. Review the preview before saving. Press \`Ctrl+Z\` to undo the conversion in one step.`,
      zh: `## 给文字加下划线
选中文字，点击 **下划线** 或按 \`Ctrl+U\`（macOS 上按 \`⌘+U\`）。没有选区时，设置从下一次输入开始生效。默认写入 \`_重点_\`。如果前后紧挨其他文字，Markdown 不会将 \`前_重点_后\` 中的下划线字符识别为标记，按钮会改用 \`前<u>重点</u>后\`。

选中文字并输入 \`_\`，即可在两侧添加下划线字符。在正文中按 \`Ctrl+Space\` 并选择 \`underline\`，可插入符合当前设置的下划线模板。

## 设置下划线字符的含义
在侧边栏中打开 **Markdown 语法**。切换设置会改变已有标记的显示效果，原文保持不变。
- **使用下划线字符标记下划线** 默认开启。\`_文字_\` 表示下划线，\`__文字__\` 表示粗体。
- 开启 **双下划线字符也表示下划线** 后，两种写法都表示下划线。
- 关闭第一项可恢复标准 Markdown。\`_文字_\` 表示斜体，\`__文字__\` 表示粗体。下划线按钮会写入 \`<u>文字</u>\`。

在任何模式中，\`*文字*\` 表示斜体，\`**文字**\` 表示粗体，\`<u>文字</u>\` 表示下划线。标签不能带属性，须在同一段落或单元格中闭合。帮助中的示例按默认设置显示，插入文档后按当前设置显示。

## 保留旧文档中的斜体
1. 打开以前用 \`_文字_\` 表示斜体的文档。检查是否也用同一写法标记了下划线，因为这些内容也会被转换。
2. 在工具栏中点击 **详细**，选择 **转换旧版斜体语法** 并确认。文档内可识别的 \`_文字_\` 会转换为 \`*文字*\`。\`__文字__\`、代码和链接地址保持不变。
3. 查看预览后再保存。按 \`Ctrl+Z\` 可一次撤销整个转换。`,
      ko: `## 글자에 밑줄 긋기
글자를 선택하고 **밑줄** 또는 \`Ctrl+U\`(macOS에서는 \`⌘+U\`)를 누른다. 선택하지 않으면 다음 입력에 적용된다. 기본 표기는 \`_단어_\`이다. 단어 중간의 \`앞_강조_뒤\`는 Markdown 구분자로 인식되지 않으므로 버튼을 누르면 \`앞<u>강조</u>뒤\`로 작성된다.

글자를 선택하고 \`_\`를 입력하면 양쪽에 밑줄 문자가 붙는다. 본문에서 \`Ctrl+Space\`를 누르고 \`underline\`을 선택하면 현재 설정에 맞는 밑줄 서식 예시가 삽입된다.

## 밑줄 문자의 의미 바꾸기
사이드바에서 **Markdown 문법**을 연다. 설정을 바꾸면 기존 원문은 그대로 두고 표시 방식이 바뀐다.
- **밑줄 문자로 밑줄 표시**는 기본으로 켜져 있다. \`_단어_\`는 밑줄, \`__단어__\`는 굵게 표시된다.
- **밑줄 문자 두 개도 밑줄로 표시**를 켜면 두 표기 모두 밑줄이 된다.
- 첫 번째 옵션을 끄면 표준 Markdown으로 돌아간다. \`_단어_\`는 기울임꼴, \`__단어__\`는 굵게 표시된다. 밑줄 버튼은 \`<u>단어</u>\`를 사용한다.

모든 설정에서 \`*단어*\`는 기울임꼴, \`**단어**\`는 굵게, \`<u>단어</u>\`는 밑줄로 표시된다. 태그에는 속성을 붙이지 않고 같은 단락이나 셀 안에서 닫는다. 도움말 예제는 기본 설정으로 표시되며 문서에 삽입하면 현재 설정을 따른다.

## 기존 문서의 기울임꼴 유지하기
1. \`_단어_\`를 기울임꼴로 썼던 문서를 연다. 같은 표기로 밑줄을 그은 부분도 변환되므로 두 용도가 섞여 있는지 확인한다.
2. 도구 모음의 **상세**에서 **이전 기울임꼴 문법 변환**을 선택한 뒤 확인한다. 문서 전체에서 인식한 \`_단어_\`를 \`*단어*\`로 바꾼다. \`__단어__\`, 코드, 링크 주소는 유지된다.
3. 미리보기를 확인한 뒤 저장한다. \`Ctrl+Z\`로 전체 변환을 한 번에 취소할 수 있다.`,
    },
    keywords: ["下線", "Markdown記法", "旧斜体記法", "アンダースコア", "underline", "underscore", "italics", "Ctrl+U", "CommonMark", "下划线", "밑줄"],
    related: ["writing", "start.workspace", "param.underline", "formatting.migration"],
    examples: [
      {
        code: "_A_  __B__  <u>C</u>  *D*  snake_case_word",
        result: {
          ja: "初期設定では A と C に下線、B は太字、D は斜体。単語内のアンダースコアはそのまま表示される。",
          en: "With the defaults, A and C are underlined, B is bold and D is italic. Underscores inside a word remain visible.",
          zh: "默认情况下，A 和 C 带下划线，B 为粗体，D 为斜体。单词内部的下划线字符原样显示。",
          ko: "기본 설정에서는 A와 C에 밑줄이 생기고 B는 굵게, D는 기울임꼴로 표시된다. 단어 안의 밑줄 문자는 그대로 보인다.",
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

## 色分けの読み方
例を編集欄に挿入する。キーとグループ名、数値と単位、文字列、真偽値、選択値、コメントを色で見分けられる。括弧の色は深さで変わる。\`()\` や \`{}\` の横にカーソルを置くと対応する両端が強調される。

\`color:#1769aa\` のように色を直接指定すると、値の横に色見本が付く。\`currentColor\` や \`var(--name)\` のように表示時に決まる色には付かない。色見本は編集欄だけの表示。設定の例を本文に載せるときは [コードブロック](#writing.code) に \`kmark\` と指定する。

警告は未知のキー、重複、値不足、単位、対象外の項目、未定義のスタイル、閉じ忘れを順に調べる。`,
      en: `- Insert a directive with \`Ctrl+Shift+/\`, open a range with \`Ctrl+Shift+[\` and close it with \`Ctrl+Shift+]\`.
- Click a key or value, pause for about 200 ms or press \`Ctrl+Space\` for suggestions. \`Tab\` accepts and \`Esc\` closes. \`Enter\` starts a new line unless you selected a suggestion with the arrow keys.
- Parentheses and quotes close automatically in settings. Type the closing mark to move past it. \`Backspace\` removes an empty pair. A newline inside \`()\` indents by two spaces. On mobile use the helper buttons for parentheses and completion.
- Press \`Ctrl+/\` inside a setting to disable it and press again to restore it. Partial selections expand to whole settings. Selecting a group includes its children. \`//\` ignores the rest of a line and \`/* … */\` ignores the enclosed text.

## Read the colors
Insert the example in Edit. Colors distinguish keys and group names, numbers and units, strings, booleans, choices and comments. Parenthesis colors show nesting depth. Move the caret next to \`()\` or \`{}\` to highlight the matching pair.

A literal color such as \`color:#1769aa\` has a swatch in the editor. Values resolved at display time, such as \`currentColor\` or \`var(--name)\`, have no swatch. To show settings in your document as an example, label a [code block](#writing.code) with \`kmark\`.

Check warnings for unknown or duplicate keys, missing values, units, unsupported targets, undefined styles and unclosed ranges.`,
      zh: `- 用 \`Ctrl+Shift+/\` 插入单条指令，用 \`Ctrl+Shift+[\` 开始范围，用 \`Ctrl+Shift+]\` 结束。
- 点击键或值、停留约 200 毫秒或按 \`Ctrl+Space\` 打开候选。\`Tab\` 确认，\`Esc\` 关闭。\`Enter\` 通常换行，用方向键选择候选后可按它确认。
- 设置中的圆括号和引号会自动配对。再键入闭合符号可跳过它。\`Backspace\` 删除空对。在 \`()\` 内换行会缩进两格。移动端可用辅助栏插入括号或调用补全。
- 在设置内按 \`Ctrl+/\` 停用，再按恢复。局部选区会扩展到完整设置。选中组时包含子项。\`//\` 忽略到行尾，\`/* … */\` 仅忽略包围部分。

## 读懂配色
将示例插入编辑区。颜色区分键与组名、数字与单位、字符串、布尔值、选项和注释。括号颜色随嵌套层级而变化。把光标放在 \`()\` 或 \`{}\` 旁，两端的配对符号会同时高亮。

直接指定 \`color:#1769aa\` 等颜色时，编辑区会在值旁显示色块。\`currentColor\`、\`var(--name)\` 等显示时才确定的颜色没有色块。要将设置作为示例显示在文档中，可将[代码块](#writing.code)的语言设为 \`kmark\`。

警告出现时检查未知或重复的键、缺值、单位、适用对象、未定义的样式及未闭合的范围。`,
      ko: `- \`Ctrl+Shift+/\`로 단독 지시문을 넣고 \`Ctrl+Shift+[\`로 범위를 열고 \`Ctrl+Shift+]\`로 닫는다.
- 키나 값을 클릭하거나 약 200ms 멈추거나 \`Ctrl+Space\`를 누르면 후보가 열린다. \`Tab\`으로 확정하고 \`Esc\`로 닫는다. \`Enter\`는 줄을 바꾸며 방향키로 후보를 고른 뒤에는 후보를 확정한다.
- 설정 안의 괄호와 따옴표는 자동으로 닫힌다. 닫는 기호를 다시 치면 건너뛴다. \`Backspace\`로 빈 쌍을 지운다. \`()\` 안에서 줄을 바꾸면 두 칸 들여쓴다. 모바일 보조 막대에서 괄호와 자동 완성을 사용할 수 있다.
- 설정 안에서 \`Ctrl+/\`를 누르면 비활성화되고 다시 누르면 복원된다. 일부만 선택하면 온전한 설정으로 확장된다. 그룹을 선택하면 하위 항목도 포함된다. \`//\`는 줄 끝까지, \`/* … */\`는 감싼 부분을 무시한다.

## 색상 구분하기
예제를 편집 영역에 삽입한다. 키와 그룹 이름, 숫자와 단위, 문자열, 참과 거짓, 선택 값, 주석은 색으로 구분한다. 괄호 색은 중첩 깊이에 따라 바뀐다. \`()\` 또는 \`{}\` 옆에 커서를 놓으면 양쪽 기호가 함께 강조된다.

\`color:#1769aa\`처럼 직접 지정한 색상은 편집 영역의 값 옆에 견본이 표시된다. \`currentColor\`나 \`var(--name)\`처럼 표시 시점에 결정되는 색상에는 견본이 없다. 문서에 설정을 예제로 싣고 싶다면 [코드 블록](#writing.code)의 언어를 \`kmark\`로 지정한다.

경고가 뜨면 알 수 없는 키, 중복, 값 누락, 단위, 적용 대상, 정의하지 않은 스타일, 닫지 않은 범위를 확인한다.`,
    },
    keywords: ["コメント", "補完", "警告", "色見本", "色分け", "swatch", "色块", "견본", "Ctrl+/", "Ctrl+Space", "comment", "diagnostics", "autocomplete", "注释", "자동완성"],
    related: ["formatting.groups", "formatting.styles", "writing.code", "param.color", "shortcuts", "troubleshooting"],
    examples: [
      {
        code: `<!-- kmark
  // underline:true
  font(size:14pt /* weight:bold */)
  color:#1769aa
-->
Draft 3`,
        result: {
          ja: "文字を青色の 14 pt で表示する。太字と下線はコメント。",
          en: "The text is blue at 14 pt. Bold and underline are commented out.",
          zh: "文字显示为蓝色，字号为 14 pt。粗体和下划线已注释。",
          ko: "글자가 파란색 14pt로 표시된다. 굵게와 밑줄은 주석 처리된다.",
        },
      },
      {
        code: `~~~kmark
<!-- kmark page(header:true(left:"Draft" font(size:10pt color:#1769aa))) -->
~~~`,
        result: {
          ja: "入れ子にしたヘッダー設定をコード例として表示する。文書のヘッダーは変わらない。",
          en: "The nested header settings appear as sample code. The document’s header stays unchanged.",
          zh: "嵌套的页眉设置显示为代码示例，文档的页眉保持不变。",
          ko: "중첩된 머리글 설정이 코드 예제로 표시된다. 문서의 머리글은 바뀌지 않는다.",
        },
      },
    ],
  },
];
