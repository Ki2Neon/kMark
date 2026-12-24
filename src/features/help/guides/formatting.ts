import type { HelpTopic } from "../types.ts";

export const formattingTopics: readonly HelpTopic[] = [
  {
    id: "formatting",
    title: { ja: "ツールバーで書式を変える", en: "Format with the toolbar", zh: "使用工具栏设置格式", ko: "도구 모음으로 서식 지정", vi: "Định dạng bằng thanh công cụ" },
    body: {
      ja: `1. 本文を選ぶ。文字を選ばずに文字書式を押すと次の入力に、段落書式はカーソルのある段落に反映される。
2. 太字・斜体・下線を切り替える。既定のキーは \`Ctrl+B\`、\`Ctrl+I\`、\`Ctrl+U\`。複数の状態を含む選択は **混在** と表示される。
3. **詳細** の上部で名前やキーを入力すると、全13分類から検索できる。検索結果を選ぶと、その項目の分類アイコンが強調される。強調されたアイコンを押すとその分類だけに絞り、もう一度押すと全分類に戻る。どちらの操作でも検索語と選択中の項目は変わらない。スタイルは [詳細 → スタイル](#formatting.styles) にある。対象、適用範囲、値を確認して **適用**。対象外なら編集欄でブロックを選び直す。

**フォント** と **サイズ** の **適用範囲** で **文書全体** を選ぶと、全ページの本文の基準書式を変更できる。**ヘッダー** は全ページの上端の文字に適用する。**見出し** はフォントだけを変更し、H1〜H6のサイズの違いを保つ。この3つの指定は用紙表示とその印刷に反映され、通常表示は変わらない。

**適用** 後も詳細は開いたままなので、続けて設定できる。分類の位置は固定で、一覧と検索結果では使える項目が上に並ぶ。選択中の分類や項目は、ポインターを重ねただけのものより濃く表示される。グレーの分類や項目を選ぶと枠だけが付き、説明とヘルプを読める。対象外の項目は適用できない。

同じウィンドウでは、別の文書に移っても分類、検索語、選んだ項目、項目ごとの入力値と範囲、スクロール位置が残る。**現在値に戻す** でその項目の入力を破棄し、今の選択に合わせる。ウィンドウを閉じるとこれらの一時情報は消える。適用した操作は [履歴](#formatting.history) から再利用できる。

## Markdown で書式を付ける
**ツールバー → Markdownの装飾を表示** は初期設定でオン。見出し（H1〜H6）、箇条書き・番号付き・タスクリスト、引用、インラインコード、コードブロック、リンク、水平線を選べる。見出し・リスト・引用は選択行に適用し、同じボタンで解除する。**表**・**画像**・**動画**・**3D モデル** はそれぞれの挿入画面を直接開く。

ボタンは \`**太字**\`、\`*斜体*\`、\`***太字と斜体***\`、\`~~取り消し線~~\` を優先する。手入力した記号も状態に反映する。[下線](#formatting.underline) は既定で \`_語_\`。色や継承の打ち消し、前後の記号で Markdown の解釈が変わる場合は kMark を使う。

## オフとクリアの違い
下の例で B を選ぶ。**太字** をオフにすると \`**\` が外れ、下線の打ち消しは残る。**直接書式をクリア** は選択した文字の 太字・斜体・下線・取り消し線の記号や \`<u>\` タグと文字単位の kMark 指定を外す。B は親の下線を継承する。1項目だけ外すには **詳細 → 指定を削除**。操作を戻すには \`Ctrl+Z\`。`,
      en: `1. Select text. With an empty selection, character formatting applies to the next text you type. Paragraph controls affect the current paragraph.
2. Toggle bold, italic or underline with the buttons or the default keys \`Ctrl+B\`, \`Ctrl+I\` and \`Ctrl+U\`. **Mixed** indicates that the selection contains different styles.
3. Open **More**. Use the search box at the top to find settings by name or key across all 13 categories. Selecting a result highlights its category icon. Select the highlighted icon to filter by category. Select it again to see all matches. Both actions keep your search and the selected setting. Find named styles under [More → Styles](#formatting.styles). Check the target, scope and value, then choose **Apply**. If a control is unavailable, select the relevant block in the editor.

For **Fonts** and **Size**, choose **Entire document** under **Apply to** to set the base text style on every page. **Page header** affects the text at the top of every page. **Heading** changes only the typeface, keeping the size differences between H1 and H6. These choices apply to paper view and its printout. Standard view stays unchanged.

**More** stays open after you choose **Apply**. Categories stay in place. Available settings appear first in lists and search results. The selected category or setting has a stronger highlight than one you hover over. Selecting a gray category or setting shows an outline. You can read its description and help, but you cannot apply an unavailable setting.

Switching documents in the same window keeps your category, search, selected setting, values and scopes entered for each setting, and scroll position. **Reset to current** discards your input for that setting and shows the current selection’s values. Closing the window clears these temporary choices. Reuse applied actions from [History](#formatting.history).

## Format with Markdown
**Toolbar → Show Markdown formatting** is on by default. Choose a heading (H1–H6), list, task list or quote to format the selected lines. Repeat to remove it. You can also add inline code, code blocks, links and horizontal rules. The **Table**, **Image**, **Video** and **3D model** buttons open their respective insertion forms.

The toolbar prefers \`**bold**\`, \`*italics*\`, \`***both***\` and \`~~strikethrough~~\`. Buttons reflect marks you type by hand. [Underline](#formatting.underline) uses \`_word_\` by default. Colors and overrides of inherited styles use kMark, as do cases where nearby punctuation would change how Markdown is read.

## Turn off or clear
Select B below. Turning off **Bold** removes \`**\` and keeps the underline override. **Clear direct formatting** removes bold, italic, underline and strikethrough markers, \`<u>\` tags and inline kMark styles on the selection. B inherits the underline again. For a single kMark field, choose **More → Remove setting**. Undo with \`Ctrl+Z\`.`,
      zh: `1. 选中正文。没有选区时，字符格式从接下来输入的文字开始生效，段落格式作用于当前段落。
2. 用按钮或默认快捷键 \`Ctrl+B\`、\`Ctrl+I\`、\`Ctrl+U\` 切换粗体、斜体和下划线。选区包含不同样式时显示 **混合**。
3. 在 **详细** 顶部输入名称或键名，搜索所有 13 个类别。选中搜索结果时，所属类别的图标会高亮显示。点击高亮的图标只显示该类别的匹配项，再次点击即可返回所有匹配项。两次操作都会保留搜索词和所选项目。样式位于 [详细 → 样式](#formatting.styles)。确认对象、范围和值后选择 **应用**。若项目不可用，请在编辑区重新选择相应的块。

在 **字体** 和 **字号** 的 **应用范围** 中选择 **整篇文档** 可设置所有页面的正文基准格式。**页眉** 作用于每页顶部的文字。**标题** 只更改字体，保留 H1 至 H6 的字号差异。以上设置仅用于纸张视图和相应的打印输出，不影响普通视图。

选择 **应用** 后，**详细** 保持打开。类别位置固定，列表和搜索结果优先显示可用项目。选中项的高亮比鼠标悬停时更明显。选中灰色的类别或项目时只显示边框。可以查看说明和帮助，但无法应用不可用的项目。

在同一窗口切换文档时，类别、搜索词、所选项目、每项输入的值和范围以及滚动位置都会保留。选择 **恢复当前值** 可放弃该项的输入，显示当前选区的设置。关闭窗口会清除这些临时状态。已应用的操作可以从[历史记录](#formatting.history)中再次使用。

## 使用 Markdown 设置格式
**工具栏 → 显示 Markdown 格式工具** 默认开启。可以为所选行设置标题（H1–H6）、列表、任务列表或引用，再次选择同一格式可取消。还可以添加行内代码、代码块、链接和分隔线。点击 **表格**、**图像**、**视频** 或 **3D 模型** 按钮可直接打开相应的插入面板。

工具栏优先使用 \`**粗体**\`、\`*斜体*\`、\`***粗斜体***\` 和 \`~~删除线~~\`。按钮也会反映手动输入的标记。[下划线](#formatting.underline) 默认写为 \`_文字_\`。颜色、覆盖继承样式以及相邻符号会影响 Markdown 解析的情况使用 kMark。

## 关闭与清除
选中下例中的 B。关闭 **粗体** 会移除 \`**\`，保留取消下划线的设置。**清除直接格式** 会移除选区中的粗体、斜体、下划线、删除线标记、\`<u>\` 标签和行内 kMark 样式。B 将重新继承下划线。若只想移除一项 kMark 设置，可在 **详细** 中删除该项。按 \`Ctrl+Z\` 撤销操作。`,
      ko: `1. 본문을 선택한다. 선택 영역이 없으면 문자 서식은 다음 입력부터, 단락 서식은 현재 단락에 적용된다.
2. 버튼이나 기본 단축키 \`Ctrl+B\`, \`Ctrl+I\`, \`Ctrl+U\`로 굵게, 기울임꼴, 밑줄을 전환한다. 서로 다른 서식이 섞이면 **혼합**으로 표시된다.
3. **상세** 상단에서 이름이나 키를 입력하면 13개 분류 전체를 검색한다. 검색 결과를 선택하면 해당 항목의 분류 아이콘이 강조된다. 강조된 아이콘을 누르면 해당 분류의 결과만 표시되고 다시 누르면 전체 결과로 돌아간다. 두 경우 모두 검색어와 선택한 항목이 유지된다. 스타일은 [상세 → 스타일](#formatting.styles)에 있다. 대상, 적용 범위, 값을 확인하고 **적용**을 누른다. 항목이 비활성 상태라면 편집 영역에서 해당 블록을 다시 선택한다.

**글꼴**과 **크기**의 **적용 범위**에서 **문서 전체**를 선택하면 모든 페이지의 본문 기본 서식을 바꾼다. **머리글**은 모든 페이지 상단의 텍스트에 적용된다. **제목**은 글꼴만 바꾸며 H1~H6의 크기 차이는 유지된다. 이 설정은 용지 보기와 해당 인쇄물에만 적용되며 일반 보기는 그대로 유지된다.

**적용** 후에도 **상세**는 열린 상태로 유지된다. 분류 위치는 고정되며 목록과 검색 결과에는 사용 가능한 항목이 먼저 나온다. 선택한 분류나 항목은 마우스를 올린 항목보다 진하게 표시된다. 회색 분류나 항목을 선택하면 테두리만 표시된다. 설명과 도움말은 볼 수 있지만 사용할 수 없는 항목은 적용할 수 없다.

같은 창에서 문서를 바꿔도 분류, 검색어, 선택한 항목, 항목별 입력값과 범위, 스크롤 위치가 유지된다. **현재 값으로 복원**을 누르면 해당 항목의 입력을 버리고 현재 선택 영역의 설정을 표시한다. 창을 닫으면 임시 상태가 사라진다. 적용한 작업은 [기록](#formatting.history)에서 다시 사용할 수 있다.

## Markdown으로 서식 지정하기
**도구 모음 → Markdown 서식 표시**는 기본으로 켜져 있다. 선택한 줄에 제목(H1–H6), 목록, 작업 목록 또는 인용을 적용하고 같은 항목을 다시 눌러 해제한다. 인라인 코드, 코드 블록, 링크와 구분선도 넣을 수 있다. **표**, **이미지**, **동영상**, **3D 모델** 버튼으로 각각의 삽입 창을 바로 연다.

도구 모음은 \`**굵게**\`, \`*기울임꼴*\`, \`***굵은 기울임꼴***\`, \`~~취소선~~\`을 우선 사용한다. 직접 입력한 기호도 버튼에 반영된다. [밑줄](#formatting.underline)의 기본 표기는 \`_단어_\`이다. 색상과 상위 서식 무효화에는 kMark를 사용한다. 주변 기호가 Markdown 해석에 영향을 줄 때도 kMark를 사용한다.

## 끄기와 지우기
아래 B를 선택한다. **굵게**를 끄면 \`**\`가 사라지고 밑줄 해제 설정은 남는다. **직접 서식 지우기**는 선택한 글자의 굵게, 기울임꼴, 밑줄, 취소선 기호와 \`<u>\` 태그 및 인라인 kMark 서식을 제거한다. B는 상위 밑줄을 다시 상속한다. kMark 설정 한 항목만 지울 때는 **상세**에서 해당 설정을 삭제한다. \`Ctrl+Z\`로 실행을 취소한다.`,
      vi: `Chọn văn bản rồi chọn kiểu trên thanh công cụ. Khi không chọn gì, định dạng ký tự áp dụng cho nội dung nhập tiếp theo.

Trong **Phông chữ** và **Cỡ chữ**, chọn **Áp dụng cho → Toàn bộ tài liệu** để đặt kiểu chữ cơ sở trên mọi trang. **Đầu trang** áp dụng cho chữ ở đầu mỗi trang. **Tiêu đề** chỉ đổi phông chữ, giữ chênh lệch cỡ chữ giữa H1 và H6. Các thiết lập này áp dụng cho chế độ Giấy và bản in tương ứng. Chế độ Tiêu chuẩn giữ nguyên.

Nhập tên hoặc khóa vào ô tìm kiếm ở đầu bảng **Thêm** để tìm trong cả 13 nhóm. Khi bạn chọn một kết quả, biểu tượng nhóm chứa mục đó sẽ nổi bật. Nhấn biểu tượng nổi bật để lọc theo nhóm. Nhấn lại để xem mọi kết quả. Cả hai thao tác đều giữ nguyên từ khóa và mục đang chọn.

Sau khi nhấn **Áp dụng**, bảng **Thêm** vẫn mở. Vị trí các nhóm không đổi. Các mục dùng được đứng đầu danh sách và kết quả tìm kiếm. Nhóm hoặc mục đang chọn được tô đậm hơn khi chỉ di chuột qua. Khi chọn nhóm hoặc mục màu xám, chỉ đường viền hiện lên. Bạn có thể xem mô tả và trợ giúp nhưng không thể áp dụng mục đó.

**Thanh công cụ → Hiển thị định dạng Markdown** mặc định bật. Chọn tiêu đề (H1–H6), danh sách, danh sách công việc hoặc trích dẫn cho các dòng đã chọn. Chọn lại để bỏ định dạng. Có thể thêm mã nội dòng, khối mã, liên kết và đường kẻ ngang. Các nút **Bảng**, **Hình ảnh**, **Video** và **Mô hình 3D** mở trực tiếp biểu mẫu chèn tương ứng.

## Bỏ định dạng
Nhấn lại nút đang bật hoặc chọn **Xóa định dạng trực tiếp** để trở lại kiểu kế thừa. Xem [Kiểu](#formatting.styles), [Lịch sử](#formatting.history) và [Gạch chân](#formatting.underline).`,
    },
    keywords: ["文字", "段落", "ツールバー", "太字", "斜体", "取り消し線", "bold", "italic", "strikethrough", "混在", "解除", "clear", "direct", "toolbar", "override", "格式", "서식"],
    related: ["formatting.history", "formatting.underline", "formatting.syntax", "formatting.input", "formatting.layout", "paper.scope", "reference"],
    examples: [
      {
        code: `<!-- kmark underline:true -->
A <!-- k { underline:false -->**B**<!-- } --> C`,
        result: {
          ja: "A と C に下線が付き、B は下線のない太字。",
          en: "A and C are underlined. B is bold with no underline.",
          zh: "A 和 C 带下划线，B 为粗体且没有下划线。",
          ko: "A와 C에 밑줄이 생기고 B는 밑줄 없는 굵은 글씨가 된다.",
          vi: "A và C được gạch chân. B in đậm và không gạch chân.",
        },
      },
    ],
  },
  {
    id: "formatting.history",
    parent: "formatting",
    title: { ja: "履歴から書式と挿入を繰り返す", en: "Reuse formatting and insertions from History", zh: "从历史记录重复格式和插入操作", ko: "기록에서 서식과 삽입 작업 다시 사용하기", vi: "Dùng lại thao tác từ lịch sử" },
    body: {
      ja: `1. 書式を反映したい文字や段落を選ぶ。挿入ならカーソルを置く。
2. ツールバーの時計アイコン **履歴** を開き、操作を選ぶ。上下キーで移動し、Enter でも実行できる。たとえば表の列を中央揃えにした後、別の列を選んで同じ操作を繰り返せる。

直近20件の書式と挿入操作が新しい順に並ぶ。内容が完全に一致する操作は先頭に移動する。表、横並び・縦並び、ダミー、画像、動画、3D モデルも対象。次に入力する文字の書式は、文字入力や日本語変換を確定してから記録される。

## 保存内容と削除
デスクトップ版と Web 版は端末内に別々の履歴を保存する。元の選択本文は保存しない。素材の参照先、URL、代替文、相対パスの基準となる文書のパスは残る。

デスクトップ版で別の文書に適用すると、ローカル素材をその文書のフォルダーにコピーする。元の素材が見つからなければファイルを選び直す。Web 版で参照先を求められたら確認または再指定する。

1件だけ外すには行末の **×**、まとめて削除するには **履歴を消去 → すべての履歴を削除** を選ぶ。文書や素材ファイルは残る。`,
      en: `1. Select the text or paragraph to format. For an insertion, place the cursor where you want it.
2. Open **History** using the clock icon on the toolbar and choose an action. You can also use the up and down arrows and press Enter. For example, after centering one table column, select another column and repeat the alignment.

The list holds the 20 most recent formatting and insertion actions. An exact repeat moves to the top. It includes tables, row and column layouts, samples, images, videos and 3D models. Formatting for the next text you type enters the list when you commit the input, including any input method composition.

## Stored information and removal
Desktop and web keep separate histories on this device. They omit the originally selected text. Media entries can include file references, URLs, alternative text and the document path used to resolve relative references.

On desktop, reusing a local asset in another document copies it into the destination folder. Choose the file again if the original is missing. On the web, confirm or replace the reference when prompted.

Choose **×** at the end of a row to remove one entry. To remove all entries, choose **Clear history → Delete all history**. Documents and media files stay in place.`,
      zh: `1. 选中要设置格式的文字或段落。若要插入内容，先将光标放到目标位置。
2. 点击工具栏的时钟图标打开 **历史记录**，选择要重复的操作。也可以用上下方向键移动后按 Enter。例如，将表格的一列居中后，选中另一列即可重复相同的对齐操作。

列表按时间倒序保留最近 20 条格式和插入操作。完全相同的操作会移至首位。记录涵盖表格、横向和纵向排列、示例素材、图像、视频和 3D 模型。为下一次输入设置的字符格式会在文字输入或输入法选字确认后记录。

## 保存内容和删除方法
桌面版和网页版分别在本机保存历史记录。记录不含原来选中的正文，但可包含素材路径、网址、替代文本以及解析相对路径所需的文档路径。

桌面版在其他文档中复用本地素材时，会将素材复制到目标文档所在的文件夹。若找不到原文件，请重新选择文件。网页版出现提示时，请确认或重新指定素材路径。

点击行末的 **×** 可删除一条记录。选择 **清空历史记录 → 删除全部历史记录** 可清除全部记录。文档和素材文件会保留。`,
      ko: `1. 서식을 적용할 글자나 단락을 선택한다. 삽입하려면 원하는 위치에 커서를 둔다.
2. 도구 모음의 시계 아이콘으로 **기록**을 열고 작업을 선택한다. 위아래 방향키로 이동한 뒤 Enter를 눌러도 된다. 예를 들어 표의 한 열을 가운데 정렬한 다음 다른 열을 선택해 같은 정렬을 적용할 수 있다.

최근 서식 및 삽입 작업 20개가 최신순으로 표시된다. 완전히 같은 작업은 맨 위로 이동한다. 표, 가로·세로 배치, 예시 자료, 이미지, 동영상, 3D 모델도 포함한다. 다음에 입력할 글자의 서식은 한글 조합 등 문자 입력을 확정한 뒤 기록한다.

## 저장 내용과 삭제 방법
데스크톱과 웹은 각각 기기에 기록을 저장한다. 원래 선택한 본문은 저장하지 않는다. 미디어 항목에는 파일 경로, URL, 대체 텍스트, 상대 경로의 기준이 되는 문서 경로가 포함될 수 있다.

데스크톱에서 다른 문서에 로컬 자료를 다시 쓰면 해당 문서 폴더로 파일을 복사한다. 원본이 없으면 파일을 다시 선택한다. 웹에서 경로 확인을 요청하면 확인하거나 다시 지정한다.

한 항목을 지우려면 행 끝의 **×**를 누른다. 모두 지우려면 **기록 지우기 → 모든 기록 삭제**를 선택한다. 문서와 미디어 파일은 그대로 남는다.`,
      vi: `Chọn văn bản hoặc đoạn cần định dạng. Để chèn, đặt con trỏ ở vị trí đích. Mở **Lịch sử** và chọn thao tác đã dùng. Kiểm tra đường dẫn khi dùng lại phương tiện. Dùng **Xóa khỏi lịch sử** cho một mục hoặc **Xóa lịch sử** cho toàn bộ danh sách.`,
    },
    keywords: ["履歴", "再適用", "書式", "挿入", "History", "repeat", "历史记录", "重复", "기록", "다시 적용"],
    related: ["formatting", "writing.insert", "media.samples", "formatting.styles"],
  },
  {
    id: "formatting.underline",
    parent: "formatting",
    title: { ja: "下線と旧斜体記法の変換", en: "Underline text and convert legacy italics", zh: "添加下划线与转换旧版斜体语法", ko: "밑줄 표시와 이전 기울임꼴 문법 변환", vi: "Gạch chân và chuyển đổi chữ nghiêng cũ" },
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
      vi: `Chọn chữ rồi nhấn **Gạch chân** hoặc \`Ctrl+U\` (macOS dùng \`⌘+U\`).

Trong **Cú pháp Markdown**, bật **Dùng dấu gạch dưới để gạch chân** để gạch chân \`_text_\`. Bật **Gạch chân cả khi dùng hai dấu gạch dưới** để áp dụng cho \`__text__\`. Dùng \`*text*\` để viết nghiêng.

Với tài liệu cũ, vào **Thêm** → **Chuyển đổi chữ nghiêng kiểu cũ**. Kiểm tra trước khi xác nhận vì thao tác này cũng đổi các phần mới gạch chân bằng dấu gạch dưới.`,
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
          vi: "Theo mặc định A và C gạch chân, B đậm và D nghiêng. Dấu gạch dưới giữa từ vẫn hiện.",
        },
      },
    ],
  },
  {
    id: "formatting.syntax",
    parent: "formatting",
    title: { ja: "文字・ブロック・範囲を指定する", en: "Target text, blocks and ranges", zh: "指定文本、块和范围", ko: "문자, 블록, 범위 지정", vi: "Định dạng chữ, khối và phạm vi" },
    body: {
      ja: `- **単発**　対象の直前の行に \`<!-- kmark キー:値 -->\`。連続する指定は結合され、空行で失効する。対象外の指定が次のブロックに繰り越されることはない。
- 空行なしで続く見出し・本文・画像・表などは1ブロック。先頭の指定は枠全体と全テキストに、途中の指定は直後の要素だけに効く。リスト・引用の途中も空行で分かれる。
- **複数ブロック**　開始行に \`<!-- kmark { … -->\`、終了行に \`<!-- kmark } -->\`。入れ子の終了後は外側の設定に戻る。
- **文字**　文中の文字を \`<!-- k { … -->\` と \`<!-- } -->\` で挟む。\`ruby\` はこの範囲で読みを付ける。

\`k\` は \`kmark\` の略。コード内の記法はそのまま表示される。同じキーは対象に近い指定、同じ階層の直接指定同士なら最後の有効値を使う。[用紙の範囲](#paper.scope)には別の規則がある。`,
      en: `- **One block** — Put \`<!-- kmark key:value -->\` directly above the block. Adjacent directives combine. A blank line cancels a pending directive. An inapplicable setting does not move to the next block.
- Headings, text, images and tables without a blank line form one block. The first directive styles the whole box and all its text. A directive inside the block overrides only the next element. Blank lines also split lists and quotes.
- **Several blocks** — Use \`<!-- kmark { … -->\` and \`<!-- kmark } -->\` on separate lines. Closing a nested range restores the outer settings.
- **Text** — Surround a phrase with \`<!-- k { … -->\` and \`<!-- } -->\`. Use \`ruby\` here for a pronunciation guide.

\`k\` abbreviates \`kmark\`. Code displays these marks literally. The closest setting wins. Among direct settings at the same level, the last valid value wins. See [page scopes](#paper.scope) for paper settings.`,
      zh: `- **单块**　在目标的上一行写 \`<!-- kmark 键:值 -->\`。相邻的指令合并，空行使待应用的指令失效。不适用的设置不会转移给后一个块。
- 没有空行分隔的标题、正文、图片和表格等属于同一块。开头的指令设置整个外框和所有文字，中间的指令只覆盖紧接着的元素。列表和引用中的空行也会分块。
- **多块**　分别用独立的 \`<!-- kmark { … -->\` 和 \`<!-- kmark } -->\` 行包围。嵌套范围结束后恢复外层设置。
- **局部文字**　用 \`<!-- k { … -->\` 和 \`<!-- } -->\` 包住短语。可在这里用 \`ruby\` 标注读音。

\`k\` 是 \`kmark\` 的简写。代码内的标记按原样显示。离目标最近的设置优先，同层直接设置取最后一个有效值。纸张设置参见 [纸张范围](#paper.scope)。`,
      ko: `- **한 블록**　대상 바로 윗줄에 \`<!-- kmark 키:값 -->\`을 쓴다. 연속 지시문은 합쳐지고 빈 줄을 만나면 대기 중인 지정이 취소된다. 대상에 맞지 않는 키는 다음 블록으로 넘어가지 않는다.
- 빈 줄 없이 이어지는 제목, 본문, 이미지, 표는 한 블록이다. 첫 지시문은 전체 테두리와 모든 글자에 적용되고 중간 지시문은 바로 다음 요소에만 적용된다. 목록과 인용문도 빈 줄에서 나뉜다.
- **여러 블록**　\`<!-- kmark { … -->\`와 \`<!-- kmark } -->\`를 각각 한 줄에 쓴다. 중첩 범위를 닫으면 바깥 설정이 복원된다.
- **문자**　문구를 \`<!-- k { … -->\`와 \`<!-- } -->\`로 감싼다. \`ruby\`로 읽는 법을 달 수 있다.

\`k\`는 \`kmark\`의 줄임말이다. 코드 안에서는 기호가 그대로 표시된다. 가까운 설정이 우선하며 같은 단계에서 직접 지정한 값은 마지막 유효 값이 적용된다. [용지 범위](#paper.scope)도 참조한다.`,
      vi: `- Đặt \`<!-- kmark key:value -->\` ngay trên khối cần định dạng.
- Tiêu đề, văn bản, ảnh và bảng liền nhau tạo thành một khối. Chỉ thị đầu khối áp dụng cho cả khung và toàn bộ chữ. Chỉ thị ở giữa chỉ thay đổi phần tử ngay sau đó. Dòng trống cũng tách khối trong danh sách và trích dẫn.
- Đặt nội dung giữa \`<!-- kmark { color:green -->\` và \`<!-- kmark } -->\` để định dạng nhiều khối. Kiểm tra dấu đóng để tránh ảnh hưởng đoạn sau.
- Chọn một đoạn chữ rồi dùng thanh công cụ để định dạng trong dòng. Xem [Phạm vi trang](#paper.scope).`,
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
          vi: "Hai đoạn màu xanh lục. Chỉ Departure in đậm. 東京 có chú thích cách đọc. Arrival nằm ngoài phạm vi.",
        },
      },
    ],
  },
  {
    id: "formatting.groups",
    parent: "formatting",
    title: { ja: "設定を括弧でまとめる", en: "Group keys and write values", zh: "组合键名并填写值", ko: "키 묶기와 값 입력", vi: "Nhóm khóa và nhập giá trị" },
    body: {
      ja: `\`font(size:12pt weight:bold)\` は \`font_size:12pt font_weight:bold\` と同じ。正規名を \`_\` で区切った位置で括弧を開ける。\`page(margin:15mm(top:10mm))\` は全辺を 15 mm、上だけを 10 mm にする。括弧はキーをまとめ、波括弧は本文の適用範囲を決める。

空白やコロンを含む文字列は \`"Yu Gothic"\` のように引用する。長さには \`pt\`、\`mm\`、\`px\` などの単位を付ける。単位なしの整数は長さでは px 扱い。色は \`#156c65\` や \`rgb(21, 108, 101)\`。コメント内に \`-->\` を書くと設定が終わる。`,
      en: `\`font(size:12pt weight:bold)\` expands to \`font_size:12pt font_weight:bold\`. Split a canonical name at an underscore to form a group. \`page(margin:15mm(top:10mm))\` sets 15 mm on every edge except the 10 mm top. Parentheses group keys. Braces set the range of text.

Quote strings with spaces or colons, such as \`"Yu Gothic"\`. Give lengths units such as \`pt\`, \`mm\` or \`px\`. Unitless integers in length fields mean pixels. Colors accept \`#156c65\` and \`rgb(21, 108, 101)\`. The sequence \`-->\` ends a directive even inside its text.`,
      zh: `\`font(size:12pt weight:bold)\` 等效于 \`font_size:12pt font_weight:bold\`。在规范键名的下划线处拆分即可分组。\`page(margin:15mm(top:10mm))\` 使上边距为 10 mm，其余为 15 mm。圆括号组合键，花括号确定正文范围。

含空格或冒号的字符串要加引号，如 \`"Yu Gothic"\`。长度可用 \`pt\`、\`mm\`、\`px\`，无单位整数按像素计。颜色可用 \`#156c65\` 或 \`rgb(21, 108, 101)\`。指令内的 \`-->\` 会结束整个指令。`,
      ko: `\`font(size:12pt weight:bold)\`는 \`font_size:12pt font_weight:bold\`와 같다. 표준 키 이름의 밑줄 위치에서 나눠 묶는다. \`page(margin:15mm(top:10mm))\`는 위쪽을 10 mm, 나머지를 15 mm로 설정한다. 소괄호는 키를 묶고 중괄호는 본문 범위를 결정한다.

공백이나 콜론이 있는 문자열은 \`"Yu Gothic"\`처럼 따옴표로 감싼다. 길이에는 \`pt\`, \`mm\`, \`px\` 등의 단위를 붙인다. 길이에 단위 없이 정수를 쓰면 픽셀로 처리된다. 색상에는 \`#156c65\`와 \`rgb(21, 108, 101)\`을 쓸 수 있다. \`-->\`는 지시문을 끝낸다.`,
      vi: `\`font(size:12pt weight:bold)\` tương đương \`font_size:12pt font_weight:bold\`. Dùng dấu cách giữa các trường. Đặt giá trị có khoảng trắng trong dấu ngoặc kép. Với chỉ thị nhiều dòng, giữ \`kmark\` trên cùng dòng với \`<!--\`.`,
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
          vi: "Chữ màu xanh lục đậm, in đậm, cỡ 12 pt. Chuyển sang chế độ giấy để kiểm tra lề.",
        },
      },
    ],
  },
  {
    id: "formatting.input",
    parent: "formatting",
    title: { ja: "補完・コメント切替・警告", en: "Completion, comments and warnings", zh: "补全、注释和警告", ko: "자동 완성, 주석 및 경고", vi: "Gợi ý, chú thích và cảnh báo" },
    body: {
      ja: `- \`Ctrl+Shift+/\` で単発、\`Ctrl+Shift+[\` で範囲の開始、\`Ctrl+Shift+]\` で終了を挿入する。
- 新しい設定の入力中は候補が自動で開く。一度離れたキーや値で再び候補を出すには \`Ctrl+Space\` を押す。上下キーで選び、\`Esc\` で閉じる。
- **Edit** → **サジェストの確定キー** で \`Enter\`（初期値）か \`Tab\` を選ぶ。パラメータ、Markdown、コードの候補はすべて同じキーで確定する。
- 設定内では \`(\` と引用符に閉じ記号が付く。閉じ記号を再入力して先へ進み、空の組は \`Backspace\` で消す。\`()\` 内で改行すると2文字分下がる。モバイルでは入力補助の括弧と補完を使える。
- 設定内で \`Ctrl+/\` を押すと指定を無効化し、もう一度で戻す。部分選択は設定単位に広げられる。グループを選ぶと子も含む。\`//\` は行末まで、\`/* … */\` は囲んだ部分だけを無効にする。

## 色分けの読み方
例を編集欄に挿入する。キーとグループ名、数値と単位、文字列、真偽値、選択値、コメントを色で見分けられる。括弧の色は深さで変わる。\`()\` や \`{}\` の横にカーソルを置くと対応する両端が強調される。

\`color:#1769aa\` のように色を直接指定すると、値の横に色見本が付く。\`currentColor\` や \`var(--name)\` のように表示時に決まる色には付かない。色見本は編集欄だけの表示。設定の例を本文に載せるときは [コードブロック](#writing.code) に \`kmark\` と指定する。

警告は未知のキー、重複、値不足、単位、対象外の項目、未定義のスタイル、閉じ忘れを順に調べる。`,
      en: `- Insert a directive with \`Ctrl+Shift+/\`, open a range with \`Ctrl+Shift+[\` and close it with \`Ctrl+Shift+]\`.
- Suggestions open as you type a new setting. When revisiting a key or value, press \`Ctrl+Space\` to reopen them. Use the arrow keys to select an item and \`Esc\` to close the list.
- In **Edit** → **Accept suggestion with**, choose \`Enter\` (default) or \`Tab\`. The same key accepts parameter, Markdown and code suggestions.
- Parentheses and quotes close automatically in settings. Type the closing mark to move past it. \`Backspace\` removes an empty pair. A newline inside \`()\` indents by two spaces. On mobile use the helper buttons for parentheses and completion.
- Press \`Ctrl+/\` inside a setting to disable it and press again to restore it. Partial selections expand to whole settings. Selecting a group includes its children. \`//\` ignores the rest of a line and \`/* … */\` ignores the enclosed text.

## Read the colors
Insert the example in Edit. Colors distinguish keys and group names, numbers and units, strings, booleans, choices and comments. Parenthesis colors show nesting depth. Move the caret next to \`()\` or \`{}\` to highlight the matching pair.

A literal color such as \`color:#1769aa\` has a swatch in the editor. Values resolved at display time, such as \`currentColor\` or \`var(--name)\`, have no swatch. To show settings in your document as an example, label a [code block](#writing.code) with \`kmark\`.

Check warnings for unknown or duplicate keys, missing values, units, unsupported targets, undefined styles and unclosed ranges.`,
      zh: `- 用 \`Ctrl+Shift+/\` 插入单条指令，用 \`Ctrl+Shift+[\` 开始范围，用 \`Ctrl+Shift+]\` 结束。
- 输入新设置时自动显示候选项。返回已有的键或值时，按 \`Ctrl+Space\` 重新打开候选列表。用上下键选择，按 \`Esc\` 关闭。
- 在 **Edit** → **确认补全的按键** 中选择 \`Enter\`（默认）或 \`Tab\`。参数、Markdown 和代码的候选项都用此键确认。
- 设置中的圆括号和引号会自动配对。再键入闭合符号可跳过它。\`Backspace\` 删除空对。在 \`()\` 内换行会缩进两格。移动端可用辅助栏插入括号或调用补全。
- 在设置内按 \`Ctrl+/\` 停用，再按恢复。局部选区会扩展到完整设置。选中组时包含子项。\`//\` 忽略到行尾，\`/* … */\` 仅忽略包围部分。

## 读懂配色
将示例插入编辑区。颜色区分键与组名、数字与单位、字符串、布尔值、选项和注释。括号颜色随嵌套层级而变化。把光标放在 \`()\` 或 \`{}\` 旁，两端的配对符号会同时高亮。

直接指定 \`color:#1769aa\` 等颜色时，编辑区会在值旁显示色块。\`currentColor\`、\`var(--name)\` 等显示时才确定的颜色没有色块。要将设置作为示例显示在文档中，可将[代码块](#writing.code)的语言设为 \`kmark\`。

警告出现时检查未知或重复的键、缺值、单位、适用对象、未定义的样式及未闭合的范围。`,
      ko: `- \`Ctrl+Shift+/\`로 단독 지시문을 넣고 \`Ctrl+Shift+[\`로 범위를 열고 \`Ctrl+Shift+]\`로 닫는다.
- 새 설정을 입력하면 후보가 자동으로 열린다. 기존 키나 값으로 돌아오면 \`Ctrl+Space\`로 다시 연다. 위아래 방향키로 선택하고 \`Esc\`로 닫는다.
- **Edit** → **자동 완성 확정 키**에서 \`Enter\`(기본값) 또는 \`Tab\`를 고른다. 매개변수, Markdown, 코드 후보를 모두 같은 키로 확정한다.
- 설정 안의 괄호와 따옴표는 자동으로 닫힌다. 닫는 기호를 다시 치면 건너뛴다. \`Backspace\`로 빈 쌍을 지운다. \`()\` 안에서 줄을 바꾸면 두 칸 들여쓴다. 모바일 보조 막대에서 괄호와 자동 완성을 사용할 수 있다.
- 설정 안에서 \`Ctrl+/\`를 누르면 비활성화되고 다시 누르면 복원된다. 일부만 선택하면 온전한 설정으로 확장된다. 그룹을 선택하면 하위 항목도 포함된다. \`//\`는 줄 끝까지, \`/* … */\`는 감싼 부분을 무시한다.

## 색상 구분하기
예제를 편집 영역에 삽입한다. 키와 그룹 이름, 숫자와 단위, 문자열, 참과 거짓, 선택 값, 주석은 색으로 구분한다. 괄호 색은 중첩 깊이에 따라 바뀐다. \`()\` 또는 \`{}\` 옆에 커서를 놓으면 양쪽 기호가 함께 강조된다.

\`color:#1769aa\`처럼 직접 지정한 색상은 편집 영역의 값 옆에 견본이 표시된다. \`currentColor\`나 \`var(--name)\`처럼 표시 시점에 결정되는 색상에는 견본이 없다. 문서에 설정을 예제로 싣고 싶다면 [코드 블록](#writing.code)의 언어를 \`kmark\`로 지정한다.

경고가 뜨면 알 수 없는 키, 중복, 값 누락, 단위, 적용 대상, 정의하지 않은 스타일, 닫지 않은 범위를 확인한다.`,
      vi: `Nhấn \`Ctrl+Shift+/\` để chèn chỉ thị, \`Ctrl+Shift+[\` để mở phạm vi và \`Ctrl+Shift+]\` để đóng. Gõ một phần khóa hoặc tên đã dịch rồi chọn gợi ý. Phím mặc định là \`Enter\`. Để dùng \`Tab\`, đổi **Phím chấp nhận gợi ý** trong thiết lập.

Dùng \`//\` để bỏ qua phần còn lại của dòng và \`/* … */\` cho một đoạn. Khi thấy cảnh báo, kiểm tra tên khóa, đơn vị, ngoặc và giá trị cho phép. Xem [Khối mã](#writing.code).`,
    },
    keywords: ["コメント", "補完", "サジェストの確定キー", "Tab", "Enter", "警告", "色見本", "色分け", "swatch", "色块", "견본", "Ctrl+/", "Ctrl+Space", "comment", "diagnostics", "autocomplete", "注释", "자동완성"],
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
          vi: "Văn bản màu xanh lam cỡ 14 pt. Phần đậm và gạch chân nằm trong chú thích.",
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
          vi: "Thiết lập đầu trang lồng nhau hiện dưới dạng mã mẫu. Đầu trang thực tế không đổi.",
        },
      },
    ],
  },
];
