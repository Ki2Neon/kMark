import type { HelpTopic } from "../types.ts";

export const documentsTopics: readonly HelpTopic[] = [
  {
    id: "start.changes",
    parent: "start",
    title: { ja: "別のアプリで更新された文書を扱う", en: "Resolve changes made outside kMark", zh: "处理其他应用保存的更改", ko: "다른 앱에서 변경한 문서 처리" },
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
    },
    keywords: ["再読込", "上書き", "外部変更", "競合", "reload", "conflict", "冲突", "충돌"],
    related: ["start.files", "troubleshooting", "integration"],
  },
  {
    id: "start.memo",
    parent: "start",
    title: { ja: "起動時にメモを作る", en: "Start with a new memo", zh: "启动时新建备忘录", ko: "시작할 때 메모 만들기" },
    body: {
      ja: `1. デスクトップ版のメニューで **編集 → 起動時の文書 → メモ** を選ぶ。**起動時の表示** ではスタートページか無地を選べる。
2. **メモ保存先** に書き込み可能なフォルダーを指定する。既定は実行ファイルと同じ階層の \`memo\`。
3. 次の通常起動で日時付きのMarkdownファイルができ、編集を止めると自動保存される。先頭の見出しを付けて保存すると、日時に見出しが加わる。改題後も日時は変わらない。

**ファイル → 保存したメモ** でファイル名と本文を検索して開く。空の新規文書から始めるには **untitled** に戻す。`,
      en: `1. In the desktop menu choose **Edit → Startup document → Memo**. **Startup content** is a separate setting.
2. Choose a writable memo folder. The default is \`memo\` beside the executable.
3. The next normal launch creates a timestamped Markdown file. Changes save automatically when you pause typing. Save it with a heading to add the first heading to its name. Renaming that heading keeps the original timestamp.

Search names and contents under **File → Saved memos**. Select **untitled** as the startup document to start with an unnamed draft.`,
      zh: `1. 在桌面版菜单中选择 **编辑 → 启动文档 → 备忘录**。启动内容可以单独设置。
2. 选择有写入权限的备忘录文件夹。默认为可执行文件旁的 \`memo\`。
3. 下次正常启动时会创建一个以日期和时间命名的 Markdown 文件。暂停输入后会自动保存。写好第一个标题并保存，文件名会追加标题。修改标题后，时间戳不变。

在 **文件 → 已保存的备忘录** 中搜索文件名或正文。若要从未命名的草稿开始，将启动文档改回 **untitled**。`,
      ko: `1. 데스크톱 메뉴에서 **편집 → 시작 문서 → 메모**를 선택한다. 시작 화면은 별도로 설정할 수 있다.
2. 쓰기 가능한 메모 폴더를 지정한다. 기본 위치는 실행 파일 옆의 \`memo\` 폴더다.
3. 다음에 앱을 일반 실행하면 날짜와 시간이 붙은 Markdown 파일이 만들어진다. 입력을 잠시 멈추면 자동 저장된다. 제목을 작성하고 저장하면 첫 제목이 파일 이름에 추가된다. 제목을 바꿔도 처음 날짜와 시간은 유지된다.

**파일 → 저장한 메모**에서 파일 이름이나 본문을 검색해 연다. 이름 없는 초안으로 시작하려면 시작 문서를 **untitled**로 되돌린다.`,
    },
    keywords: ["メモ", "保存先", "startup", "memo", "untitled", "笔记", "메모"],
    related: ["start.files", "writing.search"],
  },
  {
    id: "writing.search",
    parent: "writing",
    title: { ja: "文書内を検索・置換する", en: "Find and replace in the source", zh: "在源文档中查找和替换", ko: "원문 찾기 및 바꾸기" },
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
    },
    keywords: ["検索", "置換", "find", "replace", "regex", "Ctrl+F", "查找", "검색"],
    related: ["start.edit", "start.memo", "shortcuts"],
  },
];
