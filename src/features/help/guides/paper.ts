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
    related: ["paper.scope", "paper.headers", "paper.toc", "paper.print", "paper.subwindow", "paper.portable"],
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

- **文書全体**　途中の同じ項目も更新する。向きだけを変えたときは各区間の余白を保つ。
- **明示改ページ区間**　独立した行の \`<!-- --- -->\` が境界。自動改ページが増えても範囲は変わらない。
- **選択ブロック**　一部だけを選んでも段落・表・図の全体を含む。レイアウトやページ番号リセットの片側だけを含む場合は境界で選択を分ける。`,
      en: `The default scope follows the current paper settings, or the whole document if none exist. In source, a standalone paper directive applies from that point onward. A range limits it to the enclosed content.

- **Entire document** updates the same property throughout. Changing orientation preserves section margins.
- **Between manual page breaks** uses \`<!-- --- -->\` on its own line as the boundary. Automatic page breaks do not change that scope.
- **Selected blocks** includes whole paragraphs, tables and diagrams even when partly selected. If only one end of a layout or numbering reset is selected, split the selection at that boundary.`,
      zh: `默认范围为光标处生效的纸张设置区间。若无设置，则为全文。直接书写时，独立指令从当前位置起生效，范围指令仅作用于包围部分。

- **整篇文档** 会更新各处同一属性。仅修改纸张方向会保留各区间的边距。
- **手动分页符之间** 以独占一行的 \`<!-- --- -->\` 为边界，自动分页不会改变范围。
- **选中的块** 包括部分选中的完整段落、表格或图表。若只选中布局或页码重置范围的一端，请在边界处分开操作。`,
      ko: `기본 범위는 커서 위치에 적용 중인 용지 설정 구간이며 설정이 없으면 문서 전체다. 직접 입력한 단독 용지 지정은 그 위치부터, 범위 지정은 감싼 내용에만 적용된다.

- **문서 전체**는 중간의 같은 속성도 갱신한다. 방향만 바꾸면 구간별 여백은 유지된다.
- **수동 페이지 나누기 사이**은 단독 줄의 \`<!-- --- -->\`가 경계다. 자동 페이지 나누기는 범위에 영향을 주지 않는다.
- **선택한 블록**은 일부만 선택해도 단락, 표, 다이어그램 전체를 포함한다. 배치 또는 번호 재시작 범위의 한쪽 끝만 선택했다면 경계에서 선택을 나눈다.`,
      vi: `Mặc định dùng vùng thiết lập giấy hiện tại hoặc toàn tài liệu nếu chưa có thiết lập. Bao quanh phần cần đổi khổ hoặc hướng giấy bằng một phạm vi. Dùng \`<!-- --- -->\` trên dòng riêng để ngắt trang thủ công. Kiểm tra trang trước và sau chỗ thay đổi.`,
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
    related: ["recipes.slides", "paper", "shortcuts"],
  },
];
