import type { HelpTopic } from "../types.ts";

export const paperTopics: readonly HelpTopic[] = [
  {
    id: "paper",
    title: { ja: "通常表示と用紙表示を使い分ける", en: "Switch between continuous and paper views", zh: "切换连续视图和纸张视图", ko: "일반 보기와 용지 보기 전환", vi: "Chuyển giữa chế độ liên tục và giấy" },
    body: {
      ja: `\`F8\` でプレビューを表示し、\`Shift+F8\` で通常と用紙を切り替える。通常は連続して読むとき、用紙は余白、ヘッダー、ページ番号、改ページの確認に使う。プレビューの本文をダブルクリックすると対応する編集行へ戻れる。

デスクトップでは中央の境界線をドラッグしてプレビュー幅を決める。境界線にフォーカスして左右キーで調整でき、\`Home\` と \`End\` で左右の端に移動する。ダブルクリックで左右を均等にする。設定した幅は次に開くウィンドウに引き継がれ、ほかの開いているウィンドウには影響しない。

ウィンドウを縮めると、まず編集欄が狭くなる。編集欄が 180 px に達するとプレビューも一時的に縮み、両方が 180 px になると横スクロールできる。ウィンドウを広げるとプレビューは元の幅に戻る。

\`Ctrl\` を押したままホイールで拡大・縮小し、余白を左ドラッグして表示位置を動かす。右クリックの **Fit** で幅に、用紙表示の **Fit All** で1枚全体に合わせる。**プレビュー → 配色** で固定色とアプリテーマ色を選べる。用紙設定は \`F2\` に続けて \`P\`。`,
      en: `Press \`F8\` to show the preview and \`Shift+F8\` to switch modes. Read continuously in normal view. Check margins, headers, numbering and breaks in paper view. Double-click preview text to jump to the source line.

On desktop, drag the divider to set the preview width. With the divider focused, use the left and right arrows to adjust it or \`Home\` and \`End\` to move to either limit. Double-click the divider for equal widths. New windows inherit the setting. Other open windows keep their own widths.

Narrowing the window shrinks the editor first. Once it reaches 180 px, the preview narrows temporarily. Scroll horizontally when both panes reach 180 px. Widen the window to restore the preview width.

Hold \`Ctrl\` and scroll to zoom. Drag a blank area with the left button to pan. Right-click for **Fit** to fit the width or, in paper view, **Fit All** to see an entire sheet. Under **Preview → Colors**, choose fixed colors or the app theme. Press \`F2\` then \`P\` for paper settings.`,
      zh: `按 \`F8\` 显示预览，按 \`Shift+F8\` 切换视图。普通视图便于连续阅读，纸张视图用于检查页边距、页眉、页码和分页。双击预览正文可跳转到对应的源文档行。

在桌面布局中，拖动分隔线可设置预览宽度。将焦点移到分隔线上后，用左右方向键微调，用 \`Home\` 和 \`End\` 移至两端。双击分隔线可让两栏等宽。新窗口会沿用此设置，其他已打开的窗口保持原有宽度。

缩小窗口时，编辑区先变窄。编辑区缩至 180 px 后，预览区才会暂时变窄。两栏都缩至 180 px 后可横向滚动。放大窗口即可恢复原来的预览宽度。

按住 \`Ctrl\` 滚动鼠标滚轮缩放，用左键拖动空白处平移。右键选择 **Fit** 适应宽度，或在纸张视图中选择 **Fit All** 显示整页。在 **预览 → 配色** 中选择固定配色或应用主题。依次按 \`F2\` 和 \`P\` 打开纸张设置。`,
      ko: `\`F8\`로 미리 보기를 표시하고 \`Shift+F8\`로 보기를 전환한다. 일반 보기는 이어 읽기에, 용지 보기는 여백, 머리글, 페이지 번호와 나누기 확인에 쓴다. 미리 보기 본문을 두 번 클릭하면 원문의 해당 줄로 이동한다.

데스크톱에서 구분선을 끌어 미리 보기 너비를 정한다. 구분선에 초점을 두고 좌우 방향키로 조절하거나 \`Home\`과 \`End\`로 양 끝까지 이동한다. 구분선을 두 번 클릭하면 양쪽 너비가 같아진다. 새 창에는 이 설정을 적용하고 이미 열려 있는 다른 창은 기존 너비를 유지한다.

창을 좁히면 편집 영역이 먼저 줄어든다. 편집 영역이 180 px에 이르면 미리 보기도 일시적으로 줄어든다. 양쪽 모두 180 px에 이르면 가로로 스크롤할 수 있다. 창을 넓히면 미리 보기가 원래 너비로 돌아온다.

\`Ctrl\`을 누른 채 휠을 돌려 확대하거나 축소한다. 빈 곳을 왼쪽 버튼으로 끌어 이동한다. 오른쪽 클릭으로 **Fit**을 선택해 너비에 맞추거나 용지 보기에서 **Fit All**로 한 페이지 전체를 표시한다. **미리 보기 → 색상**에서 고정 색상 또는 앱 테마를 선택한다. \`F2\` 다음 \`P\`를 누르면 용지 설정이 열린다.`,
      vi: `Nhấn \`F8\` để hiện bản xem trước và \`Shift+F8\` để đổi chế độ. Chọn **Tiêu chuẩn** để đọc liên tục, **Giấy** để kiểm tra khổ giấy, lề và ngắt trang.`,
    },
    keywords: ["用紙", "通常", "表示", "印刷", "preview", "paper", "page", "Fit", "纸张", "용지", "境界線", "セパレータ", "プレビュー幅", "divider", "preview width", "分隔线", "预览宽度", "구분선", "미리 보기 너비"],
    related: ["paper.scope", "paper.headers", "paper.toc", "paper.print", "paper.presenter", "paper.subwindow", "paper.portable"],
    examples: [
      {
        code: `<!-- kmark page(size:A4 direction:vertical margin:18mm) -->
# Workshop 02

Studio B · 09:30–11:00`,
        result: {
          ja: "用紙表示でA4縦、四辺18 mmの余白を確認。",
          en: "Paper view shows portrait A4 with 18 mm margins on all four sides.",
          zh: "纸张视图显示纵向 A4，四边页边距均为 18 mm。",
          ko: "용지 보기에서 A4 세로 방향과 사방 18mm 여백을 확인한다.",
          vi: "Chế độ giấy hiển thị A4 dọc với bốn lề 18 mm.",
        },
      },
    ],
  },
  {
    id: "paper.scope",
    parent: "paper",
    title: { ja: "用紙設定の範囲と改ページ", en: "Choose a paper scope and insert breaks", zh: "选择纸张设置范围并分页", ko: "용지 설정 범위와 페이지 나누기", vi: "Chọn phạm vi giấy và ngắt trang" },
    body: {
      ja: `既定はカーソル位置に効いている用紙設定の範囲。設定がなければ文書全体。直接書くと単独指定はその位置以降、範囲指定は囲んだ部分に効く。

- **文書全体**　先頭に \`<!-- kmark page_margin:15mm -->\` のような単独指定を置く。文末に終了コメントは付かず、追記にも設定が効く。途中の同じ項目も更新する。向きだけを変えたときは各区間の余白を保つ。
- **明示改ページ区間**　独立した行の \`<!-- --- -->\` が境界。自動改ページが増えても範囲は変わらない。
- **選択ブロック**　一部だけを選んでも段落・表・図の全体を含む。レイアウトやページ番号リセットの片側だけを含む場合は境界で選択を分ける。`,
      en: `The default scope follows the current paper settings, or the whole document if none exist. In source, a standalone paper directive applies from that point onward. A range limits it to the enclosed content.

- **Entire document** puts a standalone setting such as \`<!-- kmark page_margin:15mm -->\` at the top. There is no closing comment, so the setting also covers text you append. It updates the same property throughout. Changing orientation preserves section margins.
- **Between manual page breaks** uses \`<!-- --- -->\` on its own line as the boundary. Automatic page breaks do not change that scope.
- **Selected blocks** includes whole paragraphs, tables and diagrams even when partly selected. If only one end of a layout or numbering reset is selected, split the selection at that boundary.`,
      zh: `默认范围为光标处生效的纸张设置区间。若无设置，则为全文。直接书写时，独立指令从当前位置起生效，范围指令仅作用于包围部分。

- **整篇文档** 在文档开头写入 \`<!-- kmark page_margin:15mm -->\` 这样的独立指令，末尾不加结束注释。追加的内容也会沿用该设置。文档内同一属性会同步更新。仅修改纸张方向会保留各区间的边距。
- **手动分页符之间** 以独占一行的 \`<!-- --- -->\` 为边界，自动分页不会改变范围。
- **选中的块** 包括部分选中的完整段落、表格或图表。若只选中布局或页码重置范围的一端，请在边界处分开操作。`,
      ko: `기본 범위는 커서 위치에 적용 중인 용지 설정 구간이며 설정이 없으면 문서 전체다. 직접 입력한 단독 용지 지정은 그 위치부터, 범위 지정은 감싼 내용에만 적용된다.

- **문서 전체**는 문서 맨 앞에 \`<!-- kmark page_margin:15mm -->\`처럼 단독 지시문을 넣는다. 끝에 닫는 주석이 없어 뒤에 추가하는 내용에도 적용된다. 중간의 같은 속성도 갱신한다. 방향만 바꾸면 구간별 여백은 유지된다.
- **수동 페이지 나누기 사이**은 단독 줄의 \`<!-- --- -->\`가 경계다. 자동 페이지 나누기는 범위에 영향을 주지 않는다.
- **선택한 블록**은 일부만 선택해도 단락, 표, 다이어그램 전체를 포함한다. 배치 또는 번호 재시작 범위의 한쪽 끝만 선택했다면 경계에서 선택을 나눈다.`,
      vi: `Mặc định dùng vùng thiết lập giấy hiện tại hoặc toàn tài liệu nếu chưa có thiết lập. **Toàn bộ tài liệu** đặt chỉ thị riêng như \`<!-- kmark page_margin:15mm -->\` ở đầu tài liệu và cập nhật cùng thuộc tính ở các phần khác. Không có chú thích đóng nên thiết lập cũng áp dụng cho nội dung thêm ở cuối. Bao quanh phần cần đổi khổ hoặc hướng giấy bằng một phạm vi. Dùng \`<!-- --- -->\` trên dòng riêng để ngắt trang thủ công. Kiểm tra trang trước và sau chỗ thay đổi.`,
    },
    keywords: ["範囲", "改ページ", "横向き", "向き", "landscape", "horizontal", "section", "pagebreak", "分页", "방향"],
    related: ["param.page_size", "param.page_direction", "param.page_margin", "formatting.ratio", "paper.headers"],
    examples: [
      {
        code: `<!-- kmark page_size:A4 page_direction:vertical -->
# Overview

<!-- --- -->

<!-- kmark { page_direction:horizontal -->
# Schedule

| Phase | Mon | Tue | Wed | Thu | Fri |
| --- | --- | --- | --- | --- | --- |
| Print | Proof | Review | Edit | Sign | Run |
<!-- kmark } -->

<!-- --- -->

# Notes`,
        result: {
          ja: "用紙表示で2枚目の予定表だけが横向き。前後は縦向き。",
          en: "In paper view only the middle sheet is landscape. The first and last are portrait.",
          zh: "纸张视图中仅中间的日程表横向，前后两页纵向。",
          ko: "용지 보기에서 가운데 일정표만 가로, 앞뒤는 세로 방향이다.",
          vi: "Chỉ trang giữa nằm ngang. Trang đầu và cuối nằm dọc.",
        },
      },
    ],
  },
  {
    id: "paper.headers",
    parent: "paper",
    title: { ja: "ヘッダー・フッター・ページ番号", en: "Headers, footers and page numbers", zh: "页眉、页脚和页码", ko: "머리글, 바닥글 및 페이지 번호", vi: "Đầu trang, chân trang và số trang" },
    body: {
      ja: `上下に余白を設け、見出し文と番号が重ならない位置を選ぶ。\`{page}\` は現在の番号、\`{total}\` は総数。\`page_number_visible:false\` は表示を消し、\`page_number_count:false\` は数から除く。

表紙後に1から始めるには本文の先頭で \`page_number_reset:true page_number_start:1\`。範囲の先頭で一度だけリセットされる。`,
      en: `Leave top and bottom margins and place labels clear of the number. \`{page}\` gives the current number and \`{total}\` the total. \`page_number_visible:false\` hides the number. \`page_number_count:false\` excludes a page from the count.

After a cover, start the body with \`page_number_reset:true page_number_start:1\` to restart at one. The reset applies once at the beginning of the range.`,
      zh: `预留上下页边距，让文字与页码错开。\`{page}\` 表示当前页码，\`{total}\` 表示总数。\`page_number_visible:false\` 隐藏页码，\`page_number_count:false\` 将页面排除在计数之外。

若要在封面后从 1 开始，在正文开头设置 \`page_number_reset:true page_number_start:1\`。只在范围开头重置一次。`,
      ko: `위아래 여백을 확보하고 글자와 번호가 겹치지 않게 배치한다. \`{page}\`는 현재 번호, \`{total}\`은 전체 수다. \`page_number_visible:false\`는 번호를 숨기고 \`page_number_count:false\`는 페이지를 집계에서 뺀다.

표지 다음부터 1로 시작하려면 본문 시작에 \`page_number_reset:true page_number_start:1\`을 둔다. 범위 시작에서 한 번만 재설정된다.`,
      vi: `Chừa đủ lề trên và dưới. Đặt nội dung đầu và chân trang cách xa số trang. Dùng \`{page}\` cho số trang hiện tại và \`{total}\` cho tổng số trang. Để ẩn số trên bìa nhưng vẫn tính trang, đặt \`page_number_visible:false\`.`,
    },
    keywords: ["ヘッダー", "フッター", "ページ番号", "header", "footer", "page", "total", "numbering", "页码", "쪽번호"],
    related: ["param.page_header", "param.page_footer", "param.page_number", "param.page_number_reset"],
    examples: [
      {
        code: `<!-- kmark page(
  margin:20mm
  header:true(left:"Studio B" font(size:10pt color:#666))
  footer:true(left:"Field notes")
  number:bottom-right(format:"{page} / {total}")
) -->
# Day 1

<!-- --- -->

# Day 2`,
        result: {
          ja: "用紙左上に Studio B、左下に Field notes、右下に 1 / 2、2 / 2。",
          en: "Paper view puts Studio B at top left, Field notes at bottom left and 1 / 2 or 2 / 2 at bottom right.",
          zh: "纸张左上显示 Studio B，左下显示 Field notes，右下依次显示 1 / 2 和 2 / 2。",
          ko: "용지 왼쪽 위에 Studio B, 왼쪽 아래에 Field notes, 오른쪽 아래에 1 / 2와 2 / 2가 표시된다.",
          vi: "Studio B nằm trên trái, Field notes dưới trái và 1 / 2 hoặc 2 / 2 dưới phải.",
        },
      },
    ],
  },
  {
    id: "paper.toc",
    parent: "paper",
    title: { ja: "目次と見出し番号を生成する", en: "Generate a contents list and heading numbers", zh: "生成目录和标题编号", ko: "목차와 제목 번호 생성", vi: "Tạo mục lục và đánh số tiêu đề" },
    body: {
      ja: `\`toc:true\` の行を対象見出しの前に置く。\`toc_min_depth\` から \`toc_depth\` までが対象。タイトルを消すには \`toc_title:""\`、リンクを外すには \`toc_links:false\`。用紙表示では自動改ページ後のページ番号が入る。

本文側の見出し番号は \`heading_number:true\`。目次リスト自体の連番は \`toc_ordered\` で別に選べる。`,
      en: `Put \`toc:true\` before the headings to include. Use \`toc_min_depth\` and \`toc_depth\` to limit the levels. Hide the title with \`toc_title:""\` or turn off links with \`toc_links:false\`. Paper view adds page numbers after pagination.

Enable \`heading_number:true\` for numbers on headings. \`toc_ordered\` separately numbers the list itself.`,
      zh: `把 \`toc:true\` 放在要收录的标题之前。用 \`toc_min_depth\` 和 \`toc_depth\` 限定级别。\`toc_title:""\` 隐藏目录标题，\`toc_links:false\` 关闭链接。纸张视图中按自动分页后的结果显示页码。

正文标题用 \`heading_number:true\` 编号。目录列表自身的编号由 \`toc_ordered\` 单独控制。`,
      ko: `포함할 제목 앞에 \`toc:true\`를 둔다. \`toc_min_depth\`와 \`toc_depth\`로 제목 수준을 제한한다. \`toc_title:""\`는 목차 제목을 숨기고 \`toc_links:false\`는 링크를 끈다. 용지 보기에서는 자동으로 페이지를 나눈 결과에 맞춰 번호를 표시한다.

본문 제목 번호는 \`heading_number:true\`로 켠다. 목차 목록 자체의 번호는 \`toc_ordered\`로 별도 지정한다.`,
      vi: `Đặt \`toc:true\` trước các tiêu đề cần đưa vào mục lục. Dùng \`toc_min_depth\` và \`toc_depth\` để giới hạn cấp. Bật \`heading_number:true\` để đánh số theo cấp. Chọn một mục để chuyển tới tiêu đề tương ứng.`,
    },
    keywords: ["目次", "見出し", "番号", "contents", "TOC", "headings", "目录", "목차"],
    related: ["param.toc", "param.toc_depth", "param.heading_number", "writing.links"],
    examples: [
      {
        code: `# Studio handbook

<!-- kmark toc:true toc_title:"Contents" toc_depth:2 toc_links:true -->

<!-- kmark { heading_number:true heading_number_depth:2 -->
# Setup

## Lighting

### Filter sizes

# Capture
<!-- kmark } -->`,
        result: {
          ja: "目次は Setup、Lighting、Capture。目次より前の表題と第3階層は含まれない。",
          en: "The contents list includes Setup, Lighting and Capture. It skips the earlier title and the third-level heading.",
          zh: "目录包括 Setup、Lighting、Capture，排除前面的文档标题和三级标题。",
          ko: "목차에 Setup, Lighting, Capture가 표시된다. 앞의 문서 제목과 3단계 제목은 빠진다.",
          vi: "Mục lục gồm Setup, Lighting và Capture. Tiêu đề trước mục lục và tiêu đề cấp ba được bỏ qua.",
        },
      },
    ],
  },
  {
    id: "paper.print",
    parent: "paper",
    title: { ja: "印刷前に改ページを確認する", en: "Check page breaks and print", zh: "检查分页并打印", ko: "페이지 나누기 확인 및 인쇄", vi: "Kiểm tra ngắt trang và in" },
    body: {
      ja: `1. **用紙** でサイズ・向き・余白を確認する。長い本文や表は自動的に次のページへ続く。大きな図には \`width:page_fit_contain\`、表には \`table_fit\` の設定を試す。
2. 図・数式・3Dの読込を待つ。動画は静止画を確認する。固定したい位置だけ明示改ページを入れる。
3. 印刷には現在の表示形式を使う。\`Ctrl+P\` で印刷を開き、用紙サイズ、倍率、背景、余白の重複を確認する。印刷先にPDF保存がある環境なら選択して配布用に保存できる。`,
      en: `1. Check size, direction and margins in **Paper** view. Long paragraphs and tables flow onto continuation pages. Try \`width:page_fit_contain\` for large diagrams and the \`table_fit\` settings for tables.
2. Wait for diagrams, equations and models to load. Check video posters. Insert explicit breaks where a page must start.
3. Printing uses the current view mode. Press \`Ctrl+P\`. Check paper size, scale, backgrounds and any extra printer margins. To create a PDF, choose a PDF destination if your print dialog offers one.`,
      zh: `1. 在纸张视图中检查大小、方向和边距。长段落和表格会自动延续到下一页。大图可试用 \`width:page_fit_contain\`，表格可调整 \`table_fit\`。
2. 等待图表、公式和模型载入，确认视频封面。只在需要固定起始位置的地方插入显式分页。
3. 打印沿用当前视图。按 \`Ctrl+P\`，检查纸张大小、缩放、背景及打印机附加边距。若打印对话框提供 PDF 目标，可选择它保存。`,
      ko: `1. 용지 보기에서 크기, 방향, 여백을 확인한다. 긴 단락과 표는 자동으로 다음 페이지에 이어진다. 큰 그림에는 \`width:page_fit_contain\`, 표에는 \`table_fit\` 설정을 시도한다.
2. 다이어그램, 수식, 모델이 로드될 때까지 기다린다. 동영상 포스터를 확인한다. 페이지를 반드시 시작해야 하는 곳만 직접 나눈다.
3. 현재 보기 방식으로 인쇄된다. \`Ctrl+P\`를 눌러 용지 크기, 배율, 배경과 프린터의 추가 여백을 확인한다. 인쇄 창에 PDF 저장이 있으면 선택해 배포본을 저장한다.`,
      vi: `1. Kiểm tra khổ giấy, hướng và lề trong chế độ **Giấy**. Xem chỗ ngắt trong đoạn dài và bảng.
2. Chờ ảnh, phông chữ, sơ đồ và mô hình tải xong.
3. Chọn **Tệp → In**. Đối chiếu khổ giấy và tỷ lệ trong hộp thoại in trước khi in hoặc lưu PDF.`,
    },
    keywords: ["PDF", "印刷", "print", "export", "分页", "打印", "인쇄"],
    related: ["paper", "paper.scope", "param.table_fit", "paper.portable"],
  },
  {
    id: "paper.presenter",
    parent: "paper",
    title: { ja: "プレゼンター画面で発表する", en: "Present with Presenter view", zh: "使用演讲者视图放映", ko: "발표자 보기로 발표하기", vi: "Trình chiếu bằng Chế độ xem của diễn giả" },
    body: {
      ja: `1. **プレビュー操作** → **プレゼンター画面を開く** を選ぶ。手元の **スライド一覧** で開始ページを選ぶ。自動改ページも含め、用紙1枚がスライド1枚になる。
2. **プレゼン開始**（\`F5\`）で観客用のサブウィンドウが新しく開く。画面共有にはこの窓だけを指定する。デスクトップ版では **投影先** を選べる。複数画面なら別画面に全画面で投影し、\`F11\` で全画面を切り替える。ブラウザ版では新しい窓を手動で移し、移した窓で \`F\` を押す。
3. 一覧で選ぶか、\`←\`・\`↑\`・\`Page Up\` で前へ、\`→\`・\`↓\`・\`Page Down\` で次へ進む。\`Home\` は先頭、\`End\` は末尾。**プレゼン終了**（\`Esc\`）で投影を終える。

**本文の変更は保存前でも観客に見える。** ページが増減すると、表示していた本文の位置に合わせて投影ページが変わる。通常の[サブウィンドウ](#paper.subwindow)は独立して動く。

## 手元の配置と時間

- **スライド一覧**、**現在スライド**、**カウンター**、**コメント** のタブをドラッグする。パネルの辺で分割、中央でタブ化、境界線で大きさを調整する。ドラッグ中の \`Esc\` で取り消す。閉じたパネルは **表示** から戻せる。**配置を初期化** で最初の配置に戻る。次に開く窓は保存した設定を引き継ぐ。
- 各パネルを右クリックして、一覧の並べ方やサムネイルの大きさ、現在のスライドの表示倍率、計測方法を変える。
- **カウントアップ** または **カウントダウン**（初期値10分）を選ぶ。投影後に初めて手動で別のページへ移ると計測が始まる。表紙から計測するには手動で開始する。一時停止、再開、リセットができる。投影終了で一時停止する。

## 発表用のコメントを読む

**コメント** には、原稿の \`<!-- ここでデモを開始 -->\` のようなメモが手元だけに表示される。以前の配置を使っている場合は **表示** → **コメント** で開く。編集は原稿側で行う。kMark設定、改ページ、コードや数式内の例は対象外。

独立したコメントは次の本文の先頭ページ、行内のコメントはその段落の先頭ページに出る。手動改ページの直前と文末では直前の最終ページに出る。

## スライドの一部を指す・拡大する

**現在スライド** で操作すると、レーザーと拡大範囲が観客用の窓にも反映される。

- 左ボタンで動画・3D・リンクを操作する。中ボタンを押しながら動かすとレーザーで指せる。
- 右ボタンで範囲をドラッグして離すと、そこが中央に拡大され、周りが暗くなる。拡大中もレーザーは使える。ページを送る前に右クリックか \`Esc\` で元に戻す。戻り方の案内は手元だけに出る。
- 拡大中に **範囲選択** のボタン（初期は右）でドラッグすると、中央の枠と倍率を保ったまま用紙がドラッグ方向に動く。投影先でも同じように動き、ボタンを離した位置で止まる。
- 拡大していないときに右クリックし、**ズーム・ハイライト設定…** で暗さ、周囲の見える割合と形状を変える。**ズーム時間** は拡大・復帰ともに初期450ms。0msで即時に切り替わる。
- **OSの視覚効果軽減設定に従う** は初期オフ。オンにすると、OSで視覚効果の軽減が有効なときはズーム時間にかかわらず即時に切り替わる。
- **レーザーポインター設定…** で色、直径、押している間だけ点灯するか押すたびに切り替えるかを選ぶ。
- **マウス操作設定…** で操作を入れ替える。右ボタンの割り当てを変えた場合は \`Shift\`＋右クリックで設定を開く。拡大中は \`Shift\` を押しながら右ボタンを使うと割り当てた操作になる。
- 通常操作を中・右ボタンに変えた場合、動画をクリックすると再生・一時停止、ドラッグすると再生位置の変更ができる。\`Shift\` を押しながら左ボタンで動画の標準コントロールも操作できる。

## 動画・3Dモデル・外部リンク

- 現在のスライドで動画の再生位置・速度・音量や3Dモデルの視点を変えると、投影先にも反映される。動画の音声は投影先から出る。自動再生が制限された場合は投影先のウィンドウをクリックする。
- 外部リンクは両方の窓で同じURLを開く。リンク先の操作は各窓で独立する。ブラウザ版では埋め込みを禁止するサイトは表示できない。手元で \`Esc\` を押すと両方のリンクを閉じる。`,
      en: `1. Choose **Preview actions** → **Open Presenter view**. Choose a starting page in **Slides**. Each sheet in paper view counts as one slide, including pages created by automatic breaks.
2. Choose **Start presentation** (\`F5\`). Share only the new audience window. On desktop, choose a **Display**. With multiple displays, the presentation opens full screen on another display. Press \`F11\` to toggle full screen. In the web app, move the audience window yourself and press \`F\` in that window.
3. Select a slide or use \`←\`, \`↑\` or \`Page Up\` to go back and \`→\`, \`↓\` or \`Page Down\` to advance. Use \`Home\` and \`End\` for the first and last slides. Choose **End presentation** (\`Esc\`) to finish.

**The audience sees changes to slide content before you save.** If the page count changes, the presentation follows the text you were showing. A regular [preview window](#paper.subwindow) works independently.

## Layout and timing

- Drag the **Slides**, **Current slide**, **Timer** or **Comments** tab to the edge of a panel to split it or to the center to group the tabs. Drag a divider to resize. Press \`Esc\` to cancel a drag. Restore hidden panels under **Show** or choose **Reset layout**. New presenter windows inherit your settings.
- Right-click a panel to change the slide list layout, thumbnail size, page fit or timer settings.
- Choose **Count up** or **Count down**. The default countdown is 10 minutes. The timer starts the first time you change slides manually during the presentation. To time the opening slide, start it manually. You can pause, resume or reset it. Ending the presentation pauses the timer.

## Read private comments

In the source, write a note such as \`<!-- Start the demo here -->\`. Only the presenter sees it in **Comments**. If you kept an older layout, choose **Show** → **Comments**. Edit notes in the source. kMark settings, page breaks and examples in code or math are excluded.

A standalone note appears where the next block starts. An inline note appears on the first page of its paragraph. A note just before a manual break or at the end of the document appears on the preceding page.

## Point to or zoom in on a detail

The audience sees your pointer and zoom as you work on **Current slide**.

- Use the left button for video, 3D and links. Hold the middle button and move the mouse to point with the laser.
- Drag with the right button and release to center and enlarge the selection and dim the rest. You can still use the laser. Right-click or press \`Esc\` to return before changing slides. Only you see the return hint.
- While zoomed in, drag with the **Select area** button (right by default). The page follows the drag in both windows and stays where you release it. The centered frame and zoom level stay fixed.
- Right-click at normal zoom. In **Zoom and highlight settings…**, adjust dimming, visible margin and shape. **Zoom duration** defaults to 450 ms for both zooming in and returning. Set it to 0 ms for instant changes.
- **Follow the system’s reduced motion setting** is off by default. Turn it on to skip both animations when reduced motion is enabled on your device.
- In **Laser pointer settings…**, choose a color and diameter, then choose whether to hold the button or toggle the laser with each press.
- Use **Mouse button settings…** to swap actions. If you reassign the right button, hold \`Shift\` and right-click to open settings. While zoomed in, hold \`Shift\` to use the reassigned right-button action.
- If normal interaction uses the middle or right button, click a video with that button to play or pause, or drag to seek. Hold \`Shift\` to use the left button on the video’s own controls.

## Video, 3D models and links

- Control video playback, speed and volume or change the 3D view on the current slide. The audience window follows these changes and plays the video audio. If autoplay is blocked, click the audience window.
- External links open the same URL in both windows. Scrolling and navigation work independently in each window. Some sites block embedding in the web app. Press \`Esc\` in Presenter view to close both overlays.`,
      zh: `1. 选择 **预览操作** → **打开演讲者视图**，在 **幻灯片列表** 中选择起始页。纸张视图中的每一页都是一张幻灯片，包括自动分页生成的页面。
2. 选择 **开始演示**（\`F5\`），只共享新打开的观众窗口。桌面版可选择 **投影显示器**。有多台显示器时，会在另一台显示器上全屏放映。按 \`F11\` 切换全屏。网页版需手动移动观众窗口，并在该窗口按 \`F\`。
3. 从列表选择幻灯片，或按 \`←\`、\`↑\`、\`Page Up\` 返回上一页，按 \`→\`、\`↓\`、\`Page Down\` 前进一页。\`Home\` 和 \`End\` 分别跳到首页和末页。选择 **结束演示**（\`Esc\`）停止放映。

**观众也能看到尚未保存的正文修改。** 页数变化时，放映会跟随刚才显示的正文。普通[预览窗口](#paper.subwindow)独立运行。

## 布局和计时

- 将 **幻灯片列表**、**当前幻灯片**、**计时器** 或 **注释** 的标签拖到面板边缘可拆分面板，拖到中央可合并为标签组。拖动分隔线调整大小。拖动时按 \`Esc\` 取消。通过 **显示** 恢复已关闭的面板，或选择 **重置布局**。新窗口会沿用保存的设置。
- 右键点击相应面板可调整列表的排列方式、缩略图大小、当前幻灯片的缩放方式或计时设置。
- 选择 **正计时** 或 **倒计时**，倒计时默认为 10 分钟。放映后首次手动换页时开始计时。若要从封面开始计时，可手动启动。支持暂停、继续和重置。演示结束时暂停计时。

## 查看演讲注释

在原稿中写入 \`<!-- 在这里开始演示 -->\`，只有演讲者能在 **注释** 面板看到这条提示。沿用旧布局时，可选择 **显示** → **注释** 打开面板。请在原稿中编辑注释。kMark 设置、分页符和代码或公式中的示例不会显示。

独立注释显示在下一段正文的起始页，行内注释显示在所在段落的首页。紧靠手动分页符之前或文档末尾的注释显示在前一段正文的最后一页。

## 指示或放大局部

在 **当前幻灯片** 上操作时，观众窗口会同步显示激光笔和放大区域。

- 用左键操作视频、三维模型和链接。按住中键移动鼠标即可使用激光笔。
- 按住右键拖出选区，松开后选区居中放大，周围变暗。放大时仍可使用激光笔。换页前，右键单击或按 \`Esc\` 恢复。返回提示仅演讲者可见。
- 放大后，按住分配给 **选择区域** 的按键（默认为右键）拖动。居中的选框和倍率保持不变，两个窗口中的页面随拖动方向同步移动，松手后停在当前位置。
- 在原始视图中单击右键。通过 **缩放和高亮设置…** 调节暗度、周围可见比例及选区形状。**缩放时长** 默认为 450 毫秒，同时适用于放大和还原。设为 0 毫秒可立即切换。
- **遵循系统的减少动态效果设置** 默认关闭。勾选此项后，如果系统已启用减少动态效果，放大和还原都会跳过动画。
- 在 **激光笔设置…** 中选择颜色、直径以及按住开启或按下切换的方式。
- 在 **鼠标按键设置…** 中交换按键功能。更改右键功能后，按住 \`Shift\` 单击右键打开设置。放大时，按住 \`Shift\` 使用右键新分配的功能。
- 如果将常规交互改为中键或右键，单击该键可播放或暂停视频，按住拖动可调整进度。按住 \`Shift\` 可用左键操作视频自带的控件。

## 视频、三维模型和外部链接

- 在当前幻灯片中调整视频播放进度、速度、音量或三维模型视角，观众窗口会同步更新。视频声音从观众窗口播放。如果浏览器阻止自动播放，请点击观众窗口。
- 外部链接会在两个窗口打开同一网址。网页内的操作各自独立。网页版无法显示禁止嵌入的网站。在演讲者视图按 \`Esc\` 关闭两边的网页。`,
      ko: `1. **미리보기 작업** → **발표자 보기 열기**를 선택하고 **슬라이드 목록**에서 시작 페이지를 선택한다. 자동으로 나뉜 페이지를 포함해 용지 보기의 한 페이지가 슬라이드 한 장이 된다.
2. **발표 시작**(\`F5\`)을 누르고 새로 열린 청중용 창만 공유한다. 데스크톱에서는 **출력 화면**을 선택할 수 있다. 모니터가 여러 대면 다른 모니터에 전체 화면으로 표시된다. \`F11\`로 전체 화면을 전환한다. 웹 버전에서는 청중용 창을 직접 옮긴 후 그 창에서 \`F\`를 누른다.
3. 목록에서 선택하거나 \`←\`, \`↑\`, \`Page Up\`으로 이전 장, \`→\`, \`↓\`, \`Page Down\`으로 다음 장으로 이동한다. \`Home\`은 첫 장, \`End\`는 마지막 장으로 이동한다. **발표 종료**(\`Esc\`)로 마친다.

**본문을 수정하면 저장하기 전에도 청중에게 보인다.** 페이지 수가 바뀌면 표시하던 본문 위치를 따라간다. 일반 [미리보기 창](#paper.subwindow)은 독립적으로 작동한다.

## 배치와 시간

- **슬라이드 목록**, **현재 슬라이드**, **타이머**, **주석** 탭을 패널 가장자리로 끌어 분할하거나 중앙으로 끌어 탭으로 묶는다. 구분선을 끌어 크기를 조절한다. 끄는 동안 \`Esc\`로 취소한다. 닫은 패널은 **표시**에서 복원한다. **배치 초기화**로 처음 배치로 돌아간다. 새 창에는 저장한 설정이 적용된다.
- 각 패널을 오른쪽 클릭해 목록 배치, 썸네일 크기, 현재 슬라이드의 화면 맞춤 방식과 타이머 설정을 바꾼다.
- **경과 시간**과 **카운트다운** 중 하나를 선택한다. 카운트다운의 기본값은 10분이다. 발표 시작 후 처음으로 직접 슬라이드를 바꿀 때 측정이 시작된다. 표지부터 측정하려면 직접 시작한다. 일시 정지, 재개, 초기화가 가능하며 발표 종료 시 일시 정지된다.

## 발표자 주석 읽기

원문에 \`<!-- 여기서 시연 시작 -->\`과 같이 메모를 적으면 발표자만 **주석** 패널에서 볼 수 있다. 기존 배치를 유지했다면 **표시** → **주석**에서 연다. 수정은 원문에서 한다. kMark 설정, 페이지 나누기, 코드와 수식 안의 예시는 제외된다.

독립된 주석은 다음 본문이 시작되는 페이지에, 문장 안의 주석은 해당 문단의 첫 페이지에 표시된다. 수동 페이지 나누기 직전과 문서 끝의 주석은 앞 본문의 마지막 페이지에 표시된다.

## 가리키기와 부분 확대

**현재 슬라이드**에서 조작하면 청중용 창에도 포인터와 확대 영역이 표시된다.

- 왼쪽 버튼으로 동영상, 3D, 링크를 조작한다. 가운데 버튼을 누른 채 마우스를 움직이면 레이저로 가리킬 수 있다.
- 오른쪽 버튼으로 드래그한 후 놓으면 선택한 영역이 화면 가운데에 확대되고 주변이 어두워진다. 확대 중에도 레이저를 사용할 수 있다. 페이지를 넘기기 전에 오른쪽 클릭이나 \`Esc\`로 돌아간다. 복귀 안내는 발표자만 볼 수 있다.
- 확대 중에 **영역 선택**에 지정한 버튼(기본값은 오른쪽)으로 드래그하면 중앙의 강조 테두리와 배율은 그대로 유지된다. 두 창의 용지가 드래그 방향으로 함께 움직이고 버튼을 놓은 위치에 멈춘다.
- 확대하지 않은 상태에서 오른쪽 클릭한다. **확대 및 강조 설정…**에서 주변 어둡기, 주변 표시 비율과 모양을 정한다. **확대 시간**은 확대와 복귀 모두 기본 450ms다. 0ms로 설정하면 즉시 전환된다.
- **시스템의 동작 줄이기 설정 따르기**는 기본적으로 꺼져 있다. 이 옵션을 켜면 시스템에서 동작 줄이기를 사용 중일 때 확대와 복귀 애니메이션을 생략한다.
- **레이저 포인터 설정…**에서 색, 지름, 누르고 있는 동안만 켤지 누를 때마다 전환할지 선택한다.
- **마우스 버튼 설정…**에서 기능을 바꾼다. 오른쪽 버튼을 재지정했다면 \`Shift\`를 누르고 오른쪽 클릭해 설정을 연다. 확대 중에는 \`Shift\`와 오른쪽 버튼을 함께 눌러 지정한 기능을 사용한다.
- 일반 상호 작용을 가운데 또는 오른쪽 버튼으로 바꿨다면 해당 버튼으로 동영상을 클릭해 재생하거나 일시 정지하고 드래그해 재생 위치를 바꾼다. \`Shift\`를 누른 채 왼쪽 버튼으로 동영상 기본 컨트롤을 조작할 수도 있다.

## 동영상, 3D 모델과 외부 링크

- 현재 슬라이드에서 동영상의 재생 위치, 속도, 음량이나 3D 모델 시점을 바꾸면 청중용 창에도 반영된다. 동영상 소리는 청중용 창에서 나온다. 자동 재생이 차단되면 청중용 창을 클릭한다.
- 외부 링크는 두 창에서 같은 주소로 열린다. 웹사이트 안의 조작은 서로 독립적이다. 웹 버전에서는 삽입을 차단한 사이트를 표시할 수 없다. 발표자 보기에서 \`Esc\`를 누르면 두 창의 링크가 닫힌다.`,
      vi: `1. Chọn **Thao tác xem trước** → **Mở chế độ xem của diễn giả**. Chọn trang đầu tiên cần trình bày trong **Danh sách trang chiếu**. Mỗi trang giấy là một trang chiếu, kể cả các trang được ngắt tự động.
2. Chọn **Bắt đầu trình chiếu** (\`F5\`). Chỉ chia sẻ cửa sổ mới dành cho khán giả. Bản máy tính cho phép chọn **Màn hình trình chiếu**. Nếu có nhiều màn hình, cửa sổ sẽ mở toàn màn hình trên màn hình khác. Nhấn \`F11\` để bật hoặc tắt chế độ toàn màn hình. Với bản web, tự di chuyển cửa sổ cho khán giả rồi nhấn \`F\` trong cửa sổ đó.
3. Chọn trang trong danh sách hoặc dùng \`←\`, \`↑\`, \`Page Up\` để lùi và \`→\`, \`↓\`, \`Page Down\` để tiến. Dùng \`Home\` và \`End\` để đến trang đầu và trang cuối. Chọn **Kết thúc trình chiếu** (\`Esc\`) để dừng.

**Khán giả thấy các thay đổi trên trang chiếu trước khi bạn lưu.** Khi số trang thay đổi, bản trình chiếu bám theo đoạn văn đang hiển thị. [Cửa sổ xem trước](#paper.subwindow) thông thường hoạt động độc lập.

## Bố cục và thời gian

- Kéo thẻ **Danh sách trang chiếu**, **Trang chiếu hiện tại**, **Bộ đếm giờ** hoặc **Chú thích** đến cạnh một bảng để chia vùng hoặc vào giữa để nhóm các thẻ. Kéo đường phân cách để đổi kích thước. Nhấn \`Esc\` khi đang kéo để hủy. Mở lại bảng đã đóng trong **Hiện** hoặc chọn **Đặt lại bố cục**. Cửa sổ mới dùng các thiết lập đã lưu.
- Nhấp chuột phải vào từng bảng để đổi bố cục danh sách, kích thước ảnh thu nhỏ, cách hiển thị trang hiện tại hoặc thiết lập bộ đếm.
- Chọn **Đếm lên** hoặc **Đếm ngược**. Thời gian đếm ngược mặc định là 10 phút. Bộ đếm bắt đầu khi bạn tự chuyển trang lần đầu trong buổi trình chiếu. Để tính cả thời gian ở trang bìa, hãy khởi động thủ công. Bạn có thể tạm dừng, tiếp tục hoặc đặt lại. Khi kết thúc trình chiếu, bộ đếm tạm dừng.

## Đọc chú thích riêng khi trình bày

Viết ghi chú như \`<!-- Bắt đầu minh họa ở đây -->\` trong văn bản nguồn. Chỉ người trình bày thấy ghi chú trong bảng **Chú thích**. Nếu đang dùng bố cục cũ, chọn **Hiện** → **Chú thích** để mở bảng. Sửa ghi chú trong văn bản nguồn. Bảng này bỏ qua thiết lập kMark, dấu ngắt trang và các ví dụ trong mã hoặc công thức.

Chú thích đứng riêng xuất hiện trên trang bắt đầu phần nội dung tiếp theo. Chú thích trong dòng xuất hiện trên trang đầu của đoạn đó. Chú thích ngay trước dấu ngắt trang thủ công hoặc ở cuối tài liệu xuất hiện trên trang cuối của phần trước.

## Trỏ hoặc phóng to một vùng

Khán giả thấy con trỏ và vùng phóng to khi bạn thao tác trên **Trang chiếu hiện tại**.

- Dùng nút trái để điều khiển video, mô hình 3D và mở liên kết. Giữ nút giữa và di chuột để trỏ bằng laser.
- Kéo bằng nút phải rồi thả để phóng to vùng chọn ở giữa màn hình và làm tối vùng xung quanh. Bạn vẫn dùng được laser. Nhấp chuột phải hoặc nhấn \`Esc\` để trở lại trước khi chuyển trang. Chỉ người trình bày thấy hướng dẫn trở lại.
- Khi đang phóng to, kéo bằng nút gán cho **Chọn vùng** (mặc định là nút phải). Trang trong cả hai cửa sổ di chuyển theo hướng kéo và dừng tại vị trí thả nút. Khung ở giữa và mức phóng to không đổi.
- Khi chưa phóng to, nhấp chuột phải. Trong **Cài đặt thu phóng và tô sáng…**, chỉnh độ tối, tỷ lệ vùng xung quanh và hình dạng. **Thời gian thu phóng** mặc định là 450 ms cho cả lúc phóng to và trở về. Đặt 0 ms để chuyển ngay.
- **Theo cài đặt giảm chuyển động của hệ thống** mặc định tắt. Bật tùy chọn này để bỏ qua cả hai hiệu ứng khi hệ thống bật chế độ giảm chuyển động.
- Trong **Cài đặt con trỏ laser…**, chọn màu, đường kính và cách bật bằng cách nhấn giữ hoặc nhấn từng lần.
- Chọn **Cài đặt nút chuột…** để hoán đổi chức năng. Khi đã đổi chức năng nút phải, giữ \`Shift\` và nhấp chuột phải để mở cài đặt. Khi đang phóng to, giữ \`Shift\` để dùng chức năng đã gán cho nút phải.
- Nếu gán thao tác thông thường cho nút giữa hoặc nút phải, hãy dùng nút đó để nhấp vào video khi muốn phát hoặc tạm dừng, kéo để tua. Giữ \`Shift\` để dùng nút trái trên thanh điều khiển của video.

## Video, mô hình 3D và liên kết ngoài

- Điều chỉnh vị trí phát, tốc độ, âm lượng video hoặc góc nhìn 3D trên trang hiện tại. Cửa sổ cho khán giả cập nhật theo và phát âm thanh của video. Nếu trình duyệt chặn tự động phát, hãy nhấp vào cửa sổ đó.
- Liên kết ngoài mở cùng một địa chỉ trong cả hai cửa sổ. Thao tác bên trong trang web độc lập ở mỗi cửa sổ. Bản web không hiển thị được các trang cấm nhúng. Nhấn \`Esc\` trong cửa sổ diễn giả để đóng liên kết ở cả hai bên.`,
    },
    keywords: ["プレゼンター", "発表者", "投影", "スライドショー", "タイマー", "コメント", "ズーム", "ハイライト", "レーザーポインター", "マウス操作", "presenter", "presentation", "countdown", "comments", "zoom", "laser", "注释", "激光笔", "주석", "레이저", "chú thích", "F5", "F11", "演示", "발표", "trình chiếu"],
    related: ["recipes.slides", "paper.subwindow", "media.video", "media.models", "shortcuts"],
  },
  {
    id: "paper.subwindow",
    parent: "paper",
    title: { ja: "別画面で発表する", en: "Present in a separate window", zh: "在独立窗口演示", ko: "별도 창으로 발표하기", vi: "Trình chiếu trong cửa sổ riêng" },
    body: {
      ja: `用紙表示にして \`F2\` に続けて \`W\` を押し、サブウィンドウを発表用の画面に移す。右クリックで **AUTO** または表示元の文書を選び、**Fit All** で1枚を収める。

サブウィンドウ内では \`F\` で全画面、右・下で次、左・上で前へ移動する。メニューでページ遷移とサブウィンドウ内ブラウザのフェード時間をミリ秒単位で別々に設定できる。`,
      en: `In paper view, press \`F2\` then \`W\` and move the new window to the presentation display. Right-click to choose **AUTO** or a particular source document. Choose **Fit All** to show a whole page.

In that window, \`F\` toggles fullscreen. Right or Down advances. Left or Up goes back. The menu has separate fade durations in milliseconds for page transitions and the browser inside the window.`,
      zh: `进入纸张视图，依次按 \`F2\` 和 \`W\`，将新窗口移到演示屏幕。右键选择 **AUTO** 或指定源文档。用 **Fit All** 显示整页。

在该窗口中按 \`F\` 切换全屏，向右或向下翻到下一页，向左或向上返回。可在菜单中分别设置翻页和窗口内浏览器的淡入淡出时长，单位为毫秒。`,
      ko: `용지 보기에서 \`F2\` 다음 \`W\`를 누르고 새 창을 발표 화면으로 옮긴다. 오른쪽 클릭으로 **AUTO** 또는 특정 원본 문서를 선택한다. **Fit All**로 한 페이지 전체를 표시한다.

이 창에서 \`F\`로 전체 화면을 전환한다. 오른쪽이나 아래쪽은 다음 페이지, 왼쪽이나 위쪽은 이전 페이지다. 메뉴에서 페이지 전환과 창 안 브라우저의 페이드 시간을 각각 밀리초 단위로 지정한다.`,
      vi: `Trong chế độ giấy, nhấn \`F2\` rồi \`W\`. Di chuyển cửa sổ mới sang màn hình trình chiếu. Kiểm tra trang đầu, phóng vừa trang và chuyển toàn màn hình. Dùng phím chuyển trang để trình bày.`,
    },
    keywords: ["サブウィンドウ", "発表", "全画面", "投影", "fullscreen", "subwindow", "slides", "演示", "발표"],
    related: ["paper.presenter", "recipes.slides", "paper", "shortcuts"],
  },
];
