import type { HelpTopic } from "../types.ts";

export const startTopics: readonly HelpTopic[] = [
  {
    id: "start",
    title: { ja: "最初の文書を作る", en: "Create your first document", zh: "创建第一份文档", ko: "첫 문서 만들기", vi: "Tạo tài liệu đầu tiên" },
    body: {
      ja: `## 3分で書いて保存する
1. 編集欄 **Edit** の空行に下の例を挿入する。**Preview** に見出しとチェックリストが現れる。
2. 「図版」の2文字を選び、ツールバーの **太字** を押す。編集欄は \`**図版**\` になり、プレビューでは「図版」が太くなる。
3. \`Ctrl+Shift+B\` でメニューを開き、**ファイル → 名前を付けて保存** から \`準備メモ.md\` として保存する。以後の保存は \`Ctrl+S\`。

通常のMarkdownが初めてなら [文章の書き方](#writing)、配布用のひな形が必要なら [文書例](#recipes) から始められる。

## この説明書の使い方
メニューの **ヘルプ → kMarkについて** でバージョンと作者を確認できる。**更新の確認** を押したときだけ GitHub から最新のデスクトップ正式版の情報を取得する。配布ページから手動で更新できる。

サイドバーの **設定 → 表示とフォント → 言語** で日本語・英語・簡体字中国語・韓国語・ベトナム語を選ぶと画面表示がすぐに切り替わる。\`F1\` または \`F2\` に続けて \`H\` を押すと、デスクトップ版は別ウィンドウ、ブラウザ版は別タブで説明書が開く。説明書も同じ5言語に対応。\`Ctrl+K\`（macOS は \`⌘+K\`）で項目名や \`font_size\` などのキーを検索できる。

例を挿入すると、開いていた文書のカーソル位置、または選択した本文の直後に追加される。文書を切り替えた場合はコピーして貼り付ける。説明書の例は挿入先の書式を継承するため、初めて試すときは空の文書が分かりやすい。`,
      en: `## From a blank line to a saved file
1. Insert the sample on a blank line in **Edit**. Look for the heading and checklist in **Preview**.
2. Select 図版 (figures) and press **Bold**. Edit now shows \`**図版**\` and Preview shows the word in bold.
3. Press \`Ctrl+Shift+B\` to open the menu. Choose **File → Save as** and name the file \`prep.md\`. Use \`Ctrl+S\` for subsequent saves.

See [Writing in Markdown](#writing) for the basics, or choose a [complete document](#recipes) to adapt.

## Using this manual
Choose **Help → About kMark** to see the version and author. Only **Check for updates** asks GitHub for the latest stable desktop release. Open the release page to update manually.

Choose Japanese, English, Simplified Chinese, Korean or Vietnamese under **Settings → Appearance and fonts → Language** in the sidebar to switch the interface immediately. Press \`F1\` or press \`F2\` followed by \`H\`. The manual opens in a separate desktop window or browser tab and offers the same five languages. Press \`Ctrl+K\` (\`⌘+K\` on macOS) to search for a task or a key such as \`font_size\`.

Inserting a sample adds it at the caret in the original document, or immediately after the selected text. If you switch documents, copy and paste the sample instead. A blank document makes it easier to see the effect without inheriting other formatting.`,
      zh: `## 从空白行到保存文件
1. 在编辑区的空白行插入下方示例。预览区会显示标题和任务清单。
2. 选中“図版”两个字，点击工具栏上的 **粗体**。编辑区会显示 \`**図版**\`，预览区中这两个字会变粗。
3. 按 \`Ctrl+Shift+B\` 打开菜单。选择 **文件 → 另存为**，将文档保存为 \`准备工作.md\`。之后按 \`Ctrl+S\` 保存。

初学者可以先看 [用 Markdown 写作](#writing)，也可以从 [文档示例](#recipes) 中选择模板。

## 使用帮助
在 **帮助 → 关于 kMark** 中查看版本和作者。只有点击 **检查更新** 时才会向 GitHub 查询桌面端最新正式版。打开发布页面可手动更新。

在侧边栏的 **设置 → 外观和字体 → 语言** 中选择日语、英语、简体中文、韩语或越南语，界面会立即切换。按 \`F1\` 或依次按 \`F2\`、\`H\` 打开帮助。桌面版会打开新窗口，网页版会打开新标签页。帮助中也可以切换这五种语言。按 \`Ctrl+K\`（macOS 上用 \`⌘+K\`）搜索操作或 \`font_size\` 等参数名。

插入示例时，内容会添加到原文档的光标处或所选文字之后。如果已切换文档，请复制并粘贴。示例会继承所在位置的格式，建议先在空白文档中试用。`,
      ko: `## 빈 줄에서 시작해 파일로 저장하기
1. 편집 영역의 빈 줄에 아래 예제를 삽입한다. 미리보기에 제목과 체크리스트가 나타난다.
2. ‘図版’ 두 글자를 선택하고 도구 모음에서 **굵게**를 누른다. 편집 영역에 \`**図版**\`가 나타나고 미리보기에서 해당 글자가 굵어진다.
3. \`Ctrl+Shift+B\`로 메뉴를 연다. **파일 → 다른 이름으로 저장**을 선택해 \`준비.md\`로 저장한다. 이후에는 \`Ctrl+S\`로 저장한다.

Markdown이 처음이라면 [Markdown으로 글쓰기](#writing)를 읽거나 [문서 예제](#recipes)에서 서식을 골라 시작한다.

## 도움말 사용하기
**도움말 → kMark 정보**에서 버전과 제작자를 확인한다. **업데이트 확인**을 누를 때만 GitHub에서 최신 데스크톱 정식 버전 정보를 가져온다. 배포 페이지를 열어 직접 업데이트할 수 있다.

사이드바의 **설정 → 화면 및 글꼴 → 언어**에서 일본어, 영어, 중국어 간체, 한국어, 베트남어 중 하나를 선택하면 화면에 바로 적용된다. \`F1\`을 누르거나 \`F2\`에 이어 \`H\`를 누르면 데스크톱에서는 새 창에, 브라우저에서는 새 탭에 도움말이 열린다. 도움말에서도 다섯 언어를 전환할 수 있다. \`Ctrl+K\`(macOS에서는 \`⌘+K\`)를 눌러 작업 이름이나 \`font_size\` 같은 설정 키를 검색한다.

예제를 삽입하면 원래 문서의 커서 위치나 선택한 글자 바로 뒤에 추가된다. 다른 문서로 전환했다면 예제를 복사해 붙여 넣는다. 예제는 주변 서식을 물려받으므로 처음에는 빈 문서에서 확인하는 것이 좋다.`,
      vi: `## Viết và lưu
1. Chèn ví dụ vào dòng trống trong **Chỉnh sửa**. Xem tiêu đề và danh sách việc cần làm trong **Xem trước**.
2. Chọn vài chữ rồi nhấn **Đậm**. Kiểm tra dấu sao trong mã nguồn và chữ đậm trong bản xem trước.
3. Nhấn \`Ctrl+Shift+B\`, chọn **Tệp → Lưu thành** rồi đặt tên tệp có đuôi \`.md\`. Lần sau nhấn \`Ctrl+S\`.

Xem [Cách viết Markdown](#writing) hoặc [Tài liệu mẫu](#recipes).

## Sử dụng trợ giúp
Đổi ngôn ngữ ở **Thiết lập → Giao diện và phông chữ → Ngôn ngữ**. Nhấn \`F1\` hoặc \`F2\` rồi \`H\` để mở hướng dẫn trong cửa sổ hoặc thẻ riêng. Nhấn \`Ctrl+K\` (macOS dùng \`⌘+K\`) để tìm chủ đề hoặc khóa như \`font_size\`.

Ví dụ được chèn tại con trỏ hoặc sau vùng chọn và kế thừa định dạng tại đó. Khi chuyển tài liệu, hãy sao chép rồi dán.

Xem phiên bản và tác giả trong **Trợ giúp → Giới thiệu kMark**. Nhấn **Kiểm tra cập nhật** để tra bản ổn định trên GitHub rồi cập nhật thủ công.`,
    },
    keywords: ["はじめに", "入門", "quickstart", "F1", "help", "説明書", "insert", "保存"],
    related: ["start.files", "start.templates", "writing", "formatting", "recipes", "shortcuts"],
    examples: [
      {
        code: `# 展示の準備

- [x] 会場を予約
- [ ] 図版を印刷

<!-- kmark color:#136a61 -->
**搬入は金曜の午前中。**`,
        result: {
          ja: "チェックは上の項目だけに付き、搬入時刻は深緑の太字になる。",
          en: "Only the first task is checked. The delivery note appears in bold dark green.",
          zh: "只有第一项已勾选。搬运时间以深绿色粗体显示。",
          ko: "첫 번째 항목에만 체크 표시가 있고 반입 시간은 짙은 녹색의 굵은 글씨로 표시된다.",
          vi: "Chỉ việc đầu tiên được đánh dấu. Ghi chú giao hàng có chữ đậm màu xanh đậm.",
        },
      },
    ],
  },
  {
    id: "start.files",
    parent: "start",
    title: { ja: "開く・保存・下書きの復元", en: "Open, save and recover a draft", zh: "打开、保存和恢复草稿", ko: "파일 열기, 저장 및 초안 복구", vi: "Mở, lưu và khôi phục bản nháp" },
    body: {
      ja: `## ファイルを切り替える
1. **ファイル → 開く** (\`Ctrl+O\`) で既存のMarkdownを選ぶ。新しいメモは **新規作成** (\`Ctrl+N\`) から始める。
2. 同じファイルに反映するなら **上書き保存**、元の版を残すなら **名前を付けて保存** を選ぶ。未保存の確認が出たら、破棄する前に対象のファイル名を確認する。
3. デスクトップ版で作業場所を探すには **ライブラリ → 履歴** または **.mdのフォルダーを開く** を使う。相対パスの素材を使う場合は文書と一緒に移動する。

## 保存先の違い
- デスクトップ版は選択したファイルへ書き込む。編集中の下書きはアプリ内にも保持される。
- ブラウザ版ではファイルへの書き込みが許可されている場合に保存できる。ダウンロードになった場合は保存先で新しいファイルを確認する。
- 下書きで作業を再開したら、必要な内容を \`.md\` に保存する。ブラウザのサイトデータを消すと下書きも消える。`,
      en: `## Switch files
1. Choose **File → Open** (\`Ctrl+O\`) for an existing Markdown file, or **New document** (\`Ctrl+N\`) for a fresh note.
2. Use **Save** to update the same file. Choose **Save as** to keep the previous version. Check the file name before discarding any unsaved changes.
3. On desktop, use **Library → History** or **Open containing folder** to locate the document. Move linked assets with the document to preserve relative paths.

## Where your changes go
- Desktop writes to the selected file and also keeps a local editing draft.
- A browser can write back when file access is supported and granted. If Save downloads a new copy, check the destination folder for the latest version.
- When you resume a draft, save the work you need as a \`.md\` file. Clearing site data removes the browser draft.`,
      zh: `## 切换文件
1. 选择 **文件 → 打开**（\`Ctrl+O\`）打开现有的 Markdown 文件，或选择 **新建文档**（\`Ctrl+N\`）开始写新笔记。
2. 选择 **保存** 更新原文件，或选择 **另存为** 保留旧版。放弃未保存的修改之前，先核对文件名。
3. 在桌面版中，可通过 **资料库 → 历史记录** 或 **打开文档所在文件夹** 查找文档。如果使用相对路径，请将引用的素材与文档一起移动。

## 保存位置
- 桌面版会写入所选文件，并在本地保留编辑草稿。
- 浏览器支持文件写入且已获授权时，可以直接保存到原文件。如果浏览器下载了副本，请在下载目录中确认最新版本。
- 从草稿继续编辑后，请将需要的内容保存为 \`.md\` 文件。清除网站数据也会删除浏览器中的草稿。`,
      ko: `## 파일 전환하기
1. **파일 → 열기**(\`Ctrl+O\`)로 기존 Markdown 파일을 열거나 **새 문서**(\`Ctrl+N\`)로 메모를 시작한다.
2. 원래 파일을 갱신하려면 **저장**, 이전 버전을 남기려면 **다른 이름으로 저장**을 선택한다. 저장하지 않은 변경 사항을 버리기 전에 파일 이름을 확인한다.
3. 데스크톱에서는 **라이브러리 → 기록**이나 **문서가 있는 폴더 열기**로 문서를 찾을 수 있다. 상대 경로를 유지하려면 연결된 자료도 문서와 함께 옮긴다.

## 저장 위치
- 데스크톱에서는 선택한 파일에 쓰고 편집 중인 초안도 로컬에 보관한다.
- 브라우저가 파일 쓰기를 지원하고 권한이 있으면 원래 파일에 저장할 수 있다. 새 사본이 다운로드되면 다운로드 폴더에서 최신 파일을 확인한다.
- 초안에서 작업을 재개했다면 필요한 내용을 \`.md\` 파일로 저장한다. 사이트 데이터를 지우면 브라우저에 저장한 초안도 사라진다.`,
      vi: `## Chuyển tệp
Chọn **Tệp → Mở** (\`Ctrl+O\`) để mở Markdown hoặc **Tài liệu mới** để viết từ đầu. Lưu thay đổi trước khi chuyển nếu muốn giữ nội dung.

## Lưu
Dùng \`Ctrl+S\` để lưu và \`Ctrl+Shift+S\` để lưu thành tệp khác. Kiểm tra tên và vị trí tệp. Bản nháp giúp khôi phục công việc khi mở lại ứng dụng. Hãy lưu bản khôi phục thành tệp trước khi tiếp tục.`,
    },
    keywords: ["新規作成", "上書き保存", "履歴", "ダウンロード", "download", "draft", "recent", "autosave"],
    related: ["start", "media", "troubleshooting"],
  },
  {
    id: "start.workspace",
    parent: "start",
    title: { ja: "画面の配置と言語を変える", en: "Adjust layout and language", zh: "调整布局和界面语言", ko: "화면 배치와 언어 설정", vi: "Đổi bố cục và ngôn ngữ" },
    body: {
      ja: `## 編集しやすい配置を選ぶ
- サイドバーの **設定 → 表示とフォント → 言語** で日本語・英語・簡体字中国語・韓国語・ベトナム語を選ぶ。表示はすぐに切り替わり、文書の内容は変わらない。
- **設定 → 表示とフォント → レイアウト** で **PC** を選ぶと、編集欄とプレビューの上に共通のツールバーが表示される。ツールバーの下にある境界線をドラッグすると、本文の分割幅だけが変わる。ウィンドウが狭いとツールバーは複数行に折り返す。
- **Mobile** は下部の **menu / edit / preview** を切り替える。入力補助の **kmark** で設定を書き始め、\`(\` と \`)\` や **補完** で続ける。
- **操作** でファイルやライブラリを開き、**設定** で編集や表示を変更する。説明書とキーボードショートカットは **ヘルプ** にある。
- 上部の検索欄に「メモ」などと入力すると、3タブの一致項目が **すべて** に並ぶ。タブを選ぶと検索語を保ったまま絞り込める。検索欄を空にすると元のタブに戻る。
- **設定 → 編集** で行番号を切り替える。「本文の長い行」と「表の長い行」はそれぞれ折り返しと横スクロールを選べる。表の初期設定は横スクロール。\`F2\` に続けて \`Z\` を押すと本文だけが切り替わる。表用のキーは「ショートカット」で割り当てる。

## PC のツールバーで表示を変える
- **表示** と **非表示** でプレビューを開閉する。**表示形式** は **通常** で連続表示、**用紙** で印刷時の改ページを確認できる。**配色** は **固定色** と **アプリテーマ色** を切り替える。サイドバーのプレビュー設定にも同じ値が反映される。
- デスクトップ版では標準の右クリックメニューを表示しない。表やプレビューの上で右クリックすると、kMarkの[表編集](#writing.tables)や[表示調整](#paper)メニューを使える。

## 表示用の設定と文書の設定
**Edit フォント** は端末の等幅フォントから選ぶ。名前の手入力も可能。英数字、半角空白、基本記号の幅がそろう書体を使える。初期設定は OS の等幅フォント（monospace）、15 px。保存した書体が使えない場合は monospace に戻る。表の空白は日本語の等幅基準で整え、書体による幅の差は画面上で補正する。書体を切り替えても原稿は変わらない。操作画面の書体はアプリフォント、配布する本文の書体は [書式ツールバー](#formatting) で指定する。

テーマを変えてもプレビューの色を保つには **固定色** を選ぶ。

**起動時の表示** でスタートページか無地を選べる。Windowsでは **Windows 起動時の常駐** を有効にすると、サインイン後にタスクトレイから利用できる。`,
      en: `## Choose a layout
- Select Japanese, English, Simplified Chinese, Korean or Vietnamese under **Settings → Appearance and fonts → Language** in the sidebar. The interface switches immediately. Your document stays unchanged.
- In **PC** mode, Edit and Preview share a full-width toolbar. Drag the divider below it to resize the two panes. The toolbar wraps onto more lines when the window gets narrower.
- In **Mobile** mode switch between **menu**, **edit** and **preview** along the bottom. Use **kmark** to start a setting, then use the parentheses and **Suggest** buttons.
- Open files and the library under **Actions**. Use **Settings** for editing and display options. **Help** contains the guide and keyboard shortcuts.
- Search from any tab to see matches under **All**. Pick a tab to narrow the results. Clear the search to return to your previous tab.
- Under **Settings → Edit**, toggle line numbers and choose wrapping or horizontal scrolling separately for **Long text lines** and **Long table rows**. Tables scroll horizontally by default. Press \`F2\`, then \`Z\` for prose. Assign a separate table key in **Shortcuts**.

## Preview controls on the PC toolbar
- **Show** and **Hide** open and close Preview. Under **View mode**, choose **Standard** to scroll continuously or **Paper** to see page breaks. **Colors** switches between **Fixed** and **App theme**. These controls stay in sync with the sidebar.
- The desktop app suppresses the browser’s default right-click menu. Right-click in a [table](#writing.tables) or the [preview](#paper) for kMark’s editing or zoom controls.

## Screen and document settings
Choose or type the name of an installed monospace **Editor font**. ASCII letters, digits, spaces and punctuation must have equal advances. The default is the system monospace font at 15 px. If the saved face is unavailable, the editor uses monospace. Tables use Japanese fixed-width spacing in the source. The editor compensates for font differences on screen, so changing fonts leaves your text unchanged. Set the interface font separately and use the [formatting toolbar](#formatting) to choose the typeface readers see.

Choose **Fixed** to keep the preview colors stable when changing the app theme.

Choose a start page or blank document under **Startup content**. On Windows, enable **Launch in tray on startup** to run in the system tray after sign-in.`,
      zh: `## 选择合适的布局
- 在侧边栏的 **设置 → 外观和字体 → 语言** 中选择日语、英语、简体中文、韩语或越南语。切换后界面会立即更新，文档内容保持不变。
- 在 **PC** 模式下，编辑区和预览区共用顶部的全宽工具栏。拖动工具栏下方的分隔线即可调整两侧的宽度。窗口变窄时，工具栏会自动换行。
- 在 **Mobile** 模式下，使用底部按钮切换菜单、编辑区和预览区。点按 **kmark** 开始输入设置，再使用括号和 **补全** 按钮。
- 在 **操作** 中打开文件和资料库，在 **设置** 中调整编辑和显示选项。**帮助** 提供使用手册和键盘快捷键。
- 在顶部搜索时，**全部** 会列出三个标签页中的匹配项。选择标签页可缩小范围。清空搜索框即可返回原来的标签页。
- 在 **设置 → 编辑** 中切换行号，分别为正文和表格选择自动换行或横向滚动。表格默认横向滚动。依次按 \`F2\`、\`Z\` 仅切换正文换行。可在快捷键设置中单独指定表格快捷键。

## 使用 PC 工具栏控制预览
- 点击 **显示** 或 **隐藏** 可打开或收起预览。在 **显示格式** 中选择 **普通** 可连续滚动，选择 **纸张** 可查看打印分页。**配色** 可在 **固定** 和 **应用主题** 之间切换。这些设置与侧边栏同步。
- 桌面版会关闭浏览器的默认右键菜单。右键点击[表格](#writing.tables)或[预览](#paper)，仍可使用 kMark 的表格编辑或缩放菜单。

## 区分界面和文档的设置
**编辑器字体** 仅支持已安装且英文字母、数字、半角空格和基本符号等宽的字体，也可手动输入字体名。默认使用系统等宽字体（monospace），字号为 15 px。已保存的字体不可用时恢复为 monospace。表格源码按日文等宽标准补齐空格，字体差异只在屏幕上补偿，切换字体不会修改原文。应用字体用于操作界面。使用 [格式工具栏](#formatting) 设置读者看到的字体。

选择 **固定** 可在切换应用主题时保持预览颜色不变。

在启动设置中选择启动页或空白文档。在 Windows 上启用开机常驻后，登录时即可从系统托盘打开应用。`,
      ko: `## 편집하기 편한 배치 선택하기
- 사이드바의 **설정 → 화면 및 글꼴 → 언어**에서 일본어, 영어, 중국어 간체, 한국어, 베트남어 중 하나를 선택한다. 화면 언어가 즉시 바뀌며 문서 내용은 그대로 유지된다.
- **PC** 모드에서는 편집 영역과 미리보기 위에 공통 도구 모음이 전체 너비로 표시된다. 그 아래의 구분선을 끌어 두 영역의 너비를 조절한다. 창이 좁아지면 도구 모음이 여러 줄로 표시된다.
- **Mobile** 모드에서는 화면 아래에서 메뉴, 편집, 미리보기를 전환한다. **kmark**로 설정을 시작하고 괄호와 **완성** 버튼으로 이어 쓴다.
- **작업**에서 파일과 라이브러리를 열고 **설정**에서 편집과 화면 표시를 변경한다. **도움말**에서 사용 설명서와 키보드 단축키를 확인한다.
- 상단에서 검색하면 세 탭의 결과가 **전체**에 표시된다. 탭을 선택하면 해당 탭의 결과만 보인다. 검색어를 지우면 이전 탭으로 돌아간다.
- **설정 → 편집**에서 줄 번호를 켜고 끄며 본문과 표의 줄 바꿈 또는 가로 스크롤을 따로 선택한다. 표의 기본값은 가로 스크롤이다. \`F2\` 다음에 \`Z\`를 누르면 본문만 전환된다. 표 전용 키는 단축키 설정에서 지정한다.

## PC 도구 모음에서 미리보기 바꾸기
- **표시**와 **숨기기**로 미리보기를 열고 닫는다. **보기 모드**에서 **일반**을 선택하면 연속으로 스크롤하고 **용지**를 선택하면 인쇄할 때의 페이지 구분을 확인할 수 있다. **색상**은 **고정**과 **앱 테마**를 전환한다. 사이드바와 도구 모음의 설정은 동기화된다.
- 데스크톱 앱에서는 브라우저의 기본 오른쪽 클릭 메뉴를 표시하지 않는다. [표](#writing.tables)나 [미리보기](#paper)를 오른쪽 클릭하면 kMark의 표 편집 또는 확대 메뉴를 쓸 수 있다.

## 화면과 문서 설정 구분하기
**편집기 글꼴**은 설치된 고정폭 글꼴 중 영문자, 숫자, 반각 공백과 기본 기호의 폭이 같은 글꼴을 선택하거나 이름을 직접 입력한다. 기본값은 시스템 고정폭 글꼴(monospace) 15px이다. 저장한 글꼴을 사용할 수 없으면 monospace로 돌아간다. 표의 공백은 일본어 고정폭 기준으로 맞춘다. 글꼴 차이는 화면에서 보정하므로 글꼴을 바꿔도 원문은 유지된다. 앱 글꼴은 조작 화면에 적용된다. 독자에게 보이는 글꼴은 [서식 도구 모음](#formatting)에서 설정한다.

앱 테마를 바꿔도 미리보기 색상을 유지하려면 **고정**을 선택한다.

시작 화면 설정에서 시작 페이지나 빈 문서를 선택한다. Windows에서 시작 시 상주 옵션을 켜면 로그인한 뒤 시스템 트레이에서 앱을 열 수 있다.`,
      vi: `## Chọn bố cục
Mở tệp và thư viện trong **Thao tác**. Dùng **Thiết lập** để chỉnh cách soạn thảo và hiển thị. **Trợ giúp** có hướng dẫn và phím tắt.

Ô tìm kiếm phía trên tìm trong cả ba thẻ và hiển thị kết quả ở **Tất cả**. Chọn một thẻ để lọc kết quả. Xóa từ khóa để trở về thẻ trước.

Chọn **Thiết lập → Giao diện và phông chữ → Ngôn ngữ → Tiếng Việt**. Giao diện đổi ngay, nội dung tài liệu được giữ nguyên. Trên máy tính, hai khung dùng chung thanh công cụ trải hết chiều rộng cửa sổ. Kéo đường phân cách bên dưới để điều chỉnh độ rộng hai khung. Trên thiết bị di động, chuyển giữa các phần.

Trong **Thiết lập → Chỉnh sửa**, chọn ngắt dòng hoặc cuộn ngang riêng cho văn bản và bảng. Bảng mặc định cuộn ngang. Nhấn \`F2\` rồi \`Z\` để đổi cách ngắt dòng văn bản. Đặt phím riêng cho bảng trong phần phím tắt.

Chọn hoặc nhập tên phông đơn cách đã cài đặt cho trình soạn thảo. Các chữ cái ASCII, chữ số, dấu cách và ký hiệu cơ bản phải rộng bằng nhau. Mặc định là monospace của hệ thống, 15 px. Nếu phông đã lưu không dùng được, trình soạn thảo trở về monospace. Khoảng trắng trong mã nguồn bảng theo chuẩn đơn cách tiếng Nhật. Khi đổi phông, trình soạn thảo bù độ rộng trên màn hình và giữ nguyên văn bản.

## Xem trước
Dùng **Hiện** hoặc **Ẩn** để bật và tắt bản xem trước. Trong **Chế độ xem**, chọn **Tiêu chuẩn** để đọc liên tục hoặc **Giấy** để kiểm tra từng trang. Trong **Màu sắc**, chọn **Cố định** hoặc **Giao diện ứng dụng**.

Có thể đổi phông chữ và cỡ chữ giao diện riêng với văn bản. Xem [Bảng](#writing.tables), [Giấy](#paper) và [Định dạng](#formatting).`,
    },
    keywords: ["設定", "画面", "行番号", "折り返し", "Mobile", "レイアウト", "フォント", "startup", "settings", "theme", "tray", "言語", "language", "语言", "언어"],
    related: ["paper", "formatting", "formatting.underline", "start.files"],
  },
  {
    id: "start.edit",
    parent: "start",
    title: { ja: "選択・複数カーソル・元に戻す", en: "Select, edit in several places and undo", zh: "选择文本、多光标编辑和撤销", ko: "선택, 다중 커서 편집 및 실행 취소", vi: "Chọn, sửa nhiều vị trí và hoàn tác" },
    body: {
      ja: `## 同じ修正をまとめて行う
1. メニューの **設定 → 編集 → マルチカーソル** で \`Alt + Click\` または \`Ctrl + Click\` を選ぶ。Macで後者を選んだ場合は \`⌘\` を使う。
2. 最初の位置をクリックし、選んだ修飾キーを押しながら次の位置をクリックする。入力すると各位置が同時に変わる。
3. 1か所だけクリックして通常の入力に戻る。誤った変更はツールバーの **元に戻す**、取り消した変更は **やり直す** で復帰する。

文字を選んで \`「\` や \`(\` を入力すると選択を囲める。段落を選び、文字を足す前にツールバーで書式を試すときは、プレビューで選択外の本文も確認する。`,
      en: `## Make one edit in several places
1. Under **Settings → Edit → Multiple cursors**, select \`Alt + Click\` or \`Ctrl + Click\`. The second choice uses \`⌘\` on macOS.
2. Click the first location. Hold the chosen modifier and click each additional location. Type to edit all of them together.
3. Click once without a modifier to return to a single caret. Use **Undo** on the toolbar to reverse a change and **Redo** to restore it.

Select text and type \`(\` or \`「\` to surround the selection with paired punctuation. When applying formatting, check the surrounding text in Preview as well.`,
      zh: `## 同时修改多处文字
1. 在菜单的 **设置 → 编辑 → 多光标** 下选择 \`Alt + Click\` 或 \`Ctrl + Click\`。在 macOS 上，第二种方式使用 \`⌘\`。
2. 点击第一个位置，按住所选的修饰键，再点击其他位置。输入的内容会同时出现在所有位置。
3. 松开修饰键，单击一次即可恢复为单个光标。在工具栏上选择 **撤销** 取消修改，或用 **重做** 恢复修改。

选中文字后输入 \`(\` 或 \`「\` 即可用成对的标点包围所选文字。应用格式时，也请在预览中检查选区以外的文字。`,
      ko: `## 여러 곳을 한 번에 수정하기
1. 메뉴의 **설정 → 편집 → 다중 커서**에서 \`Alt + Click\` 또는 \`Ctrl + Click\`을 선택한다. macOS에서 두 번째 방식은 \`⌘\`를 사용한다.
2. 첫 위치를 클릭한 다음 선택한 키를 누른 채 다른 위치를 클릭한다. 입력한 내용이 모든 위치에 동시에 반영된다.
3. 키를 놓고 한 번 클릭하면 커서가 하나로 돌아온다. 도구 모음의 **실행 취소**로 변경을 취소하고 **다시 실행**으로 복원할 수 있다.

글자를 선택하고 \`(\` 또는 \`「\`를 입력하면 선택한 글자를 괄호로 감싼다. 서식을 적용할 때 미리보기에서 선택한 범위 밖의 글자도 확인한다.`,
      vi: `Trong **Thiết lập → Chỉnh sửa → Nhiều con trỏ**, chọn phím bổ trợ. Giữ phím đó rồi bấm vào từng vị trí muốn sửa. Nhập nội dung một lần để sửa đồng thời. Nhấn \`Esc\` để trở lại một con trỏ. Dùng \`Ctrl+Z\` để hoàn tác.`,
    },
    keywords: ["選択", "複数カーソル", "マルチカーソル", "Undo", "Redo", "multicursor", "wrap"],
    related: ["writing", "formatting", "shortcuts"],
  },
];
