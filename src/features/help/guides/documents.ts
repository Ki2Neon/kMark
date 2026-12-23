import type { HelpTopic } from "../types.ts";

export const documentsTopics: readonly HelpTopic[] = [
  {
    id: "start.templates",
    parent: "start",
    title: { ja: "テンプレートで文書を作る", en: "Create documents from templates", zh: "使用模板创建文档", ko: "템플릿으로 문서 만들기", vi: "Tạo tài liệu từ mẫu" },
    body: {
      ja: `1. サイドメニューの **ライブラリ** から **テンプレート** を開く。
2. **見本** のスライド8種・印刷物28種を「A3 横」「16:9 営業」「ポスター」などで検索する。一覧に用紙のサイズ・向き・枚数が表示される。プレビューは編集画面の表示形式で始まる。**通常** と **用紙** の切替はライブラリを閉じるまで全タブで共通。**Markdown** で原文を確認できる。用紙表示では下の矢印でページを移動し、**幅に合わせる** で細部を確認する。自分で登録した文書は **ユーザーテンプレート** から選ぶ。
3. 別の文書として開くには **新規作成**、編集中の文書に追加するには **挿入** を選ぶ。見本の見出しや強調は Markdown で編集できる。見本の用紙設定は挿入した範囲だけに効く。

## 自分のテンプレートを作る
再利用したい文書を開き、**現在の文書から追加** を選ぶ。元の書式を残すには **複製** を使う。登録した項目には **名称変更**、**現在の文書で上書き**、**削除** が使える。上書き前に置き換える項目の名前を確認する。

## ZIPで移す
移したい項目にチェックを付け、**選択をZIPに書き出す** を選ぶ。チェックがなければ **すべてをZIPに書き出す** が表示される。移行先で **ZIPを読み込む** を選ぶ。同名の項目は \`議事録 (2)\` のように連番で追加される。

文書のフォルダー以下にある素材は \`images/logo.png\` のような相対パスで参照すると一緒に保存される。素材の保存先を求められたら文書と同じフォルダーを選ぶ。素材を用意せずに配置を確認するには [ダミー](#media.samples) を使う。`,
      en: `1. Open **Templates** under **Library** in the side menu.
2. Search **Samples** for “A3 landscape”, “16:9 Sales” or “poster”. The list shows size, orientation and page count for eight slide decks and 28 print designs. The library starts in the editor’s preview mode. Switch between **Standard** and **Paper** across library tabs until you close the library. Choose **Markdown** to see the source. In Paper mode, use the arrows below the preview to turn pages and **Fit width** to see details. Look under **My templates** for templates you saved.
3. Choose **New document** to start a separate file or **Insert** to add the content to your current document. Edit headings and emphasis in Markdown. The sample’s paper settings apply only to the inserted content.

## Create a template
Open a reusable document and choose **Add current document**. Use **Duplicate** to keep the original. For saved templates, use **Rename**, **Overwrite with current document** or **Delete**. Check the name before replacing a template.

## Transfer templates in a ZIP file
Check the entries you want and choose **Export selected to ZIP**. Leave all boxes unchecked to see **Export all to ZIP**. Choose **Import ZIP** on the other device. If a name is taken, kMark adds a number, as in \`Meeting minutes (2)\`.

Use a relative path such as \`images/logo.png\` to include media stored under the document folder. When asked where to put the media, choose the document folder. Use [built-in samples](#media.samples) to try a layout without external files.`,
      zh: `1. 在侧边菜单的 **资料库** 中打开 **模板**。
2. 在 **示例** 中搜索“A3 横向”“16:9 销售”或“海报”。列表显示 8 套幻灯片和 28 种印刷品的尺寸、方向和页数。资料库初始使用编辑器的预览模式。可在**普通**和**纸张**间切换，选择在关闭资料库前对所有选项卡有效。选择 **Markdown** 查看源码。在纸张模式下用预览下方的箭头翻页，选择 **适合宽度** 查看细节。自己保存的模板在 **我的模板** 中。
3. 选择 **新建文档** 打开独立文档，或选择 **插入** 将内容添加到当前文档。用 Markdown 编辑示例的标题和强调文字。示例的纸张设置仅应用于插入的部分。

## 创建自己的模板
打开要重复使用的文档，选择 **从当前文档添加**。要保留原版，请使用 **复制副本**。已保存的模板支持 **重命名**、**用当前文档覆盖** 和 **删除**。覆盖前请确认模板名称。

## 用 ZIP 迁移
勾选所需的模板后，选择 **导出选中项为 ZIP**。未勾选时显示 **全部导出为 ZIP**。在另一台设备上选择 **导入 ZIP**。同名模板会自动添加序号，例如 \`会议纪要 (2)\`。

用 \`images/logo.png\` 等相对路径引用文档目录下的素材时，素材也会一起保存。提示选择素材保存位置时，请选择文档所在的文件夹。还可以用[示例素材](#media.samples)在没有外部文件的情况下检查布局。`,
      ko: `1. 사이드 메뉴의 **라이브러리**에서 **템플릿**을 연다.
2. **예시**에서 ‘A3 가로’, ‘16:9 영업’, ‘포스터’ 등으로 검색한다. 목록에 슬라이드 8종과 인쇄물 28종의 크기, 방향, 쪽수가 표시된다. 라이브러리는 편집기의 미리보기 모드로 열린다. **일반**과 **용지** 설정은 라이브러리를 닫을 때까지 모든 탭에 적용된다. **Markdown**으로 원문을 확인한다. 용지 모드에서 미리보기 아래의 화살표로 페이지를 넘기고 **너비에 맞춤**으로 자세히 살펴본다. 직접 저장한 템플릿은 **내 템플릿**에서 찾는다.
3. 별도 문서로 열려면 **새 문서**를, 현재 문서에 추가하려면 **삽입**을 선택한다. 예시의 제목과 강조 표시는 Markdown으로 편집한다. 예시의 용지 설정은 삽입한 부분에만 적용된다.

## 내 템플릿 만들기
재사용할 문서를 열고 **현재 문서 추가**를 선택한다. 원본을 유지하려면 **복제**를 사용한다. 저장한 항목은 **이름 변경**, **현재 문서로 덮어쓰기**, **삭제**가 가능하다. 덮어쓰기 전에 템플릿 이름을 확인한다.

## ZIP으로 옮기기
필요한 항목에 체크한 뒤 **선택한 항목 ZIP 내보내기**를 선택한다. 아무 항목도 체크하지 않으면 **전체 ZIP 내보내기**가 표시된다. 다른 기기에서 **ZIP 가져오기**를 선택한다. 이름이 같으면 \`회의록 (2)\`처럼 번호가 붙는다.

문서 폴더 아래의 미디어를 \`images/logo.png\` 같은 상대 경로로 참조하면 함께 저장된다. 미디어 저장 위치를 물으면 문서가 있는 폴더를 선택한다. 외부 파일 없이 배치를 확인하려면 [예시 자료](#media.samples)를 사용한다.`,
      vi: `1. Mở **Mẫu tài liệu** trong **Thư viện** trên menu bên.
2. Trong **Mẫu có sẵn**, tìm theo tên, khổ giấy hoặc mục đích. Thư viện mở theo chế độ xem trước của trình soạn thảo. Chuyển giữa **Tiêu chuẩn** và **Giấy** cho tất cả các thẻ đến khi đóng thư viện. Chọn **Markdown** để xem mã nguồn.
3. Chọn **Tài liệu mới** để tạo tài liệu riêng hoặc **Chèn** để đưa vào tài liệu hiện tại. Chỉnh sửa tiêu đề và phần nhấn mạnh bằng Markdown. Thiết lập giấy của mẫu chỉ áp dụng cho phần được chèn.

## Tạo mẫu riêng
Trong **Mẫu của tôi**, chọn **Thêm tài liệu hiện tại**. Dùng **Nhân bản**, **Đổi tên** hoặc **Ghi đè bằng tài liệu hiện tại** để quản lý mẫu.

## Chuyển mẫu
Dùng **Xuất mục đã chọn ra ZIP** hoặc **Xuất tất cả ra ZIP**. Trên thiết bị nhận, chọn **Nhập ZIP**. Xem thêm [Tài nguyên mẫu](#media.samples).`,
    },
    keywords: ["テンプレート", "見本", "スライド", "ポスター", "冊子", "Slides", "Poster", "幻灯片", "슬라이드", "雛形", "複製", "上書き", "相対パス", "ZIP", "templates", "samples", "import", "export", "模板", "导入", "导出", "템플릿", "가져오기", "내보내기"],
    related: ["start.files", "media.samples", "writing.insert", "recipes"],
  },
  {
    id: "start.changes",
    parent: "start",
    title: { ja: "別のアプリで更新された文書を扱う", en: "Resolve changes made outside kMark", zh: "处理其他应用保存的更改", ko: "다른 앱에서 변경한 문서 처리", vi: "Xử lý thay đổi từ bên ngoài" },
    body: {
      ja: `デスクトップ版で開いたファイルが別のアプリから更新されると、未保存の編集がない場合は自動で再読込する。未保存の編集がある場合は対象のファイル名を確認し、残す内容を選ぶ。

- **外部の内容を読み込む** は未保存の編集を破棄する。
- **現在の編集を保存** はファイルに書き込まれた外部の変更を上書きする。
- 両方を残すなら **キャンセル** を押し、現在の編集を **名前を付けて保存** で別のファイルに保存する。`,
      en: `On desktop, kMark reloads changes made in another app automatically when there are no unsaved edits. If you have local edits, check the file name and choose what to keep.

- **Load external version** discards your unsaved edits.
- **Save current edits** overwrites the changes on disk.
- To keep both versions, choose **Cancel** and use **Save As** to save your edits under a different name.`,
      zh: `在桌面版中，如果没有未保存的编辑，kMark 会自动重新加载其他应用保存的更改。如果有本地编辑，请检查文件名并选择要保留的内容。

- **加载外部版本** 会丢弃未保存的编辑。
- **保存当前更改** 会覆盖磁盘上的外部更改。
- 若要保留两个版本，请选择 **取消**，然后用 **另存为** 把当前编辑保存到另一个文件。`,
      ko: `데스크톱에서 저장하지 않은 편집 내용이 없으면 다른 앱이 저장한 변경 사항을 자동으로 다시 불러온다. 편집한 내용이 있으면 파일 이름을 확인하고 남길 내용을 선택한다.

- **외부 버전 불러오기**는 저장하지 않은 편집 내용을 버린다.
- **현재 편집 내용 저장**은 디스크에 있는 외부 변경 사항을 덮어쓴다.
- 두 버전을 모두 남기려면 **취소**를 누르고 **다른 이름으로 저장**을 선택해 현재 편집 내용을 다른 파일에 저장한다.`,
      vi: `Trên máy tính, kMark tự tải lại tệp đã được ứng dụng khác sửa nếu bạn không có thay đổi chưa lưu. Khi cả hai bản đều thay đổi, hãy so sánh trước khi chọn **Tải phiên bản bên ngoài** hoặc **Lưu nội dung đang sửa**. Lựa chọn đầu bỏ thay đổi chưa lưu, lựa chọn sau ghi đè thay đổi trên đĩa.`,
    },
    keywords: ["再読込", "上書き", "外部変更", "競合", "reload", "conflict", "冲突", "충돌"],
    related: ["start.files", "troubleshooting", "integration"],
  },
  {
    id: "start.memo",
    parent: "start",
    title: { ja: "起動時にメモを作る", en: "Start with a new memo", zh: "启动时新建备忘录", ko: "시작할 때 메모 만들기", vi: "Bắt đầu bằng ghi chú mới" },
    body: {
      ja: `1. デスクトップ版のメニューで **編集 → 起動時の文書 → メモ** を選ぶ。**起動時の表示** ではスタートページか無地を選べる。
2. **メモ保存先** に書き込み可能なフォルダーを指定する。既定は実行ファイルと同じ階層の \`memo\`。
3. 次の通常起動で日時ごとのフォルダーに Markdown ファイルが作られる。入力を止めると自動保存され、ファイル名に最初の見出しが加わる。見出しを変えてもフォルダー名と取り込んだ素材の場所は変わらない。以前のメモは元の場所で編集できる。

サイドメニューとライブラリのタブは **履歴**、**メモ**、**テンプレート** の順に並ぶ。履歴は複数の kMark で共有する。保存件数は **設定 → ライブラリ → ファイル履歴の保存件数** で変更できる（初期値100件、1〜1,000件）。履歴はファイル名とパス、メモはファイル名と本文で検索できる。一覧で選択して内容を確認し、ダブルクリック、Enter または **開く** で開く。**保存先フォルダーを開く** で選択した文書の場所を表示する。**ライブラリ** の見出しを押すと前回のタブに戻る。空の新規文書から始めるには **untitled** に戻す。`,
      en: `1. In the desktop menu choose **Edit → Startup document → Memo**. **Startup content** is a separate setting.
2. Choose a writable memo folder. The default is \`memo\` beside the executable.
3. The next normal launch creates a Markdown file in its own timestamped folder. When you pause typing, kMark saves the memo and adds the first heading to the filename. Changing that heading leaves the folder and imported media in place. You can edit older memos where they are.

The sidebar and Library tabs list **History**, **Memo** and **Templates** in that order. All kMark instances share file history. Change the limit under **Settings → Library → File history limit** (1–1,000, default 100). Search history by filename or path and memos by filename or content. Select to preview, then double-click, press Enter or choose **Open**. Use **Open containing folder** to locate the file. The **Library** heading reopens the last tab. Select **untitled** as the startup document to start with an unnamed draft.`,
      zh: `1. 在桌面版菜单中选择 **编辑 → 启动文档 → 备忘录**。启动内容可以单独设置。
2. 选择有写入权限的备忘录文件夹。默认为可执行文件旁的 \`memo\`。
3. 下次正常启动时会在单独的日期时间文件夹中创建 Markdown 文件。暂停输入后会自动保存，文件名会追加第一个标题。修改标题不会改变文件夹名称和导入素材的位置。旧备忘录仍可在原位置编辑。

侧边栏和资料库中的顺序均为 **历史记录**、**备忘录**、**模板**。多个 kMark 实例共享文件历史记录。可在 **设置 → 资料库 → 文件历史记录数量上限** 中调整保存数量（1 至 1,000，默认为 100）。历史记录可按文件名或路径搜索，备忘录可按文件名或正文搜索。选择文件进行预览，双击、按 Enter 或选择 **打开**。选择 **打开所在文件夹** 可查看文件位置。点击 **资料库** 标题可返回上次的标签页。若要从未命名的草稿开始，将启动文档改回 **untitled**。`,
      ko: `1. 데스크톱 메뉴에서 **편집 → 시작 문서 → 메모**를 선택한다. 시작 화면은 별도로 설정할 수 있다.
2. 쓰기 가능한 메모 폴더를 지정한다. 기본 위치는 실행 파일 옆의 \`memo\` 폴더다.
3. 다음에 앱을 일반 실행하면 날짜와 시간으로 이름을 지은 개별 폴더에 Markdown 파일이 만들어진다. 입력을 멈추면 자동 저장되고 첫 제목이 파일 이름에 추가된다. 제목을 바꿔도 폴더 이름과 가져온 미디어의 위치는 그대로다. 이전 메모도 원래 위치에서 편집할 수 있다.

사이드바와 라이브러리 탭은 **기록**, **메모**, **템플릿** 순이다. 실행 중인 모든 kMark가 파일 기록을 공유한다. **설정 → 라이브러리 → 파일 기록 보관 개수**에서 1~1,000개로 변경할 수 있다(기본값 100개). 기록은 파일 이름이나 경로로, 메모는 파일 이름이나 본문으로 검색한다. 파일을 선택하여 미리 보고 두 번 클릭하거나 Enter 또는 **열기**를 누른다. **저장 폴더 열기**로 파일의 위치를 확인한다. **라이브러리** 제목을 누르면 마지막 탭으로 돌아간다. 이름 없는 초안으로 시작하려면 시작 문서를 **untitled**로 되돌린다.`,
      vi: `Trên máy tính, mở **Chỉnh sửa → Tài liệu khi khởi động → Ghi chú**. Chọn **Thư mục ghi chú** để đặt nơi lưu. Thanh bên và các thẻ trong thư viện đều xếp theo thứ tự **Lịch sử**, **Ghi chú**, **Mẫu tài liệu**. Các phiên kMark dùng chung lịch sử tệp. Đổi giới hạn trong **Thiết lập → Thư viện → Số tệp lưu trong lịch sử** (1–1.000, mặc định 100). Tìm trong lịch sử theo tên tệp hoặc đường dẫn, ghi chú theo tên tệp hoặc nội dung. Chọn để xem trước, rồi nhấp đúp, nhấn Enter hoặc chọn **Mở**. Chọn **Mở thư mục chứa tệp** để xem vị trí tệp. Nhấn tiêu đề **Thư viện** để trở lại thẻ trước.`,
    },
    keywords: ["メモ", "ライブラリ", "履歴", "library", "recent", "保存先", "startup", "memo", "untitled", "笔记", "메모"],
    related: ["start.files", "writing.search"],
  },
  {
    id: "writing.search",
    parent: "writing",
    title: { ja: "文書内を検索・置換する", en: "Find and replace in the source", zh: "在源文档中查找和替换", ko: "원문 찾기 및 바꾸기", vi: "Tìm và thay thế trong mã nguồn" },
    body: {
      ja: `1. \`Ctrl+F\` で検索、\`Ctrl+Shift+F\` で置換を開く。macOSでは \`Ctrl\` を \`⌘\` に読み替える。検索欄が空なら検索語から入力する。
2. **次へ** と **前へ** で移動する。大文字小文字の区別、単語単位、正規表現を切り替えられる。**すべて選択** で一致箇所をまとめて編集できる。
3. 置換後の文字列を入力し、まず **置換** で1件確認する。問題がなければ **すべて置換** を使う。\`Esc\` で閉じる。

検索対象は記法を含む原文全体。製品名 \`A-2\` を探すと画像のパスやコードにも一致する。\`A-2\` と \`A-20\` を区別する場合は単語単位で検索する。`,
      en: `1. Press \`Ctrl+F\` to find or \`Ctrl+Shift+F\` to replace. On macOS use \`⌘\` in place of Ctrl. If the search field is empty, enter a query first.
2. Use **Next** and **Previous** to move between matches. Toggle case sensitivity, whole words or regular expressions. **Select all** lets you edit every match together.
3. Enter the replacement. Try **Replace** once before using **Replace all**. Press \`Esc\` to close.

The search includes markup, paths and code. To change a product called \`A-2\` without matching \`A-20\`, enable whole words and check each path.`,
      zh: `1. 按 \`Ctrl+F\` 查找，按 \`Ctrl+Shift+F\` 替换。macOS 用 \`⌘\` 代替 Ctrl。若搜索框为空，先输入要查找的文本。
2. 用 **下一个** 和 **上一个** 跳转。可启用区分大小写、全字匹配或正则表达式。**全选** 可同时编辑所有匹配项。
3. 输入替换文本。先用 **替换** 检查一处，再执行 **全部替换**。按 \`Esc\` 关闭。

查找范围包含标记、路径和代码。要把产品名 \`A-2\` 与 \`A-20\` 区分开，请开启全字匹配并检查路径。`,
      ko: `1. \`Ctrl+F\`로 찾기, \`Ctrl+Shift+F\`로 바꾸기를 연다. macOS에서는 Ctrl 대신 \`⌘\`를 누른다. 검색란이 비어 있으면 검색어부터 입력한다.
2. **다음**과 **이전**으로 이동한다. 대소문자 구분, 단어 단위, 정규 표현식을 선택할 수 있다. **모두 선택**으로 일치 항목을 함께 편집한다.
3. 바꿀 내용을 입력한다. **바꾸기**로 한 곳을 먼저 확인한 뒤 **모두 바꾸기**를 사용한다. \`Esc\`로 닫는다.

검색 범위에 마크업, 경로, 코드도 포함된다. 제품명 \`A-2\`와 \`A-20\`을 구분하려면 단어 단위로 검색하고 경로를 확인한다.`,
      vi: `Nhấn \`Ctrl+F\` để tìm hoặc \`Ctrl+Shift+F\` để thay thế. Trên macOS dùng \`⌘\` thay \`Ctrl\`. Dùng các nút trước và sau để kiểm tra kết quả. Có thể phân biệt chữ hoa và chữ thường, tìm nguyên từ hoặc dùng biểu thức chính quy. Kiểm tra vùng khớp trước khi chọn **Thay thế tất cả**.`,
    },
    keywords: ["検索", "置換", "find", "replace", "regex", "Ctrl+F", "查找", "검색"],
    related: ["start.edit", "start.memo", "shortcuts"],
  },
];
