import type { HelpTopic } from "../types.ts";

export const mediaTopics: readonly HelpTopic[] = [
  {
    id: "media",
    title: { ja: "画像を挿入して大きさを揃える", en: "Insert and size images", zh: "插入图片并统一大小", ko: "이미지 삽입과 크기 맞추기", vi: "Chèn ảnh và chỉnh kích thước" },
    body: {
      ja: `デスクトップ版では先に \`.md\` を保存する。画像を編集欄にドロップするか、画像を貼り付ける。手入力なら \`![説明](ファイル名)\`。相対パスは文書のフォルダーが基準。空白を含むパスは \`< >\` で包む。文書を移動するときは画像のフォルダーも一緒に移す。

画像の行を選び、**詳細** で幅と配置を指定する。幅だけを変えると縦横比を保ちやすい。用紙の残り領域内に収める場合は \`page_fit_contain\` を使う。

画像・動画の枠内で右上に揃えるには \`align:right valign:top\`。縦横比を保ち、余白がある方向に移動する。枠自体を右に寄せるには \`margin_left:auto\`。`,
      en: `On desktop, save the \`.md\` file first. Drop an image into the editor, paste one or type \`![description](filename)\`. Relative paths start at the document folder. Wrap paths containing spaces in \`< >\`. When moving the document, take its image folders along.

Select the image line and set width and alignment in **More**. Set just the width to retain proportions. Use \`page_fit_contain\` to fit the remaining paper area.

Use \`align:right valign:top\` inside an image or video frame. The picture keeps its aspect ratio and moves only along an axis with extra space. Use \`margin_left:auto\` to move the frame to the right.`,
      zh: `桌面版先保存 \`.md\`，然后把图片拖入编辑区、粘贴图片或输入 \`![说明](文件名)\`。相对路径从文档目录开始。含空格的路径用 \`< >\` 包住。移动文档时一起移动图片文件夹。

选中图片所在行，在详细中指定宽度和对齐方式。只设置宽度便于保留比例。使用 \`page_fit_contain\` 可按比例缩放至纸张剩余区域。

用 \`align:right valign:top\` 将图片或视频对齐到框内右上角。保持宽高比，仅沿有空余空间的方向移动。用 \`margin_left:auto\` 将整个框移到右侧。`,
      ko: `데스크톱에서는 \`.md\` 파일부터 저장한다. 이미지를 편집기로 끌어 놓거나 붙여넣거나 \`![설명](파일명)\`을 입력한다. 상대 경로는 문서 폴더 기준이다. 공백이 있는 경로는 \`< >\`로 감싼다. 문서를 옮길 때 이미지 폴더도 함께 옮긴다.

이미지 줄을 선택하고 상세에서 너비와 배치를 정한다. 너비만 지정하면 비율을 유지하기 쉽다. 용지의 남은 공간에 비율을 유지해 맞추려면 \`page_fit_contain\`을 쓴다.

이미지나 동영상을 프레임 안의 오른쪽 위에 두려면 \`align:right valign:top\`을 쓴다. 비율을 유지하고 여유가 있는 방향으로만 이동한다. 프레임을 오른쪽에 두려면 \`margin_left:auto\`를 쓴다.`,
      vi: `Trên máy tính, lưu tệp \`.md\` trước. Kéo hoặc dán ảnh vào trình soạn thảo, hoặc nhập \`![Mô tả](./photos/image.png)\`. Đặt \`width\` ngay phía trên ảnh và kiểm tra đường dẫn tương đối với thư mục tài liệu.

Dùng \`align:right valign:top\` để căn ảnh hoặc video ở góc trên bên phải trong khung. Hình giữ tỷ lệ và chỉ di chuyển theo hướng còn chỗ trống. Dùng \`margin_left:auto\` để đẩy khung sang phải.`,
    },
    keywords: ["画像", "写真", "挿入", "drop", "paste", "image", "PNG", "JPEG", "SVG", "GIF", "WebP", "BMP", "路径", "이미지"],
    related: ["writing.insert", "media.samples", "media.video", "media.models", "media.diagrams", "param.width", "param.align", "param.valign", "paper.portable"],
    examples: [
      {
        code: `<!-- kmark width:68mm margin:0 auto radius:2mm shadow:sm -->
![Front panel](<photos/front panel.png>)`,
        result: {
          ja: "photos フォルダーに画像を置くと幅68 mm、角丸と影付きで中央に表示。",
          en: "With the file in photos, the centered image is 68 mm wide with rounded corners and a shadow.",
          zh: "图片放入 photos 文件夹后，以 68 mm 宽度居中显示，并带圆角和阴影。",
          ko: "photos 폴더에 이미지를 넣으면 너비 68mm, 둥근 모서리와 그림자가 있는 이미지가 가운데 표시된다.",
          vi: "Khi có tệp trong photos, ảnh rộng 68 mm, căn giữa, bo góc và có bóng.",
        },
        render: false,
      },
    ],
  },
  {
    id: "media.samples",
    parent: "media",
    title: { ja: "ダミーで紙面やテンプレートを試す", en: "Test page layouts with built-in samples", zh: "用示例素材测试版面和模板", ko: "예시 자료로 지면과 서식 파일 확인하기", vi: "Thử bố cục với tài nguyên mẫu" },
    body: {
      ja: `**挿入** → **ダミー** から種類を選ぶ。テキストは **文字数** と **言語** を指定する。**表示言語に合わせる** では kMark の言語を変えると本文も変わる。テンプレートの言語を固定するには日本語・英語・簡体字・繁体字・韓国語・ベトナム語から選ぶ。

カーソル位置に挿入する。文字を選んでから挿入すると選択範囲を置き換える。見出し、箇条書き、引用、表のセルに置いたり、本文の一部として太字や下線を付けたりできる。編集欄には指定だけが残る。

本文は内蔵の見本文を指定文字数（1～100,000文字）まで繰り返す。画像・動画・3Dモデルは各1種類を内蔵する。通常の素材と同様にサイズや配置を指定でき、印刷やポータブルHTMLにも反映される。`,
      en: `Choose **Insert** → **Samples** and select a type. For text, set **Characters** and **Language**. With **Follow app language**, switching kMark’s language changes the text. To keep a template in one language, choose Japanese, English, Simplified Chinese, Traditional Chinese, Korean or Vietnamese.

Insert at the cursor or select text to replace it. Use a sample in a heading, list, quote or table cell. Apply bold or underline to sample text just as you would to other words. Only the directive appears in the source.

Built-in samples repeat to the requested length, from 1 to 100,000 characters. One image, one video and one 3D model are included. Adjust their size and placement as you would for your own media. Samples appear in print and portable HTML.`,
      zh: `选择 **插入** → **示例素材** 并选择类型。文本可指定 **字符数** 和 **语言**。选择 **跟随界面语言** 后，切换 kMark 的语言会更换示例文本。也可以将模板固定为日语、英语、简体中文、繁体中文、韩语或越南语。

在光标处插入，或先选中文字再插入以替换选区。可以放在标题、列表、引用或表格单元格中，也能像普通文字一样加粗或添加下划线。源文档中仅保留指令。

内置示例文本会重复到指定长度（1 至 100,000 个字符）。内置一张图片、一个视频和一个 3D 模型。可像使用自己的素材一样设置尺寸与布局，也可打印或导出为便携 HTML。`,
      ko: `**삽입** → **예시 자료** 에서 유형을 고른다. 텍스트는 **글자 수** 와 **언어** 를 지정한다. **표시 언어 따르기** 를 선택하면 kMark의 표시 언어에 맞춰 본문이 바뀐다. 서식 파일 언어를 고정하려면 일본어, 영어, 중국어 간체, 중국어 번체, 한국어, 베트남어 중에서 고른다.

커서 위치에 삽입한다. 글자를 먼저 선택하면 선택한 부분을 바꾼다. 제목, 목록, 인용문이나 표의 셀에 넣을 수 있다. 일반 텍스트처럼 굵게 표시하거나 밑줄을 그을 수도 있다. 편집 영역에는 지시문만 남는다.

내장 예시 텍스트를 지정한 길이(1~100,000자)까지 반복한다. 이미지, 동영상, 3D 모델이 하나씩 내장되어 있다. 일반 미디어처럼 크기와 배치를 지정할 수 있고 인쇄와 휴대용 HTML에도 반영된다.`,
      vi: `Chọn **Chèn** → **Mẫu** rồi chọn loại tài nguyên. Với văn bản, đặt **Ký tự** và **Ngôn ngữ**. Chọn **Theo ngôn ngữ ứng dụng** để dùng ngôn ngữ hiện tại hoặc chọn riêng \`vi\` cho tiếng Việt. Văn bản lặp lại đến đủ 1–100.000 ký tự. Ảnh, video và mô hình 3D có sẵn hoạt động ngoại tuyến, khi in và khi xuất HTML độc lập.`,
    },
    keywords: ["dummy_text", "dummy_image", "dummy_movie", "dummy_3d", "ダミー", "見本", "サンプル", "samples", "模板", "예시"],
    related: ["writing.insert", "start.templates", "group.dummy", "param.dummy_text_lang", "paper.portable"],
    examples: [{
      code: `- **<!-- kmark dummy_text:120(lang:en) -->**
- <!-- kmark dummy_image:true width:90mm -->

<!-- kmark dummy_movie:true width:90mm -->
<!-- kmark dummy_3d:true height:60mm -->`,
      result: { ja: "英語120文字、海辺の画像、ヨットの動画、歯車の3Dモデルが並ぶ。", en: "The 120-character English sample is followed by the coast, the sailboat clip and the gears.", zh: "120 个英文字符后依次显示海岸图片、帆船视频和齿轮模型。", ko: "영어 120자 뒤에 해안 그림, 요트 동영상, 기어 모델이 이어진다.", vi: "Sau 120 ký tự tiếng Anh là ảnh bờ biển, video thuyền buồm và mô hình bánh răng." },
      render: false,
    }],
  },
  {
    id: "media.video",
    parent: "media",
    title: { ja: "動画と印刷用の静止画", en: "Video and print posters", zh: "视频与打印封面", ko: "동영상과 인쇄용 포스터", vi: "Video và ảnh đại diện khi in" },
    body: {
      ja: `動画も画像記法で参照する。再生できる形式は端末とコーデックに依存する。自動再生は \`video_muted:true\` を併用しても環境により止まることがある。

印刷時の静止画を \`video_poster_time:5s\` で選ぶ。別の画像を使うには \`video_poster:"poster.png"\`。両方ある場合は画像が優先される。`,
      en: `Reference a video with image syntax. Playback depends on device and codec support. Even with \`video_muted:true\`, autoplay can be blocked by the viewer.

Use \`video_poster_time:5s\` to select a still for printing, or supply a separate image with \`video_poster:"poster.png"\`. A supplied image takes priority.`,
      zh: `用图片写法引用视频。能否播放取决于设备和编解码器。即使设置 \`video_muted:true\`，查看器也可能阻止自动播放。

用 \`video_poster_time:5s\` 选择打印用的画面，或用 \`video_poster:"poster.png"\` 指定单独的图片。两者并存时优先使用图片。`,
      ko: `동영상도 이미지 표기로 참조한다. 재생 가능 여부는 기기와 코덱에 따라 다르다. \`video_muted:true\`를 설정해도 자동 재생이 차단될 수 있다.

인쇄용 장면은 \`video_poster_time:5s\`로 선택한다. 별도 이미지가 있으면 \`video_poster:"poster.png"\`로 지정한다. 둘 다 지정하면 이미지가 우선한다.`,
      vi: `Dùng cú pháp ảnh cho video. Khả năng phát tùy thuộc thiết bị và bộ giải mã. Dùng \`video_poster_time\` để chọn khung hình in hoặc \`video_poster\` để chỉ định tệp ảnh ưu tiên. Tự phát có thể yêu cầu tắt tiếng.`,
    },
    keywords: ["動画", "映像", "ポスター", "video", "autoplay", "mp4", "webm", "mov", "ogg", "m4v", "视频", "동영상"],
    related: ["param.video_poster", "param.video_poster_time", "param.video_autoplay", "paper.print"],
    examples: [
      {
        code: `<!-- kmark width:90mm video(muted:true loop:true poster_time:5s) -->
![Assembly](assembly.mp4)`,
        result: {
          ja: "動画は消音で繰り返し再生。静止画には5秒地点を使う。",
          en: "The clip loops silently on playback and uses its five-second frame for the poster.",
          zh: "视频静音循环播放，使用第 5 秒的画面作为封面。",
          ko: "음소거 상태로 반복 재생되며 5초 지점을 포스터로 쓴다.",
          vi: "Video phát lặp không tiếng và dùng khung hình ở giây thứ năm làm ảnh đại diện.",
        },
        render: false,
      },
    ],
  },
  {
    id: "media.models",
    parent: "media",
    title: { ja: "3Dを操作して視点を保存する", en: "Inspect a 3D model and save a view", zh: "操作三维模型并保存视角", ko: "3D 모델 조작과 시점 저장", vi: "Kiểm tra mô hình 3D và lưu góc nhìn" },
    body: {
      ja: `1. \`.glb\` を画像記法で1行に1モデルずつ置く。プレビューで左ドラッグは回転、ホイールは拡大縮小、中・右ドラッグは平行移動。モデルをクリックすると \`W A S D Q E\` でも移動できる。
2. モデル上で右クリックし **画角を保存**。編集欄にカメラ位置などが書き込まれる。1行に複数の候補がある場合は行を分け、プレビュー更新後に再試行する。**3D: Reset View** はこのモデル、**3D: Reset All Views** は全モデルの視点を戻す。
3. \`3d_controls:false\` は操作全体、\`3d_pan:false\` は平行移動を止める。\`3d_auto_rotate\` はカメラ、\`3d_turn_table\` はモデル自体を回す。`,
      en: `1. Insert one \`.glb\` per line using image syntax. Drag with the left button to rotate, scroll to zoom and drag with the middle or right button to pan. Click the model to move with \`W A S D Q E\`.
2. Right-click the model and choose **Save viewpoint**. Camera values appear in the source. If a line has several possible targets, separate them and wait for the preview to update before retrying. **3D: Reset View** restores this model’s view. **3D: Reset All Views** restores every model’s view.
3. \`3d_controls:false\` disables interaction. \`3d_pan:false\` disables panning. \`3d_auto_rotate\` moves the camera around the model. \`3d_turn_table\` rotates the model itself.`,
      zh: `1. 用图片写法插入 \`.glb\`，每行一个模型。左键拖动旋转，滚轮缩放，中键或右键拖动平移。点击模型后也可用 \`W A S D Q E\` 移动。
2. 右键点击模型，选择 **保存视角**。相机位置等参数会写入原文。若一行有多个可能的目标，请分行并等预览更新后重试。**3D: Reset View** 重置当前模型视角，**3D: Reset All Views** 重置所有模型视角。
3. \`3d_controls:false\` 禁用全部交互，\`3d_pan:false\` 禁用平移。\`3d_auto_rotate\` 让相机环绕模型，\`3d_turn_table\` 则旋转模型本身。`,
      ko: `1. 이미지 표기로 한 줄에 \`.glb\` 모델 하나를 넣는다. 왼쪽 버튼으로 끌어 회전하고 휠로 확대 및 축소하며 가운데나 오른쪽 버튼으로 끌어 평행 이동한다. 모델을 클릭하면 \`W A S D Q E\`로 이동할 수 있다.
2. 모델을 오른쪽 클릭해 **시점 저장**을 선택한다. 원문에 카메라 위치 등이 기록된다. 한 줄에 대상이 여러 개라면 줄을 나누고 미리 보기가 갱신된 뒤 다시 시도한다. **3D: Reset View**는 이 모델의 시점을, **3D: Reset All Views**는 모든 모델의 시점을 되돌린다.
3. \`3d_controls:false\`는 조작 전체를, \`3d_pan:false\`는 평행 이동을 막는다. \`3d_auto_rotate\`는 카메라를 돌리고 \`3d_turn_table\`은 모델 자체를 돌린다.`,
      vi: `Chèn mỗi tệp \`.glb\` trên một dòng bằng cú pháp ảnh. Kéo chuột trái để xoay và dùng con lăn để thu phóng. Chờ tải xong rồi chọn **Lưu góc nhìn**. Kiểm tra hướng bằng lưới và các trục.`,
    },
    keywords: ["3D", "画角", "視点", "ズーム", "GLB", "WebGL", "camera", "controls", "rotate", "zoom", "三维", "시점"],
    related: ["media.conversion", "param.3d_view", "param.3d_camera_position", "param.3d_controls"],
    examples: [
      {
        code: `<!-- kmark height:320px 3d(view:iso light_preset:studio grid:true axes:true) -->
![Housing](housing.glb)`,
        result: {
          ja: "housing.glb を斜めから表示し、グリッドと座標軸を表示。",
          en: "The viewer shows housing.glb at an angle with a grid and coordinate axes.",
          zh: "以斜视角展示 housing.glb，同时显示网格和坐标轴。",
          ko: "housing.glb를 비스듬히 보여 주고 격자와 좌표축을 표시한다.",
          vi: "Trình xem hiển thị housing.glb ở góc nghiêng cùng lưới và trục tọa độ.",
        },
        render: false,
      },
    ],
  },
  {
    id: "media.conversion",
    parent: "media",
    title: { ja: "3Dファイルの変換とキャッシュ", en: "Convert and cache models", zh: "转换与缓存模型", ko: "모델 변환 및 캐시", vi: "Chuyển đổi và lưu đệm mô hình" },
    body: {
      ja: `デスクトップ版では GLB は直接参照し、glTF・OBJ・STL・FBX は GLB に変換できる。glTF の外部バッファ、OBJ の MTL とテクスチャも参照先に置く。FBX は Assimp または Blender が必要。

\`3d_convert:auto\` は文書横の \`kmark-cache/models\` を再利用する。元ファイルや変換条件が違えば別の結果になる。\`force\` は再変換、\`never\` は変換停止。倍率、上方向、中心合わせは OBJ・STL 用。ブラウザで使う場合は読み込める GLB を用意する。`,
      en: `Desktop reads GLB directly and can convert glTF, OBJ, STL and FBX to GLB. Keep external glTF buffers, OBJ material libraries (MTL) and textures at their referenced paths. FBX needs Assimp or Blender.

\`3d_convert:auto\` reuses \`kmark-cache/models\` beside the document. Sources and conversion settings have distinct entries. Use \`force\` to refresh and \`never\` to skip conversion. Scale, up axis and centering apply to OBJ and STL. For a browser, supply an accessible GLB.`,
      zh: `桌面版可直接读取 GLB，也可把 glTF、OBJ、STL、FBX 转为 GLB。将 glTF 外部缓冲区、OBJ 的 MTL 材质库和纹理放在引用的位置。FBX 需要 Assimp 或 Blender。

\`3d_convert:auto\` 复用文档旁的 \`kmark-cache/models\`。源文件或转换设置不同会产生不同结果。\`force\` 强制刷新，\`never\` 跳过转换。缩放、向上轴和居中仅适用于 OBJ 和 STL。浏览器中请使用可访问的 GLB。`,
      ko: `데스크톱은 GLB를 직접 읽고 glTF, OBJ, STL, FBX를 GLB로 변환할 수 있다. glTF 외부 버퍼와 OBJ의 MTL 재질 파일 및 텍스처를 참조 위치에 둔다. FBX에는 Assimp 또는 Blender가 필요하다.

\`3d_convert:auto\`는 문서 옆 \`kmark-cache/models\`를 재사용한다. 원본이나 변환 조건이 다르면 별도 결과를 쓴다. \`force\`는 재변환하고 \`never\`는 변환을 건너뛴다. 배율, 위쪽 축, 중심 맞춤은 OBJ와 STL에만 적용된다. 브라우저에서는 접근 가능한 GLB를 준비한다.`,
      vi: `Ứng dụng máy tính đọc trực tiếp GLB và có thể chuyển glTF, OBJ, STL và FBX sang GLB. Giữ tệp phụ cạnh nguồn theo đường dẫn tham chiếu. Với OBJ và STL, kiểm tra tỷ lệ, trục hướng lên và vị trí tâm. Dùng \`3d_convert:force\` để tạo lại sau khi đổi nguồn.`,
    },
    keywords: ["変換", "scale", "3d_convert", "obj", "mtl", "gltf", "stl", "fbx", "cache", "转换", "변환"],
    related: ["media.models", "param.3d_convert", "param.3d_convert_up"],
    examples: [
      {
        code: `<!-- kmark 3d(convert:auto(scale:0.001 up:z center:true)) -->
![Bracket](models/bracket.stl)`,
        result: {
          ja: "Z軸が上のSTLを0.001倍し中心に合わせて変換。",
          en: "The Z-up STL is centered and scaled by 0.001 during conversion.",
          zh: "将 Z 轴向上的 STL 按 0.001 倍缩放并居中转换。",
          ko: "Z축이 위인 STL을 0.001배로 조정하고 중심을 맞춰 변환한다.",
          vi: "Mô hình STL có trục Z hướng lên được đưa về tâm và nhân tỷ lệ 0,001.",
        },
        render: false,
      },
    ],
  },
  {
    id: "media.diagrams",
    parent: "media",
    title: { ja: "Mermaid・PlantUML・Graphvizの図", en: "Mermaid, PlantUML and Graphviz", zh: "Mermaid、PlantUML 和 Graphviz 绘图", ko: "Mermaid, PlantUML, Graphviz 다이어그램", vi: "Mermaid, PlantUML và Graphviz" },
    body: {
      ja: `コードフェンスの言語名を \`mermaid\`、\`plantuml\`、\`dot\` にして空行に挿入する。下の例は1つずつ試す。図の幅・配置はフェンス直前の行で指定する。Mermaid のガント図は日付とタスクの単位を先に確認し、詳細でバーの高さや間隔を調整する。

PlantUML の同梱ライブラリはオフラインで使える。サイドバーの **著作権とライセンス** で「PlantUML · Libraries」を開くと、利用可能な素材と利用条件を確認できる。未同梱のライブラリは自動取得しない。

PlantUML の再取得はメニューの **PlantUMLを再生成**。外部リソースを使うときは **PlantUML HTTPS Host** で必要なホストだけを許可する。`,
      en: `Use a fenced code block labeled \`mermaid\`, \`plantuml\` or \`dot\` on a blank line. Try the examples individually. Set width and alignment directly above the fence. For a Mermaid Gantt chart, check date and task units first, then adjust bar dimensions and spacing under **More**.

Bundled PlantUML libraries work offline. Open **Copyright and licenses** in the sidebar and select “PlantUML · Libraries” for a list of assets and their terms. Missing libraries are never downloaded automatically.

Choose **Regenerate PlantUML** to refresh a diagram. If it uses external resources, allow only the required hosts under **PlantUML HTTPS Host**.`,
      zh: `在空行插入语言为 \`mermaid\`、\`plantuml\` 或 \`dot\` 的围栏代码块。逐个尝试下方示例。在围栏上一行设置宽度和对齐方式。制作 Mermaid 甘特图时，先检查日期和任务单位，再在详细中调整条形高度和间距。

内置 PlantUML 库可离线使用。在侧边栏打开 **版权和许可证**，选择“PlantUML · Libraries”查看素材和使用条款。缺少的库不会自动下载。

用 **重新生成 PlantUML** 刷新图表。需要外部资源时，仅在 **PlantUML HTTPS Host** 中允许必要的主机。`,
      ko: `빈 줄에 언어가 \`mermaid\`, \`plantuml\` 또는 \`dot\`인 코드 블록을 넣는다. 아래 예제를 하나씩 시도한다. 코드 블록 바로 위에서 너비와 배치를 지정한다. Mermaid 간트 차트는 날짜와 작업 단위를 먼저 확인한 뒤 상세에서 막대 높이와 간격을 조정한다.

내장 PlantUML 라이브러리는 오프라인에서 쓸 수 있다. 사이드바의 **저작권 및 라이선스**에서 “PlantUML · Libraries”를 선택하면 포함된 자료와 이용 조건을 확인할 수 있다. 누락된 라이브러리는 자동으로 다운로드하지 않는다.

**PlantUML 다시 생성**으로 갱신한다. 외부 리소스가 필요하면 **PlantUML HTTPS Host**에서 필요한 호스트만 허용한다.`,
      vi: `Tạo khối mã với nhãn \`mermaid\`, \`plantuml\` hoặc \`dot\`. Đặt chỉ thị định dạng sơ đồ ngay phía trên khối mã. Kiểm tra cú pháp khi kết xuất thất bại. Dùng **Tạo lại PlantUML** để cập nhật sơ đồ sau khi sửa tài nguyên.`,
    },
    keywords: ["図", "図表", "フローチャート", "ガント図", "シーケンス図", "diagrams", "flowchart", "graphviz", "dot", "mermaid", "gantt", "PlantUML", "图表", "다이어그램"],
    related: ["writing.code", "param.mermaid_theme", "param.mermaid_gantt_bar_gap", "paper.portable"],
    examples: [
      {
        code: `<!-- kmark width:100mm margin:0 auto -->
\`\`\`mermaid
flowchart LR
  A[Draft] --> B{Approved?}
  B -->|Yes| C[Print]
  B -->|No| A
\`\`\``,
        result: {
          ja: "承認で印刷、差し戻しで原稿へ戻るフロー図。",
          en: "An approved draft goes to print. A rejected draft loops back for revision.",
          zh: "获批后打印，退回时返回草稿。",
          ko: "승인 시 인쇄하고 반려 시 초안으로 돌아가는 흐름도다.",
          vi: "Bản nháp được duyệt chuyển sang in. Bản bị từ chối quay lại bước chỉnh sửa.",
        },
        render: false,
      },
      {
        code: `\`\`\`plantuml
@startuml
Editor -> Reviewer: Draft 2
Reviewer --> Editor: Approved
@enduml
\`\`\``,
        result: {
          ja: "編集者と確認者のやりとりを示すシーケンス図。",
          en: "A sequence diagram shows the editor requesting and receiving approval.",
          zh: "时序图显示编辑提交草稿并收到批准。",
          ko: "편집자와 검토자가 승인을 요청하고 응답하는 순서도다.",
          vi: "Sơ đồ tuần tự thể hiện yêu cầu phê duyệt và phản hồi cho người soạn.",
        },
        render: false,
      },
      {
        code: `\`\`\`dot
digraph Build {
  rankdir=LR;
  Source -> Preview -> Print;
}
\`\`\``,
        result: {
          ja: "原文、プレビュー、印刷を左から右に結ぶ。",
          en: "Source, Preview and Print are connected from left to right.",
          zh: "从左到右依次连接原文、预览和打印。",
          ko: "원문, 미리 보기, 인쇄가 왼쪽에서 오른쪽으로 연결된다.",
          vi: "Source, Preview và Print nối với nhau từ trái sang phải.",
        },
        render: false,
      },
    ],
  },
];
