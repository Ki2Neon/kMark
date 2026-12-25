import type { HelpTopic } from "../types.ts";

export const writingTopics: readonly HelpTopic[] = [
  {
    id: "writing",
    title: { ja: "Markdownで文章を書く", en: "Write in Markdown", zh: "用 Markdown 写作", ko: "Markdown으로 글쓰기", vi: "Viết bằng Markdown" },
    body: {
      ja: `## 見出しと段落
行頭に \`# \` を置くと章、\`## \` で節になる。見出しの前後に空行を入れ、本文の段落も空行で分ける。見出しを順番に使うと [目次](#paper.toc) が作りやすい。

文中では \`**太字**\`、\`*斜体*\`、\`_下線_\`（初期設定）、\`~~取り消し線~~\` が使える。色や大きさは [書式設定](#formatting) で加える。入力中に \`Ctrl+Space\` で見出し、リスト、コード、リンク、表、改ページなどのひな形を探せる。

## リストを続ける
行頭の \`- \` は箇条書き、\`1. \` は番号付きリスト。\`- [ ] \` は未完了、\`- [x] \` は完了を表す。項目の末尾で \`Enter\` を押して続け、空の項目でもう一度押すと抜けられる。\`Tab\` と \`Shift+Tab\` で字下げを変える。

同じ階層は先頭の記号とチェック欄の有無にそろう。先頭が通常項目なら、後続のチェック欄も完了状態も消える。先頭がタスクなら、不足分は未チェックになる。別の種類は入れ子にする。\`1. [ ] \` は番号付きタスク。空行で種類と番号をリセットし、結合・分離や入力のたびに1から振り直す。ファイルを開いたときも補正し、原稿が変わると未保存になる。`,
      en: `## Headings and paragraphs
Start a line with \`# \` for a chapter or \`## \` for a section. Leave a blank line around headings and between paragraphs. Consistent heading levels make it easy to [build a contents list](#paper.toc).

Use \`**bold**\`, \`*italic*\`, \`_underline_\` (default) and \`~~strikethrough~~\` within text. Add size or color through [Formatting](#formatting). Press \`Ctrl+Space\` in ordinary text for snippets such as headings, lists, code fences, links, tables and page breaks.

## Continue a list
Begin with \`- \` for a bullet or \`1. \` for a numbered list. Mark a task with \`- [ ] \` and change it to \`- [x] \` when complete. Press \`Enter\` at the end of an item to continue. Press it again on an empty item to leave the list. Use \`Tab\` and \`Shift+Tab\` to indent and outdent.

Siblings follow the first item’s marker and checkbox style. A plain first item removes later checkboxes, including completed ones. A task adds missing boxes as unchecked. Nest a list to use another style. Use \`1. [ ] \` for a numbered task. A blank line resets the style and numbering. Editing, joining or splitting lists renumbers them from 1. Corrections made on opening a file are unsaved changes.`,
      zh: `## 标题和段落
在行首输入 \`# \` 创建章标题，输入 \`## \` 创建节标题。标题前后和段落之间各留一空行。按层级使用标题，便于 [生成目录](#paper.toc)。

在正文中使用 \`**粗体**\`、\`*斜体*\`、\`_下划线_\`（默认设置）和 \`~~删除线~~\`。通过 [格式设置](#formatting) 调整字号或颜色。编辑普通文本时按 \`Ctrl+Space\`，可以查找标题、列表、代码块、链接、表格、分页符等模板。

## 继续输入列表
行首用 \`- \` 创建无序列表，用 \`1. \` 创建有序列表。\`- [ ] \` 表示未完成的任务，\`- [x] \` 表示已完成。在项目末尾按 \`Enter\` 添加下一项，在空白项目中再按一次即可退出列表。用 \`Tab\` 和 \`Shift+Tab\` 增加或减少缩进。

同级项目沿用首项的标记和复选框样式。首项为普通项目时，后面的复选框会被移除，包括已勾选的。首项为任务时，缺少的复选框会补为未勾选。可在子列表中使用其他类型。\`1. [ ] \` 表示带编号的任务。空行会重置类型和编号。输入、合并或拆分时会从 1 重新编号。打开文件时的自动更正会标为未保存。`,
      ko: `## 제목과 문단
줄 맨 앞에 \`# \`를 입력하면 장 제목, \`## \`를 입력하면 절 제목이 된다. 제목 앞뒤와 문단 사이에는 한 줄을 비운다. 제목 단계를 순서대로 사용하면 [목차를 만들기](#paper.toc) 쉽다.

본문에서 \`**굵게**\`, \`*기울임꼴*\`, \`_밑줄_\`(기본 설정), \`~~취소선~~\`을 사용할 수 있다. 크기나 색상은 [서식 설정](#formatting)에서 바꾼다. 일반 텍스트를 입력하다가 \`Ctrl+Space\`를 누르면 제목, 목록, 코드 블록, 링크, 표, 페이지 나누기 등의 예시를 찾을 수 있다.

## 목록 이어 쓰기
줄 앞에 \`- \`를 쓰면 글머리 기호 목록, \`1. \`을 쓰면 번호 매기기 목록이 된다. 할 일은 \`- [ ] \`로 표시하고 완료하면 \`- [x] \`로 바꾼다. 항목 끝에서 \`Enter\`를 누르면 다음 항목이 생긴다. 빈 항목에서 한 번 더 누르면 목록을 끝낸다. \`Tab\`과 \`Shift+Tab\`으로 들여쓰기를 조절한다.

같은 단계에서는 첫 항목의 기호와 체크박스 유무를 따른다. 첫 항목이 일반 항목이면 완료 표시를 포함한 뒤의 체크박스가 사라진다. 할 일로 시작하면 빠진 체크박스를 빈 상태로 추가한다. 다른 종류는 하위 목록에 쓴다. \`1. [ ] \`는 번호가 있는 할 일이다. 빈 줄에서 종류와 번호가 초기화된다. 입력하거나 목록을 합치고 나누면 1부터 다시 번호를 매긴다. 파일을 열 때 자동 수정한 내용은 저장되지 않은 변경으로 표시된다.`,
      vi: `## Tiêu đề và đoạn văn
Bắt đầu chương bằng \`# \` và mục bằng \`## \`. Để dòng trống giữa các đoạn và quanh tiêu đề. Dùng cấp tiêu đề nhất quán để [tạo mục lục](#paper.toc).

Viết \`**đậm**\`, \`*nghiêng*\` và \`_gạch chân_\`. Chọn [Định dạng](#formatting) để đổi màu và cỡ chữ. Nhấn \`Ctrl+Space\` để xem gợi ý chèn.

## Danh sách
Bắt đầu dòng bằng \`- \` hoặc \`1. \`. Dùng \`- [ ] \` cho việc cần làm và \`- [x] \` cho việc đã xong.

Các mục cùng cấp dùng ký hiệu và kiểu hộp kiểm của mục đầu tiên. Nếu mục đầu không có hộp kiểm, các hộp sau sẽ bị xóa, kể cả những hộp đã đánh dấu. Nếu mục đầu là việc cần làm, hộp còn thiếu sẽ được thêm ở trạng thái chưa chọn. Dùng danh sách con để đổi kiểu. \`1. [ ] \` là việc có số thứ tự. Dòng trống đặt lại kiểu và số. Khi nhập, nối hoặc tách danh sách, số được đánh lại từ 1. Các chỉnh sửa tự động khi mở tệp được đánh dấu là chưa lưu.`,
    },
    keywords: ["Markdown", "見出し", "リスト", "task", "checklist", "snippet", "箇条書き", "チェックボックス"],
    related: ["writing.insert", "writing.links", "writing.math", "writing.tables", "writing.code", "formatting.underline", "paper.toc"],
    examples: [
      {
        code: `# Open studio

## Guest list

- [x] Confirm the **speaker**
- [ ] Print *name tags*

~~Room 2~~ Room 4`,
        result: {
          ja: "章と節の下に2件のタスクが並び、旧会場に取り消し線が付く。",
          en: "Two tasks sit under a chapter and section. Room 2 is crossed out.",
          zh: "章标题和节标题下方有两项任务，旧会场 Room 2 带有删除线。",
          ko: "장과 절 제목 아래에 할 일 두 개가 표시되고 이전 장소인 Room 2에 취소선이 그어진다.",
          vi: "Hai việc nằm dưới một chương và một mục. Room 2 bị gạch ngang.",
        },
      },
    ],
  },
  {
    id: "writing.insert",
    parent: "writing",
    title: { ja: "ツールバーから表・素材・複数段を挿入する", en: "Insert tables, media and grids", zh: "用工具栏插入表格、素材和多行布局", ko: "도구 모음에서 표, 미디어, 여러 단 삽입하기", vi: "Chèn bảng, phương tiện và lưới" },
    body: {
      ja: `ツールバーの **表**・**画像**・**動画**・**3D モデル** から挿入画面を直接開ける。ボタンを非表示にしている場合は、用紙に＋が付いた **挿入** アイコンから選ぶ。**表** はマスで行数と列数を選ぶとすぐに入る。列幅も決めるには先に **挿入設定** を開き、行数と列数を選ぶ。**均等分割** で列数分の \`1\` が入る。空欄のままなら比率は指定されない。例えば3列に \`1:2:1\` と指定すると中央の列が両端の2倍になる。

**画像**・**動画**・**3D モデル** は **参照先** と寸法などを指定する。デスクトップ版では文書を保存してから **ファイルを選択** を使うと、挿入時に素材を文書と同じフォルダーにコピーする。よく使う項目は最初の画面にある。その他は **詳細設定** を開いて名前やキーで検索する。未指定の項目は書き込まれない。

## 2行×3列に並べる
空行で分けた6段落を選び、**横並び** または **縦並び** で2行×3列を選ぶ。A～F を横から詰めると上段は A・B・C、縦から詰めると A・C・E になる。空き枠の仮文は後から書き換えられる。枠が足りなければマスを増やす。素材がないときは [ダミー](#media.samples) を使う。`,
      en: `Choose **Table**, **Image**, **Video** or **3D model** on the toolbar. If the buttons are hidden, open **Insert** (the page with a plus sign). Choose **Table** and select the rows and columns on the grid to insert it immediately. To set column widths first, open **Insert options** and choose the dimensions. **Equal sizes** fills in \`1\` per column. Leave the ratio blank to omit it. For three columns, \`1:2:1\` makes the middle column twice as wide as either side.

For **Image**, **Video** or **3D model**, enter the **Path or URL** and dimensions. On desktop, save the document and use **Choose file** to copy the asset beside the document on insertion. Common settings appear first. Open **Advanced formatting** to search for other settings by name or key. Empty fields are omitted.

## Arrange two rows and three columns
Select six paragraphs separated by blank lines. In **Row layout** or **Column layout**, select two rows and three columns. With paragraphs A through F, the first row reads A, B, C when filling across and A, C, E when filling down. Replace any placeholder text later. If the selection has too many blocks, choose a larger grid. Try [samples](#media.samples) without source files.`,
      zh: `在工具栏中直接点击 **表格**、**图像**、**视频** 或 **3D 模型**。如果这些按钮已隐藏，可点击带加号的纸张图标打开 **插入**。选择 **表格**，在网格中选定行列数即可插入。要先设置列宽，请打开 **插入设置**，输入行数和列数。点击 **均分** 为每列填入 \`1\`。比例留空时不会添加该设置。例如三列的比例为 \`1:2:1\` 时，中间列的宽度是两侧的两倍。

插入 **图像**、**视频** 或 **3D 模型** 时，填写 **路径或网址** 和尺寸。桌面版先保存文档，使用 **选择文件**，插入时会将素材复制到文档所在的文件夹。常用项直接显示，其他选项可在 **高级设置** 中按名称或键搜索。留空的字段不会写入文档。

## 排成两行三列
选中用空行分隔的六个段落，在 **横向排列** 或 **纵向排列** 中选择两行三列。将 A 到 F 依次排入时，横向优先的首行是 A、B、C，纵向优先的首行是 A、C、E。空格中的占位文字可以替换。格数不足时请选择更大的网格。暂无素材时可用[示例素材](#media.samples)。`,
      ko: `도구 모음에서 **표**, **이미지**, **동영상**, **3D 모델**을 바로 선택한다. 버튼이 숨겨져 있으면 종이에 더하기 기호가 있는 **삽입** 아이콘을 누른다. **표** 에서 격자의 행과 열을 선택하면 바로 삽입된다. 열 너비를 미리 정하려면 **삽입 설정** 을 열어 행과 열 수를 입력한다. **균등 분할**을 누르면 열마다 \`1\`이 들어간다. 비율을 비워 두면 설정을 추가하지 않는다. 3열에 \`1:2:1\`을 지정하면 가운데 열이 양쪽 열보다 두 배 넓어진다.

**이미지**, **동영상**, **3D 모델** 에서는 **경로 또는 URL** 과 크기를 입력한다. 데스크톱에서 문서를 저장한 뒤 **파일 선택** 을 사용하면 삽입할 때 문서 폴더로 자료를 복사한다. 자주 쓰는 항목이 먼저 보인다. **고급 설정** 에서 다른 설정을 이름이나 키로 검색할 수 있다. 비워 둔 항목은 문서에 기록되지 않는다.

## 2행 3열로 배치하기
빈 줄로 나눈 여섯 단락을 선택하고 **가로 배치** 또는 **세로 배치** 에서 2행 3열을 선택한다. A부터 F까지 가로로 채우면 첫 행이 A, B, C이고 세로로 채우면 A, C, E가 된다. 빈칸의 임시 문구는 나중에 바꿀 수 있다. 칸이 부족하면 격자를 늘린다. 파일이 없을 때는 [예시 자료](#media.samples)를 사용한다.`,
      vi: `Chọn **Bảng**, **Hình ảnh**, **Video** hoặc **Mô hình 3D** trên thanh công cụ. Nếu các nút này bị ẩn, chọn **Chèn** (biểu tượng trang có dấu cộng). Chọn **Bảng** rồi chọn số hàng và cột trên lưới. Mở **Tùy chọn chèn** để đặt kích thước. Chọn **Kích thước bằng nhau** để điền \`1\` cho mỗi cột hoặc để trống nếu không muốn đặt tỷ lệ. Với ba cột, \`1:2:1\` cho cột giữa rộng gấp đôi mỗi cột bên.

Với **Hình ảnh**, **Video** hoặc **Mô hình 3D**, nhập **Đường dẫn hoặc URL** và kích thước. Trên máy tính, lưu tài liệu rồi dùng **Chọn tệp** để sao chép tài nguyên vào cùng thư mục khi chèn. Xem [Mẫu](#media.samples).

Chọn **Định dạng nâng cao** để điều chỉnh **Bố cục theo hàng** hoặc **Bố cục theo cột**. Thử lưới hai hàng ba cột bằng ví dụ sau.`,
    },
    keywords: ["挿入", "複数段", "マス", "横並び", "縦並び", "grid", "insert", "网格", "삽입"],
    related: ["writing.tables", "media", "media.samples", "formatting.ratio", "formatting.history"],
    examples: [{
      code: `<!-- kmark { layout:col ratio:1:1 -->
<!-- kmark { layout:row ratio:1:1:1 -->
A

B

C
<!-- kmark } -->

<!-- kmark { layout:row ratio:1:1:1 -->
D

E

F
<!-- kmark } -->
<!-- kmark } -->`,
      result: { ja: "上段に A・B・C、下段に D・E・F を配置。", en: "A, B and C appear above D, E and F.", zh: "上排为 A、B、C，下排为 D、E、F。", ko: "첫 행은 A, B, C이고 둘째 행은 D, E, F다.", vi: "A, B, C ở hàng trên và D, E, F ở hàng dưới." },
    }],
  },
  {
    id: "writing.links",
    parent: "writing",
    title: { ja: "リンク・脚注・引用・注意書き", en: "Links, footnotes, quotes and callouts", zh: "链接、脚注、引用和提示框", ko: "링크, 각주, 인용 및 강조 상자", vi: "Liên kết, chú thích cuối trang, trích dẫn và lưu ý" },
    body: {
      ja: `資料へのリンクは \`[表示名](URL)\` で書く。文書内の見出しへ移動する場合は、リンク先に \`#\` と見出し名を書く。\`## 検品 {#check}\` のように固定IDを付け、リンク先を \`#check\` にすれば、見出し名を変更してもリンクを保てる。

脚注は本文中に \`[^1]\`、別の段落に \`[^1]: 説明\` のように同じ識別子を置く。

引用行の先頭には \`> \` を付ける。補足を目立たせるには先頭に \`[!TIP]\` などを加え、本文を次の引用行に書く。\`NOTE\`、\`TIP\`、\`IMPORTANT\`、\`WARNING\`、\`CAUTION\` が使える。記号の後に見出しを書くと既定タイトルを置き換えられる。

HTMLを直接貼り付けるとタグやリンクが抑制される場合がある。装飾はMarkdownとkMarkで指定する。`,
      en: `Write a link as \`[label](URL)\`. To jump to a heading, use \`#\` followed by its name as the link target. Use a fixed ID such as \`## Inspection {#check}\` with the target \`#check\` to keep the link working if you rename the heading.

For a footnote, put \`[^1]\` in the sentence and give its definition in a separate paragraph starting with \`[^1]: \`.

Prefix a quote with \`> \`. To draw attention to an instruction, add a marker such as \`[!TIP]\` on the first quoted line, then write the message on the next. Choose \`NOTE\`, \`TIP\`, \`IMPORTANT\`, \`WARNING\` or \`CAUTION\`. A title after the marker replaces the default label.

Some raw HTML and unsafe links are suppressed. Use Markdown and kMark for formatting.`,
      zh: `链接的写法是 \`[显示文字](URL)\`。要跳转到文档内的标题，请用 \`#\` 加标题名作为链接目标。给标题添加固定标识符，如 \`## 检查 {#check}\`，再将目标设为 \`#check\`，即使修改标题文字也能保留链接。

在正文中写 \`[^1]\`，另起一段写 \`[^1]: 说明\` 即可添加脚注。

在引用行前加 \`> \`。如需突出提示，在第一行引用中加入 \`[!TIP]\` 等标记，在下一行引用中写正文。可用的标记有 \`NOTE\`、\`TIP\`、\`IMPORTANT\`、\`WARNING\` 和 \`CAUTION\`。在标记后写标题即可替换默认标题。

部分原始 HTML 和不安全的链接会被过滤。请用 Markdown 和 kMark 设置格式。`,
      ko: `링크는 \`[표시할 글자](URL)\`로 작성한다. 문서 안의 제목으로 이동하려면 링크 대상에 \`#\`와 제목을 쓴다. \`## 검사 {#check}\`처럼 제목에 고정 ID를 붙이고 링크 대상을 \`#check\`로 지정하면 제목을 바꿔도 링크가 유지된다.

본문에 \`[^1]\`을 쓰고 별도 문단에 \`[^1]: 설명\`을 입력하면 각주가 생긴다.

인용할 줄 앞에 \`> \`를 붙인다. 안내를 강조하려면 첫 인용 줄에 \`[!TIP]\` 같은 표시를 추가하고 다음 인용 줄에 내용을 쓴다. \`NOTE\`, \`TIP\`, \`IMPORTANT\`, \`WARNING\`, \`CAUTION\`을 사용할 수 있다. 표시 뒤에 제목을 적으면 기본 제목을 바꿀 수 있다.

일부 HTML 태그와 안전하지 않은 링크는 차단된다. 서식에는 Markdown과 kMark를 사용한다.`,
      vi: `Dùng \`[nhãn](URL)\` để tạo liên kết. Gán ID cố định cho tiêu đề như \`## Kiểm tra {#check}\` rồi liên kết đến \`#check\` để có thể đổi tên tiêu đề.

Đặt \`[^1]\` trong câu và viết chú thích ở đoạn riêng bắt đầu bằng \`[^1]: \`. Đặt \`> \` trước trích dẫn. Để tạo mẹo, viết \`> [!TIP]\` trên dòng đầu và nội dung trích dẫn trên dòng tiếp theo.`,
    },
    keywords: ["hyperlinks", "footnote", "quotation", "NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION", "引用", "注釈", "callout", "脚注"],
    related: ["formatting", "writing.math", "recipes.procedure"],
    examples: [
      {
        code: `Read the [Markdown guide](https://commonmark.org/help/).[^1]

> [!TIP] Check the title
> Use one main heading for the document.

[^1]: The guide covers basic Markdown syntax.`,
        result: {
          ja: "ガイドへのリンクと脚注番号が付き、ヒントのタイトルが「Check the title」になる。",
          en: "The sentence has a link and a footnote. The tip is titled “Check the title”.",
          zh: "句子中有指南链接和脚注编号，提示框的标题为“Check the title”。",
          ko: "문장에 안내서 링크와 각주 번호가 붙고 팁 제목은 ‘Check the title’로 표시된다.",
          vi: "Câu có liên kết và chú thích cuối trang. Mẹo có tiêu đề “Check the title”.",
        },
      },
    ],
  },
  {
    id: "writing.math",
    parent: "writing",
    title: { ja: "コードと数式を載せる", en: "Include code and equations", zh: "插入代码和数学公式", ko: "코드와 수식 넣기", vi: "Chèn mã và công thức" },
    body: {
      ja: `行内のコードはバッククォートで、複数行のコードはバッククォート3個の行で囲む。開始行に \`js\` や \`text\` を付ける。kMark記法をそのまま紹介するときもコードの中に置く。

行内の数式は \`$x^2$\`、独立した数式は \`$$\` で囲む。分数、根号、添字、行列などを組み合わせられる。表示が崩れたら、まず式だけの短い例で波括弧と区切り記号の対応を調べる。`,
      en: `Surround inline code with backticks. For a block, place three backticks on separate opening and closing lines. Add a language such as \`js\` or \`text\` to the opening line. A code block also lets you show kMark syntax literally.

Use \`$x^2$\` inside a sentence. Surround a display equation with \`$$\`. The math renderer supports fractions, roots, scripts and matrices. If an expression fails, isolate it and check that each brace and delimiter has a partner.`,
      zh: `用反引号包围行内代码。多行代码块的首尾各用一行三个反引号，在起始行可标明 \`js\` 或 \`text\` 等语言。要原样展示 kMark 语法，也可以把它放入代码块中。

行内公式写作 \`$x^2$\`，独立公式用 \`$$\` 包围。公式中可以使用分数、根号、上下标和矩阵。若公式显示异常，先单独测试该公式，检查花括号和分隔符是否成对。`,
      ko: `문장 안의 코드는 백틱으로 감싼다. 여러 줄의 코드는 앞뒤에 백틱 세 개를 한 줄씩 입력해 감싼다. 첫 줄에는 \`js\`나 \`text\`와 같은 언어를 지정할 수 있다. kMark 문법을 그대로 보여 줄 때도 코드 블록에 넣는다.

문장 안의 수식은 \`$x^2$\`처럼 쓰고 별도 줄의 수식은 \`$$\`로 감싼다. 분수, 근호, 위아래 첨자, 행렬을 조합할 수 있다. 수식이 제대로 표시되지 않으면 식만 따로 떼어 중괄호와 구분 기호가 짝을 이루는지 확인한다.`,
      vi: `Bao mã trong dòng bằng dấu huyền ngược. Để tạo khối, đặt ba dấu huyền ngược trên dòng mở và dòng đóng riêng. Thêm tên ngôn ngữ như \`js\` hoặc \`text\` vào dòng mở.

Dùng \`$x^2$\` trong câu hoặc cặp \`$$\` cho công thức riêng. Kiểm tra các cặp ngoặc khi phân số, căn, chỉ số hoặc ma trận không hiển thị.`,
    },
    keywords: ["数式", "コード", "数学", "MathML", "LaTeX", "matrix", "fraction", "fenced", "code"],
    related: ["writing", "media.diagrams"],
    examples: [
      {
        code: `The mean of two readings is $m = \\frac{a+b}{2}$.

$$
\\sqrt{3^2 + 4^2} = 5
$$

\`\`\`js
const mean = (a + b) / 2
\`\`\``,
        result: {
          ja: "平均値の分数は文中に、平方根は独立した式として表示され、末尾にコードが並ぶ。",
          en: "The mean appears as an inline fraction, the square root as a display equation, and the final line as code.",
          zh: "平均值以行内分数显示，平方根单独成行，最后是代码块。",
          ko: "평균값은 문장 안의 분수로, 제곱근은 별도 수식으로, 마지막 줄은 코드로 표시된다.",
          vi: "Giá trị trung bình hiện thành phân số trong dòng, căn bậc hai hiện riêng và dòng cuối là mã.",
        },
      },
    ],
  },
  {
    id: "writing.tables",
    parent: "writing",
    title: { ja: "表を作る・貼り付ける", en: "Create a table and paste spreadsheet data", zh: "创建表格和粘贴电子表格数据", ko: "표 만들기 및 스프레드시트 데이터 붙여넣기", vi: "Tạo bảng và dán dữ liệu từ bảng tính" },
    body: {
      ja: `## まず列を作る
1. Editの表以外の場所で右クリックし、**表を追加** から行数と列数を選ぶ。または下の表を挿入する。
2. 見出し行の下の区切りに \`:---\`、\`:---:\`、\`---:\` を書いて左・中央・右寄せを選ぶ。セル内に縦棒が必要なら \`\\|\` と書く。
3. セル間の移動は \`Tab\` と \`Shift+Tab\`、下へ進むには \`Enter\` を使う。表の端には \`Ctrl\` と矢印キーで移動できる。
4. ツールバーの左・中央・右揃えでも現在の列や選択列の区切りを書き換えられる。揃え方が未指定の列は **詳細** にある表全体の \`align\` に従う。幅は [列の比率](#formatting.ratio) で指定する。

文書を開くか表を追加すると、原稿内のすべての表で縦棒がそろう。数値だけの列でも、寄せ方や未指定の状態は変わらない。開いた原稿が変わると未保存になる。

## 表計算ソフトから取り込む
貼り付け先の左上になるセルにカーソルを置き、タブ区切りの範囲または複数行のCSVを貼り付ける。必要な行・列は追加され、範囲内の既存値が置き換わる。位置がずれたらすぐに元に戻す。`,
      en: `## Start with the columns
1. Right-click outside a table in Edit, choose **Insert table** and select its dimensions. Or insert the sample.
2. In the separator row below the headings use \`:---\`, \`:---:\` or \`---:\` for left, center or right alignment. Type \`\\|\` to include a literal pipe in a cell.
3. Use \`Tab\` and \`Shift+Tab\` to move between cells, \`Enter\` to go down, and \`Ctrl\` with an arrow to jump to an edge.
4. The toolbar’s left, center and right buttons also edit the separators for the current or selected columns. Unmarked columns use the table’s \`align\` setting under **More**. Set [column widths with ratios](#formatting.ratio).

Opening a document or adding a table lines up the pipes in every Markdown table. Existing alignment stays in place, and unmarked columns stay unmarked even if they contain only numbers. If opening changes the text, the document shows unsaved changes.

## Paste a spreadsheet range
Place the caret in the top-left destination cell. Paste tab-separated cells or multiple lines of CSV. The table grows to fit and replaces existing values within the pasted area. Undo immediately if the range lands in the wrong place.`,
      zh: `## 设置各列
1. 在编辑区的表格外右键点击，选择 **插入表格** 并指定行数和列数。也可以插入下方示例。
2. 在表头下方的分隔行中，分别用 \`:---\`、\`:---:\`、\`---:\` 表示左对齐、居中、右对齐。在单元格中写 \`\\|\` 可以显示竖线。
3. 用 \`Tab\` 和 \`Shift+Tab\` 在单元格间移动，按 \`Enter\` 向下移动。按住 \`Ctrl\` 再按方向键可跳到表格边缘。
4. 工具栏的左对齐、居中、右对齐按钮也能更改当前列或所选列的分隔符。未标记的列沿用 **详细** 中整张表的 \`align\`。可[按比例设置列宽](#formatting.ratio)。

打开文档或添加表格时，会自动对齐原稿中所有表格的竖线。各列原有的对齐设置保持不变，纯数字列也会保留未指定状态。打开时若原稿发生变化，文档会标为未保存。

## 粘贴电子表格中的区域
将光标放到目标区域左上角的单元格中，粘贴以制表符分隔的单元格或多行 CSV 数据。表格会自动补齐所需的行和列，并覆盖粘贴区域中的原有内容。如果粘贴位置有误，请立即撤销。`,
      ko: `## 열 설정하기
1. 편집 영역에서 표 바깥을 마우스 오른쪽 버튼으로 클릭하고 **표 삽입**에서 행과 열 수를 고른다. 아래 예제를 삽입해도 된다.
2. 머리글 아래 구분 행에 \`:---\`, \`:---:\`, \`---:\`를 입력하면 각각 왼쪽, 가운데, 오른쪽 정렬이 된다. 셀에 세로선을 표시하려면 \`\\|\`를 입력한다.
3. \`Tab\`과 \`Shift+Tab\`으로 셀 사이를 이동하고 \`Enter\`로 아래로 이동한다. \`Ctrl\`과 방향키를 함께 누르면 표 가장자리로 이동한다.
4. 도구 모음의 왼쪽, 가운데, 오른쪽 정렬로 현재 열이나 선택한 열의 구분 기호를 바꿀 수 있다. 표시가 없는 열은 **상세**에서 지정한 표 전체의 \`align\`을 따른다. [비율로 열 너비를 지정](#formatting.ratio)할 수 있다.

문서를 열거나 표를 추가하면 원고에 있는 모든 표의 세로선이 맞춰진다. 숫자만 있는 열도 기존 정렬을 유지하며 지정하지 않은 열은 그대로 둔다. 문서를 열 때 원고가 바뀌면 저장하지 않은 상태로 표시된다.

## 스프레드시트 범위 붙여넣기
붙여 넣을 영역의 왼쪽 위 셀에 커서를 놓는다. 탭으로 구분된 셀이나 여러 줄의 CSV를 붙여 넣으면 필요한 행과 열이 추가되고 해당 영역의 기존 값이 바뀐다. 위치가 잘못되었다면 즉시 실행을 취소한다.`,
      vi: `Nhấp chuột phải ngoài bảng, chọn **Chèn bảng** và chọn kích thước. Dùng \`:---\`, \`:---:\` và \`---:\` trong dòng phân cách để căn trái, giữa và phải.

Khi mở tài liệu hoặc thêm bảng, các dấu gạch đứng trong mọi bảng được căn thẳng hàng. Mỗi cột giữ nguyên cách căn, kể cả cột chỉ có số và cột chưa chỉ định cách căn. Nếu nội dung thay đổi khi mở, tài liệu được đánh dấu là chưa lưu.

Dùng \`Tab\` và \`Shift+Tab\` để đổi ô, \`Enter\` để xuống dưới. Sao chép vùng trong bảng tính, đặt con trỏ tại ô trên trái của vùng đích rồi dán. Xem [Chia cột](#formatting.ratio).`,
    },
    keywords: ["table", "spreadsheet", "Excel", "表の追加", "セル", "CSV", "TSV", "貼り付け", "align"],
    related: ["writing.merge", "formatting.ratio", "param.table_layout", "param.table_fit", "shortcuts"],
    examples: [
      {
        code: `| Item | Zone | Qty |
| :--- | :---: | ---: |
| Labels | A | 120 |
| Clips | B | 18 |`,
        result: {
          ja: "品目は左揃え、区画は中央、数量は右揃えの表になる。",
          en: "Item names line up on the left, zones in the center, and quantities on the right.",
          zh: "物品名称左对齐，区域居中，数量右对齐。",
          ko: "품목은 왼쪽, 구역은 가운데, 수량은 오른쪽에 맞춰진다.",
          vi: "Tên mục căn trái, khu vực căn giữa và số lượng căn phải.",
        },
      },
    ],
  },
  {
    id: "writing.merge",
    parent: "writing",
    title: { ja: "表の行・列・セル結合・縮小", en: "Reshape tables, merge cells and fit the page", zh: "调整行列、合并单元格和缩放表格", ko: "행과 열 편집, 셀 병합 및 표 축소", vi: "Sửa bảng, gộp ô và điều chỉnh cho vừa trang" },
    body: {
      ja: `## 行と列を編集する
セル内の右クリックメニューから行・列の追加、移動、削除、列の配置を選ぶ。\`Ctrl+Enter\` は下、\`Ctrl+Shift+Enter\` は上に本文行を追加する。選択セルの中身だけ消すには \`Delete\` を使う。行のすべてのセルを空にしても文字1行分の高さを保つ。

## セルをまとめる
表の本文で長方形を選択し **セル結合** を実行する。左上に残す文字をまとめ、他のセルは空にしておく。見出し行は含められない。戻すときは結合したセルで **結合解除** を選ぶ。

記法では \`<\` が左のセル、\`^\` が上のセルへの結合を表す。記号自体を表示する場合は \`\\<\` または \`\\^\` と書く。

用紙に収まらない場合は **詳細** で \`table_cell_padding_x\` を小さくし、\`table_fit\` を \`shrink\` にして用紙プレビューで確認する。`,
      en: `## Edit rows and columns
Right-click a cell to add, move or remove rows and columns, or change alignment. \`Ctrl+Enter\` adds a body row below and \`Ctrl+Shift+Enter\` adds one above. Use \`Delete\` to clear just the selected cells. An empty row keeps the height of one line of text.

## Merge a rectangle
Select a rectangle in the table body and choose **Merge cells**. Put the text you want to keep in the top-left cell and leave the others empty. Exclude the header row. Choose **Split cells** inside a merged region to undo the merge.

In the source, \`<\` joins the cell to its left and \`^\` joins the cell above. Escape the symbols as \`\\<\` and \`\\^\` to display them literally.

For a wide table, reduce \`table_cell_padding_x\` under **More** and set \`table_fit\` to \`shrink\`. Check the result in Paper view.`,
      zh: `## 编辑行和列
右键点击单元格，可以添加、移动或删除行列，也可以调整列对齐方式。\`Ctrl+Enter\` 在下方插入数据行，\`Ctrl+Shift+Enter\` 在上方插入数据行。按 \`Delete\` 只清空所选单元格的内容。整行清空后仍保留一行文字的高度。

## 合并单元格
在表格数据区选中一个矩形区域，选择 **合并单元格**。将需保留的文字集中在左上角单元格中，其余单元格留空。不要选中表头。若要还原，请在已合并的单元格中选择 **取消合并单元格**。

源码中的 \`<\` 表示与左侧单元格合并，\`^\` 表示与上方单元格合并。要显示符号本身，请写 \`\\<\` 或 \`\\^\`。

如果表格过宽，在 **详细** 中减小 \`table_cell_padding_x\`，将 \`table_fit\` 设为 \`shrink\`，然后在纸张预览中检查结果。`,
      ko: `## 행과 열 편집하기
셀을 마우스 오른쪽 버튼으로 클릭해 행과 열을 추가, 이동, 삭제하거나 열 정렬을 바꾼다. \`Ctrl+Enter\`로 아래에, \`Ctrl+Shift+Enter\`로 위에 본문 행을 추가한다. 선택한 셀의 내용만 지우려면 \`Delete\`를 누른다. 행의 모든 셀을 비워도 글자 한 줄 높이를 유지한다.

## 셀 병합하기
표 본문에서 직사각형 범위를 선택하고 **셀 병합**을 누른다. 남길 내용은 왼쪽 위 셀에 모으고 나머지 셀은 비워 둔다. 머리글 행은 포함할 수 없다. 되돌리려면 병합된 셀에서 **셀 병합 해제**를 선택한다.

원문에서 \`<\`는 왼쪽 셀과, \`^\`는 위쪽 셀과 병합한다. 기호 자체를 표시하려면 \`\\<\` 또는 \`\\^\`를 쓴다.

표가 용지 너비를 넘으면 **상세**에서 \`table_cell_padding_x\`를 줄이고 \`table_fit\`을 \`shrink\`로 설정한 뒤 용지 미리보기에서 확인한다.`,
      vi: `Nhấp chuột phải vào ô để thêm, chuyển, xóa hàng và cột hoặc đổi cách căn. \`Ctrl+Enter\` thêm hàng dưới, \`Ctrl+Shift+Enter\` thêm hàng trên. Dùng \`Delete\` để xóa nội dung các ô đã chọn. Hàng trống vẫn cao bằng một dòng văn bản.

Chọn vùng chữ nhật trong thân bảng. Chỉ giữ nội dung ô trên trái, để trống các ô còn lại rồi chọn **Gộp ô**. Chọn **Tách ô** để tách lại. Dùng \`table_fit\` để điều chỉnh khi bảng quá rộng.`,
    },
    keywords: ["セル結合", "結合解除", "行", "列", "削除", "はみ出し", "rowspan", "colspan", "merge", "shrink"],
    related: ["writing.tables", "paper.print", "param.table_cell_padding_x"],
    examples: [
      {
        code: `<!-- kmark table(fit:shrink cell(padding:1mm 2mm)) -->
| Time | Room A | Room B |
| --- | --- | --- |
| 09:00 | Welcome | < |
| 10:00 | Workshop | Q&A |
| 11:00 | ^ | Demo |`,
        result: {
          ja: "Welcome は2列、Workshop は2行にまたがる。",
          en: "Welcome spans both rooms. Workshop spans the two later time slots.",
          zh: "Welcome 横跨两列，Workshop 纵跨两行。",
          ko: "Welcome은 두 열에 걸쳐 표시되고 Workshop은 두 행에 걸쳐 표시된다.",
          vi: "Welcome trải rộng trên hai phòng. Workshop chiếm hai khung giờ sau.",
        },
      },
    ],
  },
];
