import type { HelpTopic } from "../types.ts";

export const sharingTopics: readonly HelpTopic[] = [
  {
    id: "paper.portable",
    parent: "paper",
    title: { ja: "ポータブルHTMLをオフライン配布する", en: "Share a portable HTML file offline", zh: "离线分享便携 HTML 文件", ko: "휴대용 HTML 파일 오프라인 배포", vi: "Chia sẻ HTML độc lập ngoại tuyến" },
    body: {
      ja: `1. デスクトップ版で **ファイル → ポータブルHTMLを書き出す** または \`F2\` に続けて \`X\`。未保存文書に相対パスがあれば基準フォルダーを選ぶ。
2. **同梱一覧でファイル名・取得元・容量を確認する。** 本文から直接リンクしたローカルファイルは、親フォルダーや別の Markdown でも添付になる。配布できないリンクは原文から外して再実行する。見出しとWebへのリンクは移動先を保つ。
3. 同じ内容は1回分。素材合計100 MB超は続行を確認する。取得失敗時は参照を直すか **代替表示付きで保存** を選ぶ。ローカル素材、認証不要のHTTPS素材、描画した図を1ファイルにまとめる。

完成した \`.html\` をPCのブラウザで開いて確認する。連続表示で、上部の月と太陽で配色を切り替え、3Dは視点をリセットできる。フォントと動画再生は閲覧環境に依存する。`,
      en: `1. On desktop choose **File → Export portable HTML** or press \`F2\` then \`X\`. For relative paths in an unsaved document, choose a base folder.
2. **Review file names, origins and sizes before saving.** Direct links to local files become attachments, including parent-folder files and other Markdown documents. Remove private links from the source and export again. Heading and web links keep their destinations.
3. Identical content counts once. Confirm whether to proceed if assets exceed 100 MB. Fix failed references or choose **Save with placeholders**. The file bundles local assets, directly accessible HTTPS media and rendered diagrams.

Open the finished \`.html\` in a desktop browser. The document is continuous. Use the moon and sun buttons for colors and reset the 3D view after inspecting a model. Fonts and video support depend on the viewing computer.`,
      zh: `1. 在桌面版选择 **文件 → 导出便携式 HTML**，或依次按 \`F2\` 和 \`X\`。未保存文档含相对路径时选择基准文件夹。
2. **保存前核对文件名、来源和大小。** 正文直接链接的本地文件会变成附件，包括父目录的文件和其他 Markdown 文档。若有不宜分发的文件，请从原文移除链接并重新导出。标题和网页链接保留原目标。
3. 相同内容只计一次。素材超过 100 MB 时需确认是否继续。获取失败时可修复引用或选择 **使用占位符保存**。本地素材、无需登录即可直接访问的 HTTPS 资源和已绘制的图表会打包为一个文件。

用电脑浏览器打开 \`.html\` 检查连续视图。用月亮和太阳按钮切换配色，查看三维模型后可重置视角。字体和视频支持取决于查看设备。`,
      ko: `1. 데스크톱에서 **파일 → 휴대용 HTML 내보내기**를 선택하거나 \`F2\` 다음 \`X\`를 누른다. 미저장 문서에 상대 경로가 있으면 기준 폴더를 선택한다.
2. **저장 전 파일 이름, 출처, 크기를 확인한다.** 본문에서 직접 링크한 로컬 파일은 상위 폴더의 파일과 다른 Markdown 문서까지 첨부된다. 배포하면 안 되는 링크는 원문에서 빼고 다시 내보낸다. 제목 및 웹 링크는 목적지를 유지한다.
3. 같은 내용은 한 번만 계산한다. 자료가 100MB를 넘으면 계속할지 확인한다. 가져오지 못한 참조를 고치거나 **대체 표시와 함께 저장**을 선택한다. 로컬 자료, 인증 없이 바로 접근 가능한 HTTPS 자료, 렌더링된 그림을 한 파일로 묶는다.

PC 브라우저에서 \`.html\`을 열어 연속 보기를 확인한다. 달과 해 버튼으로 색상을 바꾸고 3D 시점을 초기화할 수 있다. 글꼴과 동영상 재생은 열람 환경에 따라 달라진다.`,
      vi: `1. Trên máy tính chọn **Tệp → Xuất HTML độc lập** hoặc nhấn \`F2\` rồi \`X\`. Nếu tài liệu chưa lưu có đường dẫn tương đối, chọn thư mục cơ sở.
2. **Kiểm tra tên tệp, nguồn và dung lượng trước khi lưu.** Liên kết trực tiếp đến tệp cục bộ trở thành tệp đính kèm, kể cả tệp ở thư mục cha và tài liệu Markdown khác. Xóa liên kết riêng tư khỏi nguồn trước khi xuất.
3. Nội dung trùng chỉ tính một lần. Xác nhận nếu tài nguyên vượt quá 100 MB. Sửa đường dẫn lỗi hoặc chọn **Lưu với phần giữ chỗ**.

Mở tệp \`.html\` bằng trình duyệt máy tính. Tệp chứa tài nguyên cục bộ, phương tiện HTTPS truy cập trực tiếp và sơ đồ đã kết xuất. Phông chữ và khả năng phát video tùy thiết bị.`,
    },
    keywords: ["HTML", "export", "portable", "オフライン", "書き出し", "添付", "offline", "attachment", "导出", "내보내기"],
    related: ["media", "media.conversion", "media.diagrams", "writing.code", "paper.print"],
    examples: [
      {
        code: `# Equipment guide

![Front panel](photos/panel.png)

[Download the specification](../spec.pdf)`,
        result: {
          ja: "画像は文書内、親フォルダーの spec.pdf はリンクから保存できる添付になる。",
          en: "The image is embedded. The link offers spec.pdf from the parent folder as a downloadable attachment.",
          zh: "图片嵌入正文。父目录的 spec.pdf 变成可通过链接下载的附件。",
          ko: "이미지는 본문에 포함되고 상위 폴더의 spec.pdf는 링크로 내려받을 수 있는 첨부 파일이 된다.",
          vi: "Ảnh được nhúng. Liên kết cho phép tải tệp đính kèm spec.pdf từ thư mục cha.",
        },
        render: false,
      },
    ],
  },
  {
    id: "integration",
    title: { ja: "外部APIを有効にして変更案を確認する", en: "Enable the external API and review proposals", zh: "启用外部 API 并审查更改建议", ko: "외부 API 켜기와 변경 제안 검토", vi: "Bật API bên ngoài và xem đề xuất" },
    body: {
      ja: `1. デスクトップ版の **外部API** は既定で停止。**公開Rootを追加** で共有するフォルダーを選び、**Server** を起動する。公開不要になったフォルダーは一覧から外す。
2. 同じPCのクライアントから対象のインスタンスと文書を選び、変更を提案する。開いている文書を更新するときは \`instance_id\` と \`session_id\` を明示する。\`current\` は読み取り専用。
3. **外部変更案** で対象と差分を読み、**適用** または **却下**。適用前に文書が変わったら最新版を読み直し、改めて提案する。新規作成の適用では未保存の文書が開くため、保存先はアプリで決める。名前変更・削除の確定はアプリ側で行う。`,
      en: `1. On desktop, **External API** is off by default. Choose **Add shared root**, select a folder to share and start **Server**. Remove roots when they are no longer needed.
2. In a client on the same computer, select the instance and document and propose a change. Specify \`instance_id\` and \`session_id\` for an open document. \`current\` is read-only.
3. Review the target and diff in **Proposed external changes**, then **Apply** or **Reject**. If the document has changed, read it again and submit a new proposal. Accepting a creation proposal opens an unsaved document. Choose its destination in the app. Rename and delete operations require confirmation in the app.`,
      zh: `1. 桌面版 **外部 API** 默认停止。用 **添加共享根目录** 选择要共享的文件夹并启动 **Server**。不再共享时从列表移除。
2. 在同一台电脑的客户端中选择实例和文档并提交更改建议。更新已打开的文档时须指定 \`instance_id\` 和 \`session_id\`。\`current\` 仅供读取。
3. 在 **外部更改提案** 中核对目标和差异，选择 **应用** 或 **拒绝**。若文档已修改，重新读取再提交建议。接受创建建议后会打开未保存文档，由你在应用内选择保存位置。重命名和删除也需在应用中确认。`,
      ko: `1. 데스크톱의 **외부 API**는 기본적으로 꺼져 있다. **공유 루트 추가**로 공유 폴더를 선택하고 **Server**를 시작한다. 공유를 마친 폴더는 목록에서 뺀다.
2. 같은 PC의 클라이언트에서 인스턴스와 문서를 선택해 변경을 제안한다. 열린 문서를 수정할 때는 \`instance_id\`와 \`session_id\`를 지정한다. \`current\`는 읽기 전용이다.
3. **외부 변경 제안**에서 대상과 차이를 확인하고 **적용**하거나 **거부**한다. 문서가 변경됐다면 다시 읽고 새로 제안한다. 새 문서 생성 제안을 수락하면 미저장 문서가 열리므로 앱에서 저장 위치를 정한다. 이름 변경과 삭제도 앱에서 확정한다.`,
      vi: `**API bên ngoài** mặc định tắt. Chọn **Thêm thư mục gốc dùng chung**, chọn thư mục rồi bật máy chủ. Xóa thư mục khỏi danh sách khi không dùng nữa.

Trong ứng dụng khách trên cùng máy, chọn phiên bản đang chạy và tài liệu. Với tài liệu đang mở, chỉ định \`instance_id\` và \`session_id\`. \`current\` chỉ cho phép đọc.

Kiểm tra đích và nội dung trong **Đề xuất thay đổi từ bên ngoài**, rồi chọn **Áp dụng** hoặc **Từ chối**. Nếu tài liệu đã đổi, đọc lại và gửi đề xuất mới.`,
    },
    keywords: ["外部API", "提案", "変更案", "公開", "root", "localhost", "server", "review", "外部", "제안"],
    related: ["integration.rest", "integration.mcp", "start.files"],
  },
  {
    id: "integration.rest",
    parent: "integration",
    title: { ja: "RESTの接続先とリビジョン", en: "REST discovery and revisions", zh: "REST 连接与修订版本", ko: "REST 연결과 리비전", vi: "Tìm dịch vụ REST và kiểm tra phiên bản" },
    body: {
      ja: `ユーザー設定フォルダーの \`external-api/instances\` に起動中のインスタンス別JSONがある。ローカルクライアントで対象レコードの \`127.0.0.1\` と動的ポートを使い、Host を一致させる。起動ごとのトークンを Authorization の Bearer 値として送る。トークンを共有文書やログに残さない。ブラウザの Origin 付き要求は拒否される。

\`GET /openapi.json\` で現行仕様を取得。文書を読み、UTF-8 バイト位置と \`expectedRevision\` を指定して提案する。要求本文・UTF-8ファイル読込はそれぞれ8 MiBまで。\`409 revision_conflict\` または \`stale_proposal\` は最新版から差分と位置を作り直す。`,
      en: `Find the running instance's JSON record under \`external-api/instances\` in the user configuration folder. A local client must use its exact \`127.0.0.1\` address and dynamic port as Host. Send the per-launch token as Bearer authorization. Keep tokens out of shared files and logs. Requests with a browser Origin are rejected.

Read \`GET /openapi.json\` for the active contract. Fetch the document, then propose edits with UTF-8 byte offsets and \`expectedRevision\`. Request bodies and UTF-8 file reads are each limited to 8 MiB. On \`409 revision_conflict\` or \`stale_proposal\`, recalculate the edits and positions from the latest document.`,
      zh: `在用户配置目录的 \`external-api/instances\` 中查找运行实例的 JSON 记录。本地客户端的 Host 必须与记录中的 \`127.0.0.1\` 及动态端口完全一致。将本次启动的令牌作为 Bearer 凭据发送。不要把令牌写进共享文档或日志。带浏览器 Origin 的请求会被拒绝。

用 \`GET /openapi.json\` 查看当前规范。读取文档后，按 UTF-8 字节位置和 \`expectedRevision\` 提交建议。请求正文和 UTF-8 文件读取各限 8 MiB。遇到 \`409 revision_conflict\` 或 \`stale_proposal\`，从最新文档重新计算差异和位置。`,
      ko: `사용자 설정 폴더의 \`external-api/instances\`에서 실행 중인 인스턴스의 JSON을 찾는다. 로컬 클라이언트의 Host는 기록된 \`127.0.0.1\` 및 동적 포트와 일치해야 한다. 실행할 때마다 발급되는 토큰을 Bearer 인증에 쓴다. 공유 문서나 로그에 토큰을 남기지 않는다. 브라우저 Origin이 있는 요청은 거부된다.

\`GET /openapi.json\`으로 현재 명세를 확인한다. 문서를 읽은 후 UTF-8 바이트 위치와 \`expectedRevision\`을 지정해 변경을 제안한다. 요청 본문과 UTF-8 파일 읽기는 각각 8MiB까지다. \`409 revision_conflict\` 또는 \`stale_proposal\`이면 최신 문서로 변경 내용과 위치를 다시 계산한다.`,
      vi: `Tìm bản ghi JSON trong \`external-api/instances\` thuộc thư mục cấu hình người dùng. Dùng đúng địa chỉ \`127.0.0.1\` và cổng động làm Host. Gửi mã truy cập của lần khởi động hiện tại dưới dạng Bearer. Không ghi mã vào nhật ký hoặc tệp chia sẻ.

Đọc \`GET /openapi.json\` để biết giao diện hiện hành. Lấy tài liệu rồi đề xuất sửa bằng vị trí byte UTF-8 và \`expectedRevision\`. Giới hạn nội dung yêu cầu và mỗi lần đọc tệp UTF-8 là 8 MiB. Khi gặp lỗi 409 do phiên bản thay đổi, đọc lại tài liệu.`,
    },
    keywords: ["REST", "OpenAPI", "HTTP", "revision", "409", "conflict", "API", "接続", "连接", "연결"],
    related: ["integration", "integration.mcp"],
  },
  {
    id: "integration.mcp",
    parent: "integration",
    title: { ja: "MCPで文書と図を検証する", en: "Review documents and diagrams with MCP", zh: "通过 MCP 检查文档和图表", ko: "MCP로 문서 및 다이어그램 검사", vi: "Kiểm tra tài liệu và sơ đồ bằng MCP" },
    body: {
      ja: `Windowsでは \`kmark.exe\` と同じフォルダーの \`kmark-mcp.exe\` の絶対パスを、Model Context Protocol (MCP) ホストの stdio コマンドに指定する。引数は不要。APIを起動後、次の順で操作する。

1. \`list_instances\` で対象、\`list_roots\` と \`list_documents\` で公開場所と文書を確認する。\`list_files\` と \`search_files\` で探す。\`read_file\` は閲覧のみ、\`open_document\` はセッションを作る。
2. \`get_document\` で読み、\`validate_document\`、\`list_diagrams\`、\`validate_diagram\` で調べる。プレビューリソース \`kmark-preview://\` は HTML、Windows では PNG も使える。
3. 完全一致の文字列や1始まりの行範囲で \`replace_text\`、\`replace_lines\`、\`insert_text\` を使う。作成・改名・削除は \`propose_create_document\`、\`propose_rename_document\`、\`propose_delete_document\`。確定はアプリで行う。`,
      en: `On Windows set the Model Context Protocol (MCP) host's stdio command to the absolute path of \`kmark-mcp.exe\` beside \`kmark.exe\`. No arguments are required. Start the API, then follow this sequence.

1. Choose a target with \`list_instances\`. Check \`list_roots\` and \`list_documents\`, then locate files with \`list_files\` or \`search_files\`. \`read_file\` reads without opening a session. \`open_document\` creates one.
2. Read with \`get_document\`. Check \`validate_document\`, \`list_diagrams\` and \`validate_diagram\`. The \`kmark-preview://\` resources offer HTML and, on Windows, PNG.
3. Propose changes with \`replace_text\`, \`replace_lines\` and \`insert_text\` using exact text or one-based line ranges. Use \`propose_create_document\`, \`propose_rename_document\` and \`propose_delete_document\` for file operations. Confirm in the app.`,
      zh: `在 Windows 上，将模型上下文协议 (MCP) 主机的 stdio 命令设置为 \`kmark.exe\` 旁的 \`kmark-mcp.exe\` 绝对路径，无需参数。启动 API 后按以下步骤操作。

1. 用 \`list_instances\` 选择实例。用 \`list_roots\` 和 \`list_documents\` 查看目录和文档，用 \`list_files\` 或 \`search_files\` 找文件。\`read_file\` 仅读取，\`open_document\` 会创建会话。
2. 用 \`get_document\` 读取，用 \`validate_document\`、\`list_diagrams\` 和 \`validate_diagram\` 检查。\`kmark-preview://\` 资源提供 HTML，Windows 还支持 PNG。
3. 以精确文本或从 1 开始的行范围调用 \`replace_text\`、\`replace_lines\` 和 \`insert_text\`。创建、重命名、删除分别使用 \`propose_create_document\`、\`propose_rename_document\` 和 \`propose_delete_document\`。在应用中确认。`,
      ko: `Windows에서는 모델 컨텍스트 프로토콜(MCP) 호스트의 stdio 명령에 \`kmark.exe\` 옆 \`kmark-mcp.exe\`의 절대 경로를 지정한다. 인수는 필요 없다. API를 시작한 뒤 다음 순서로 사용한다.

1. \`list_instances\`로 대상을 고른다. \`list_roots\`와 \`list_documents\`로 폴더와 문서를 확인하고 \`list_files\` 또는 \`search_files\`로 파일을 찾는다. \`read_file\`은 세션 없이 읽고 \`open_document\`는 세션을 만든다.
2. \`get_document\`로 읽고 \`validate_document\`, \`list_diagrams\`, \`validate_diagram\`으로 검사한다. \`kmark-preview://\` 리소스로 HTML을 볼 수 있고 Windows에서는 PNG도 지원한다.
3. 정확히 일치하는 텍스트나 1부터 세는 줄 범위로 \`replace_text\`, \`replace_lines\`, \`insert_text\`를 사용한다. 생성, 이름 변경, 삭제는 \`propose_create_document\`, \`propose_rename_document\`, \`propose_delete_document\`로 제안하고 앱에서 확정한다.`,
      vi: `Trên Windows, đặt lệnh stdio của ứng dụng Model Context Protocol (MCP) thành đường dẫn tuyệt đối đến \`kmark-mcp.exe\` cạnh \`kmark.exe\`, không thêm đối số. Bật API.

1. Dùng \`list_instances\`, \`list_roots\` và \`list_documents\` để chọn đích. Tìm tệp bằng \`list_files\` hoặc \`search_files\`. \`read_file\` đọc trực tiếp, \`open_document\` mở phiên.
2. Đọc bằng \`get_document\`. Kiểm tra bằng \`validate_document\`, \`list_diagrams\` và \`validate_diagram\`.
3. Xem lại nội dung thay đổi trong kMark trước khi áp dụng.`,
    },
    keywords: ["MCP", "Model", "Context", "Protocol", "stdio", "validation", "preview", "外部AI", "检查", "검증"],
    related: ["integration", "integration.rest", "media.diagrams"],
  },
];
