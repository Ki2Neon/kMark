type Copy = { readonly label: string; readonly description: string; readonly result: string };
type Entry = Readonly<Record<"zh" | "ko" | "vi", Copy>>;

function entry(zh: string, zhDescription: string, zhResult: string, ko: string, koDescription: string, koResult: string,
  vi: string, viDescription: string, viResult: string): Entry {
  return {
    zh: { label: zh, description: zhDescription, result: zhResult },
    ko: { label: ko, description: koDescription, result: koResult },
    vi: { label: vi, description: viDescription, result: viResult },
  };
}

function spacingSide(side: string, zh: string, ko: string, vi: string): Record<string, Entry> {
  return {
    ["margin_" + side]: entry(
      zh + "外边距", "只覆盖 margin 的" + zh + "侧值。", zh + "侧外边距为 8 px。",
      ko + " 바깥 여백", "margin의 " + ko + " 값만 덮어쓴다.", ko + " 바깥 여백이 8px로 설정된다.",
      "Lề " + vi, "Chỉ thay giá trị margin ở cạnh " + vi + ".", "Lề " + vi + " là 8 px.",
    ),
    ["padding_" + side]: entry(
      zh + "内边距", "只覆盖 padding 的" + zh + "侧值。", zh + "侧内边距为 8 px。",
      ko + " 안쪽 여백", "padding의 " + ko + " 값만 덮어쓴다.", ko + " 안쪽 여백이 8px로 설정된다.",
      "Khoảng đệm " + vi, "Chỉ thay giá trị padding ở cạnh " + vi + ".", "Khoảng đệm " + vi + " là 8 px.",
    ),
  };
}

function innerPadding(direction: string, zh: string, ko: string, vi: string): Record<string, Entry> {
  const fields: Record<string, Entry> = {};
  for (const [key, chinese, korean, vietnamese] of [
    ["page_header", "页眉", "머리글", "đầu trang"],
    ["page_footer", "页脚", "바닥글", "chân trang"],
    ["table_cell", "单元格", "셀", "ô"],
  ]) {
    if (key === "table_cell" && (direction === "x" || direction === "y")) continue;
    fields[key + "_padding_" + direction] = entry(
      chinese + zh + "内边距", "设置" + chinese + "的" + zh + "内边距。", chinese + "的" + zh + "内边距为 2 mm。",
      korean + " " + ko + " 안쪽 여백", korean + "의 " + ko + " 안쪽 여백을 지정한다.", korean + "의 " + ko + " 안쪽 여백이 2mm가 된다.",
      "Đệm " + vi + " của " + vietnamese, "Đặt khoảng đệm " + vi + " của " + vietnamese + ".", "Khoảng đệm " + vi + " của " + vietnamese + " là 2 mm.",
    );
  }
  if (direction !== "y") {
    const horizontal = ["x", "left", "right"].includes(direction);
    fields["mermaid_gantt_bar_padding_" + direction] = entry(
      "任务条" + zh + "内边距", horizontal ? "以像素为单位。放不下的标签会移到条形外。" : "自动计算任务条高度时计入此边距。", "任务条" + zh + "预留 6 px。",
      "작업 막대 " + ko + " 안쪽 여백", horizontal ? "픽셀 단위로 지정한다. 공간이 부족하면 이름을 막대 밖에 표시한다." : "막대 높이를 자동 계산할 때 이 여백을 더한다.", "막대 " + ko + "에 6px을 확보한다.",
      "Đệm " + vi + " của thanh", horizontal ? "Đặt theo pixel. Nhãn không vừa sẽ chuyển ra ngoài thanh." : "Tính cả khoảng đệm này khi tự động đặt chiều cao thanh.", "Thanh có khoảng đệm " + vi + " là 6 px.",
    );
  }
  return fields;
}

function spacingAxis(axis: string, zh: string, ko: string, vi: string): Record<string, Entry> {
  return {
    ["margin_" + axis]: entry(
      zh + "外边距", "同时设置" + zh + "外边距。", zh + "外边距均为 8 px。",
      ko + " 바깥 여백", ko + " 바깥 여백을 함께 지정한다.", ko + " 바깥 여백이 각각 8px이 된다.",
      "Lề ngoài " + vi, "Đặt đồng thời lề ngoài " + vi + ".", "Lề ngoài " + vi + " đều là 8 px.",
    ),
    ["padding_" + axis]: entry(
      zh + "内边距", "同时设置" + zh + "内边距。", zh + "内边距均为 8 px。",
      ko + " 안쪽 여백", ko + " 안쪽 여백을 함께 지정한다.", ko + " 안쪽 여백이 각각 8px이 된다.",
      "Khoảng đệm " + vi, "Đặt đồng thời khoảng đệm " + vi + ".", "Khoảng đệm " + vi + " đều là 8 px.",
    ),
    ["page_margin_" + axis]: entry(
      zh + "页边距", "同时设置" + zh + "页边距。", zh + "页边距均为 15 mm。",
      "용지 " + ko + " 여백", "용지 " + ko + " 여백을 함께 지정한다.", "용지 " + ko + " 여백이 각각 15mm가 된다.",
      "Lề trang " + vi, "Đặt đồng thời lề trang " + vi + ".", "Lề trang " + vi + " đều là 15 mm.",
    ),
    ["page_number_margin_" + axis]: entry(
      "页码" + zh + "边距", "设置页码到页面" + zh + "边缘的距离。", "页码距对应边缘 10 mm。",
      "쪽 번호 " + ko + " 여백", "쪽 번호와 용지 " + ko + " 가장자리 사이의 거리를 지정한다.", "쪽 번호가 해당 가장자리에서 10mm 떨어진다.",
      "Lề số trang " + vi, "Đặt khoảng cách từ số trang đến mép " + vi + ".", "Số trang cách mép tương ứng 10 mm.",
    ),
  };
}

export const translations: Readonly<Record<string, Entry>> = {
  dummy_text: entry(
    "示例文本", "循环显示内置的示例文本，直至达到指定字数。", "以界面语言显示 400 个字符。",
    "예시 텍스트", "내장 예시 텍스트를 지정한 글자 수까지 반복한다.", "표시 언어로 본문 400자를 표시한다.",
    "Văn bản mẫu", "Lặp lại văn bản có sẵn đến đủ số ký tự yêu cầu.", "Hiện 400 ký tự theo ngôn ngữ giao diện.",
  ),
  dummy_text_lang: entry(
    "示例文本语言", "指定示例文本的语言。", "无论界面语言如何，都显示 400 个英文字符。",
    "예시 텍스트 언어", "예시 텍스트 언어를 지정한다.", "표시 언어와 관계없이 영어로 400자를 표시한다.",
    "Ngôn ngữ văn bản mẫu", "Chọn ngôn ngữ riêng cho văn bản mẫu.", "Mẫu gồm 400 ký tự tiếng Anh.",
  ),
  dummy_image: entry(
    "示例图片", "插入内置的海岸和灯塔插图。", "显示海岸和灯塔。",
    "예시 이미지", "해안과 등대 그림을 삽입한다.", "해안과 등대 그림이 표시된다.",
    "Ảnh mẫu", "Chèn hình minh họa ngọn hải đăng.", "Hiện bờ biển và ngọn hải đăng.",
  ),
  dummy_movie: entry(
    "示例视频", "插入无声帆船视频。", "可离线播放帆船视频。",
    "예시 동영상", "소리 없는 요트 동영상을 삽입한다.", "오프라인에서 요트 동영상을 재생할 수 있다.",
    "Video mẫu", "Chèn video thuyền buồm không tiếng.", "Có thể xem thuyền buồm khi ngoại tuyến.",
  ),
  dummy_3d: entry(
    "示例 3D 模型", "插入齿轮模型。", "可旋转两个齿轮的 3D 模型。",
    "예시 3D 모델", "기어 모델을 삽입한다.", "두 기어의 3D 모델을 회전할 수 있다.",
    "Mô hình 3D mẫu", "Chèn một cặp bánh răng.", "Có thể xoay mô hình hai bánh răng.",
  ),
  align: entry(
    "块内水平对齐", "设置块内文字、图片或视频的水平对齐方式。", "Sample 靠段落右边缘对齐。",
    "블록 안의 가로 정렬", "블록 안에서 글자, 이미지, 동영상을 가로로 정렬한다.", "Sample이 문단 오른쪽에 맞춰진다.",
    "Căn ngang trong khối", "Căn ngang chữ, ảnh hoặc video trong khối.", "Sample được căn phải.",
  ),
  valign: entry(
    "块内垂直对齐", "调整内容在块内的垂直位置。图片和视频使用 stretch 时保持宽高比并居中。", "文字在高 64 px 的框内垂直居中。",
    "블록 안 세로 정렬", "블록 안에서 내용의 세로 위치를 조절한다. 이미지와 동영상에서 stretch는 비율을 유지하고 가운데 정렬한다.", "높이 64px인 상자의 세로 중앙에 글자가 배치된다.",
    "Căn dọc", "Căn dọc nội dung trong khối. Với ảnh và video, stretch giữ tỷ lệ và căn giữa.", "Chữ nằm giữa khối cao 64 px.",
  ),
  layout_align: entry(
    "块的水平位置", "设置整个块在 ratio 分区中的水平位置。可在单个块前覆盖起始行的设置。", "A 和 B 分别位于各自分区的右侧。",
    "블록의 가로 위치", "ratio로 나눈 칸에서 블록 전체를 가로로 배치한다. 블록 바로 위의 설정이 시작 줄보다 우선한다.", "A와 B가 각각 자기 칸의 오른쪽 끝에 놓인다.",
    "Vị trí ngang của khối", "Đặt cả khối theo chiều ngang trong ô chia bằng ratio. Thiết lập riêng ưu tiên hơn dòng mở.", "A và B nằm sát cạnh phải của từng ô.",
  ),
  layout_valign: entry(
    "块的垂直位置", "设置整个块在 ratio 分区中的垂直位置。用 valign 对齐块内的内容。", "A 和 B 在各自分区中垂直居中。",
    "블록의 세로 위치", "ratio로 나눈 칸에서 블록 전체를 세로로 배치한다. 내부 콘텐츠는 valign으로 정렬한다.", "A와 B가 각각 자기 칸의 세로 중앙에 놓인다.",
    "Vị trí dọc của khối", "Đặt cả khối theo chiều dọc trong ô chia bằng ratio. Dùng valign để căn nội dung bên trong.", "A và B nằm giữa từng ô theo chiều dọc.",
  ),
  page_valign: entry(
    "页面垂直位置", "将块放在当前页正文区域内指定的高度。", "纸张视图中签名位于正文区底部。",
    "용지 내 세로 위치", "현재 페이지의 본문 영역에서 블록의 세로 위치를 정한다.", "용지 보기에서 서명란이 본문 영역 아래쪽에 놓인다.",
    "Căn dọc trên trang", "Đặt vị trí nội dung trong vùng văn bản trên giấy.", "Chữ ký nằm cuối vùng văn bản.",
  ),
  toc: entry(
    "目录", "根据当前位置之后的标题生成目录。", "目录列出 Overview 和 Details。",
    "목차", "현재 위치 다음에 나오는 제목으로 목차를 만든다.", "목차에 Overview와 Details가 표시된다.",
    "Mục lục", "Tạo danh sách từ các tiêu đề tiếp theo.", "Mục lục gồm Overview và Details.",
  ),
  toc_depth: entry(
    "目录最深级别", "设置目录收录的最深标题级别。", "目录含一、二级标题，省略三级标题 Note。",
    "목차 마지막 단계", "목차에 포함할 가장 깊은 제목 단계를 정한다.", "1단계와 2단계는 표시되고 3단계 Note는 제외된다.",
    "Cấp cuối mục lục", "Giới hạn cấp sâu nhất được đưa vào mục lục.", "Gồm cấp 1 và 2, bỏ qua Note cấp 3.",
  ),
  toc_min_depth: entry(
    "目录起始级别", "指定从哪一级标题开始生成目录。", "目录从二级标题 Details 开始。",
    "목차 시작 단계", "목차에 포함할 첫 제목 단계를 정한다.", "2단계 제목 Details부터 목차에 표시된다.",
    "Cấp đầu mục lục", "Chọn cấp bắt đầu đưa vào mục lục.", "Mục lục bắt đầu từ Details cấp 2.",
  ),
  toc_title: entry(
    "目录标题", "设置目录列表上方的标题。", "目录上方显示 Contents。",
    "목차 제목", "목차 위에 표시할 제목을 지정한다.", "목록 위에 Contents가 표시된다.",
    "Tiêu đề mục lục", "Đặt dòng tiêu đề trên danh sách.", "Contents hiện phía trên danh sách.",
  ),
  toc_ordered: entry(
    "目录编号", "为目录中同一级别的条目编号。", "同级条目依次标为 1、2。",
    "목차 번호", "목차의 같은 단계에 있는 항목에 번호를 붙인다.", "같은 단계의 제목에 1, 2 순서로 번호가 붙는다.",
    "Đánh số mục lục", "Đánh số các mục cùng cấp.", "Hai mục cùng cấp mang số 1 và 2.",
  ),
  toc_links: entry(
    "目录链接", "控制目录条目是否链接到对应标题。", "目录条目显示为纯文字，不含链接。",
    "목차 링크", "목차 항목에서 해당 제목으로 이동하는 링크를 설정한다.", "목차 항목이 링크 없이 글자로만 표시된다.",
    "Liên kết mục lục", "Bật liên kết đến từng tiêu đề.", "Các mục chỉ có chữ, không có liên kết.",
  ),
  heading_number: entry(
    "标题编号", "为指定范围内的标题自动编号。", "Overview 前为 1.，Details 前为 1.1。",
    "제목 번호", "범위 안에 있는 제목에 자동으로 번호를 붙인다.", "Overview 앞에 1., Details 앞에 1.1이 붙는다.",
    "Đánh số tiêu đề", "Thêm số thứ tự theo cấp tiêu đề.", "Overview bắt đầu bằng 1. và Details bằng 1.1.",
  ),
  heading_number_from: entry(
    "编号起始级别", "设置开始编号的 Markdown 标题级别。", "Overview 不编号，从 Details 开始编号。",
    "번호 시작 단계", "번호를 붙이기 시작할 Markdown 제목 단계를 정한다.", "Overview에는 번호가 없고 Details부터 번호가 붙는다.",
    "Cấp bắt đầu đánh số", "Chọn cấp tiêu đề đầu tiên được đánh số.", "Bắt đầu đánh số từ Details, bỏ qua Overview.",
  ),
  heading_number_depth: entry(
    "编号层数", "设置从起始级别算起的编号层数。", "仅一、二级标题带编号，Note 无编号。",
    "번호 단계 수", "시작 단계를 포함해 번호를 표시할 단계 수를 정한다.", "1단계와 2단계에만 번호가 붙고 Note에는 붙지 않는다.",
    "Độ sâu đánh số", "Chọn số cấp tiêu đề cần đánh số.", "Cấp 1 và 2 có số, Note không có số.",
  ),
  heading_number_pattern: entry(
    "标题编号格式", "选择标题编号的分隔符和显示形式。", "Details 的编号为 1-1。",
    "제목 번호 형식", "제목 번호의 구분 기호와 표시 방식을 선택한다.", "Details의 번호가 1-1로 표시된다.",
    "Mẫu số tiêu đề", "Chọn cách biểu diễn số phân cấp.", "Details mang số 1-1.",
  ),
  width: entry(
    "宽度", "设置块的宽度。fit 随内容调整，page_fit 延伸到正文右边缘，page_fit_contain 等比缩放以适应剩余空间。", "方框占父级宽度的 60%。",
    "너비", "블록 너비를 정한다. fit은 내용, page_fit은 본문 오른쪽까지 남은 공간, page_fit_contain은 비율을 유지한 최대 크기에 맞춘다.", "상자가 부모 영역 너비의 60%를 차지한다.",
    "Chiều rộng", "Đặt độ rộng khối. fit theo nội dung, page_fit đến lề phải, page_fit_contain giữ tỷ lệ.", "Khối rộng 60% phần tử chứa.",
  ),
  height: entry(
    "高度", "设置块的高度。fit 随内容调整，page_fit 延伸到正文下边缘，page_fit_contain 等比缩放以适应剩余空间。", "Sample 所在方框高 64 px。",
    "높이", "블록 높이를 정한다. fit은 내용, page_fit은 본문 아래쪽까지 남은 공간, page_fit_contain은 비율을 유지한 최대 크기에 맞춘다.", "Sample이 들어 있는 상자의 높이가 64px이다.",
    "Chiều cao", "Đặt chiều cao khối. fit theo nội dung, page_fit đến lề dưới, page_fit_contain giữ tỷ lệ.", "Khung Sample cao 64 px.",
  ),
  border_size: entry(
    "边框粗细", "设置块周围边框的线宽。", "边框宽 2 px。",
    "테두리 두께", "블록 외곽선의 두께를 정한다.", "블록에 두께 2px의 테두리가 생긴다.",
    "Độ dày viền", "Đặt độ dày đường viền khối.", "Khối có viền dày 2 px.",
  ),
  border_color: entry(
    "边框颜色", "设置块的边框颜色。", "边框变为蓝色。",
    "테두리 색", "블록 테두리의 색을 정한다.", "테두리가 파란색으로 바뀐다.",
    "Màu viền", "Chọn màu đường viền khối.", "Đường viền chuyển sang màu xanh lam.",
  ),
  border_style: entry(
    "边框样式", "选择边框线型或移除边框。", "Sample 周围显示虚线。",
    "테두리 모양", "테두리 선의 모양을 선택하거나 선을 제거한다.", "Sample 주위에 파선이 표시된다.",
    "Kiểu viền", "Chọn kiểu nét hoặc bỏ đường viền.", "Sample có viền nét đứt.",
  ),
  radius: entry(
    "圆角半径", "调整块的圆角大小。", "方框四角的圆角半径为 8 px。",
    "모서리 반경", "블록 모서리를 둥글게 만든다.", "네 모서리가 반경 8px로 둥글어진다.",
    "Bán kính góc", "Bo tròn các góc khối.", "Bốn góc có bán kính 8 px.",
  ),
  block_background: entry(
    "块背景色", "填充整个块或媒体框的背景。", "淡蓝色背景覆盖整个块。",
    "블록 배경색", "블록이나 미디어 프레임 전체의 배경을 채운다.", "블록 전체가 연한 파란색으로 채워진다.",
    "Nền khối", "Tô nền toàn bộ khối hoặc khung phương tiện.", "Toàn khối có nền xanh nhạt.",
  ),
  opacity: entry(
    "不透明度", "同时调整块及其内容的不透明度。", "边框和文字的不透明度均为 60%。",
    "불투명도", "블록과 내용의 불투명도를 함께 조절한다.", "테두리와 글자의 불투명도가 모두 60%가 된다.",
    "Độ mờ đục", "Đặt độ mờ đục chung cho khối và nội dung.", "Chữ và viền có độ mờ đục 60%.",
  ),
  rotate: entry(
    "旋转角度", "旋转整个块，省略单位时按度数计算。", "方框与文字逆时针旋转 5 度。",
    "회전 각도", "블록을 회전한다. 단위가 없으면 도 단위로 해석한다.", "상자와 글자가 시계 반대 방향으로 5도 기울어진다.",
    "Góc xoay", "Xoay khối theo góc đã cho. Số không có đơn vị được tính bằng độ.", "Khối và chữ xoay ngược chiều kim đồng hồ 5 độ.",
  ),
  shadow: entry(
    "阴影", "选择预设阴影或指定偏移、模糊和颜色。", "方框带中等阴影。",
    "그림자", "기본 그림자를 선택하거나 위치, 흐림, 색을 지정한다.", "상자에 중간 크기의 그림자가 생긴다.",
    "Đổ bóng", "Chọn kiểu bóng cho khung.", "Khung có bóng cỡ vừa.",
  ),
  margin: entry(
    "外边距", "设置块边框外侧的空白。", "框外上下各 8 px，左右各 16 px。",
    "바깥 여백", "테두리 바깥의 여백을 지정한다.", "바깥 여백이 위아래 8px, 좌우 16px로 설정된다.",
    "Lề ngoài", "Đặt khoảng trống ngoài khối.", "Lề trên dưới 8 px, trái phải 16 px.",
  ),
  padding: entry(
    "内边距", "设置内容与边框之间的空白。", "框内上下各 8 px，左右各 16 px。",
    "안쪽 여백", "내용과 테두리 사이에 여백을 둔다.", "안쪽 여백이 위아래 8px, 좌우 16px로 설정된다.",
    "Khoảng đệm", "Đặt khoảng trống trong khối.", "Nội dung cách trên dưới 8 px và hai bên 16 px.",
  ),
  ...spacingSide("top", "上", "위쪽", "trên"),
  ...spacingSide("right", "右", "오른쪽", "phải"),
  ...spacingSide("bottom", "下", "아래쪽", "dưới"),
  ...spacingSide("left", "左", "왼쪽", "trái"),
  ...spacingAxis("x", "左右", "좌우", "trái và phải"),
  ...spacingAxis("y", "上下", "상하", "trên và dưới"),
  ...innerPadding("top", "上", "위쪽", "trên"),
  ...innerPadding("right", "右", "오른쪽", "phải"),
  ...innerPadding("bottom", "下", "아래쪽", "dưới"),
  ...innerPadding("left", "左", "왼쪽", "trái"),
  ...innerPadding("x", "左右", "좌우", "trái và phải"),
  ...innerPadding("y", "上下", "상하", "trên và dưới"),
  video_autoplay: entry(
    "自动播放", "请求在视频加载后自动播放。", "浏览器允许时，视频会静音播放。",
    "자동 재생", "동영상을 불러오면 자동으로 재생하도록 요청한다.", "브라우저에서 허용하면 음소거 상태로 재생된다.",
    "Tự phát video", "Yêu cầu phát video khi tải.", "Video tắt tiếng tự phát nếu trình duyệt cho phép.",
  ),
  video_muted: entry(
    "静音", "让视频以静音状态开始播放。", "视频刚开始播放时没有声音。",
    "음소거", "동영상 재생을 시작할 때 소리를 끈다.", "재생 시작 시 소리가 나지 않는다.",
    "Tắt tiếng video", "Tắt âm thanh lúc bắt đầu phát.", "Video bắt đầu không có tiếng.",
  ),
  video_loop: entry(
    "循环播放", "播放结束时从头再播。", "视频到结尾后重新播放。",
    "반복 재생", "동영상이 끝나면 다시 재생한다.", "마지막 장면이 끝나면 처음으로 돌아간다.",
    "Lặp video", "Phát lại khi hết video.", "Video tự phát lại từ đầu.",
  ),
  video_poster: entry(
    "视频封面", "设置播放前显示的静态图片。", "播放前显示 poster.png。",
    "동영상 표지", "재생 전에 표시할 정지 이미지를 정한다.", "재생 전에 poster.png가 표시된다.",
    "Ảnh đại diện video", "Chọn ảnh hiển thị trước khi phát.", "Trình phát hiện poster.png.",
  ),
  video_poster_time: entry(
    "封面时间点", "选择一帧视频画面作为封面。", "使用视频第 5 秒的画面。",
    "표지 시점", "동영상에서 표지로 사용할 장면을 고른다.", "5초 지점의 화면이 표지로 표시된다.",
    "Thời điểm lấy ảnh", "Chọn khung hình làm ảnh đại diện.", "Dùng khung hình ở giây thứ năm.",
  ),
  "3d_view": entry(
    "初始视角", "选择观察模型的基本方向。", "从正面观察模型。",
    "초기 시점", "모델을 바라볼 방향을 고른다.", "모델 정면이 표시된다.",
    "Góc nhìn 3D", "Chọn hướng nhìn ban đầu.", "Mô hình hiện từ phía trước.",
  ),
  "3d_projection": entry(
    "投影方式", "选择透视投影或正交投影。", "远处的部分保持原有比例，平行边仍然平行。",
    "투영 방식", "원근 투영과 직교 투영 중 하나를 고른다.", "평행선이 평행하게 유지되고 먼 부분도 같은 비율로 보인다.",
    "Phép chiếu", "Chọn phép chiếu phối cảnh hoặc song song.", "Cạnh song song vẫn song song, vật ở xa giữ nguyên tỷ lệ.",
  ),
  "3d_fov": entry(
    "视野角", "以度为单位设置透视相机的视野角。", "透视相机的视野角为 35 度。",
    "시야각", "원근 카메라의 시야각을 도 단위로 지정한다.", "시야각이 35도가 된다.",
    "Trường nhìn", "Đặt góc nhìn của camera phối cảnh.", "Góc nhìn là 35 độ.",
  ),
  "3d_camera_yaw": entry(
    "相机水平角", "指定相机绕模型的水平角度。", "水平角为 45 度。",
    "카메라 수평각", "모델 주위에서 카메라의 수평 각도를 정한다.", "수평각이 45도가 된다.",
    "Góc ngang camera", "Xoay camera theo chiều ngang.", "Góc ngang là 45 độ.",
  ),
  "3d_camera_pitch": entry(
    "相机俯仰角", "指定相机的上下角度。", "俯仰角为 25 度。",
    "카메라 상하각", "카메라의 상하 각도를 지정한다.", "상하각이 25도가 된다.",
    "Góc dọc camera", "Điều chỉnh góc nâng camera.", "Góc dọc là 25 độ.",
  ),
  "3d_camera_distance": entry(
    "相机距离", "设置相机与模型中心之间的距离。", "相机到模型中心的距离为 3。",
    "카메라 거리", "모델 중심과 카메라 사이의 거리를 설정한다.", "모델 중심에서 카메라까지의 거리가 3이 된다.",
    "Khoảng cách camera", "Đặt khoảng cách từ camera đến tâm mô hình.", "Khoảng cách là 3.",
  ),
  "3d_camera_position": entry(
    "相机位置", "用三个坐标直接指定相机位置。", "相机位于 (1, 2, 3)。",
    "카메라 위치", "좌표 세 개로 카메라 위치를 지정한다.", "카메라가 (1, 2, 3)에 놓인다.",
    "Vị trí camera", "Đặt tọa độ camera.", "Camera nằm tại (1, 2, 3).",
  ),
  "3d_camera_target": entry(
    "相机注视点", "设置相机朝向的空间坐标。", "相机朝向 (0, 1, 0)。",
    "카메라 주시점", "카메라가 바라보는 지점의 좌표를 정한다.", "카메라가 (0, 1, 0)을 바라본다.",
    "Điểm nhìn", "Đặt tọa độ đích của camera.", "Camera hướng tới (0, 1, 0).",
  ),
  "3d_camera_zoom": entry(
    "相机倍率", "设置相机的初始缩放倍数。", "初始倍率为 1.5 倍。",
    "카메라 배율", "카메라의 초기 확대 배율을 지정한다.", "처음에 1.5배로 확대된다.",
    "Độ phóng đại", "Chọn độ phóng đại ban đầu.", "Mô hình phóng to 1,5 lần.",
  ),
  "3d_light_preset": entry(
    "光照预设", "为模型选择光照方案。", "模型使用摄影棚灯光。",
    "조명 설정", "모델에 사용할 조명 환경을 선택한다.", "모델에 스튜디오 조명이 적용된다.",
    "Chiếu sáng", "Chọn cách chiếu sáng mô hình.", "Hiện ánh sáng phòng chụp.",
  ),
  "3d_controls": entry(
    "交互控制", "开启或关闭查看器的视角操作。", "鼠标和触摸操作均无法改变视角。",
    "보기 조작", "뷰어에서 시점 조작을 허용할지 정한다.", "마우스와 터치로 시점을 바꿀 수 없다.",
    "Điều khiển 3D", "Bật thao tác bằng chuột và cảm ứng.", "Chuột và cảm ứng bị vô hiệu hóa.",
  ),
  "3d_rotate": entry(
    "交互旋转", "允许用户绕模型旋转视角。", "无法拖动旋转视角。",
    "회전 허용", "사용자가 모델 주위를 회전하며 볼 수 있게 한다.", "드래그로 시점을 회전할 수 없다.",
    "Xoay góc nhìn", "Cho phép kéo để xoay camera.", "Kéo không làm thay đổi góc nhìn.",
  ),
  "3d_zoom": entry(
    "交互缩放", "允许用户放大或缩小模型。", "滚轮和双指缩放被禁用。",
    "확대 및 축소 허용", "모델을 확대하거나 축소할 수 있게 한다.", "휠과 두 손가락으로 배율을 바꿀 수 없다.",
    "Thu phóng", "Cho phép dùng con lăn hoặc chụm ngón tay.", "Không thể thu phóng bằng các cử chỉ này.",
  ),
  "3d_pan": entry(
    "交互平移", "允许上下左右平移视图。", "平移操作被禁用。",
    "이동 허용", "화면을 상하좌우로 이동할 수 있게 한다.", "화면 이동이 비활성화된다.",
    "Di chuyển góc nhìn", "Cho phép dịch chuyển khung nhìn.", "Không thể dịch chuyển khung nhìn.",
  ),
  "3d_auto_rotate_speed": entry(
    "相机环绕速度", "调整相机自动环绕模型的速度。", "相机按速度设置 1.5 环绕模型。",
    "자동 회전 속도", "모델 주위를 도는 카메라의 속도를 조절한다.", "카메라 회전 속도가 1.5로 설정된다.",
    "Tốc độ xoay camera", "Đặt tốc độ camera quay quanh mô hình.", "Camera quay với tốc độ 1,5.",
  ),
  "3d_grid": entry(
    "参考网格", "切换模型查看器中的网格。", "模型旁显示参考网格。",
    "격자", "모델 뷰어의 격자를 표시하거나 숨긴다.", "모델과 함께 격자가 표시된다.",
    "Lưới 3D", "Hiện lưới tham chiếu.", "Lưới xuất hiện cùng mô hình.",
  ),
  "3d_axes": entry(
    "坐标轴", "显示模型的坐标轴。", "可通过坐标轴确认方向。",
    "좌표축", "모델의 좌표축을 표시한다.", "좌표축을 보고 방향을 확인할 수 있다.",
    "Trục tọa độ", "Hiện các trục để kiểm tra hướng.", "Các trục xuất hiện trong trình xem.",
  ),
  "3d_auto_rotate": entry(
    "相机自动环绕", "让相机自动绕模型移动。", "相机绕模型自动旋转。",
    "카메라 자동 회전", "카메라가 모델 주위를 자동으로 돌게 한다.", "카메라가 모델 주위를 돈다.",
    "Tự xoay camera", "Cho camera quay quanh mô hình.", "Camera tự di chuyển quanh mô hình.",
  ),
  "3d_turn_table": entry(
    "模型自转", "让模型本身沿指定轴旋转。", "模型绕默认 Z 轴旋转。",
    "모델 자동 회전", "모델 자체를 지정한 축을 중심으로 회전한다.", "모델이 기본 Z축을 중심으로 돈다.",
    "Bàn xoay", "Xoay chính mô hình quanh một trục.", "Mô hình xoay quanh trục Z mặc định.",
  ),
  "3d_turn_table_speed": entry(
    "模型转速", "设置模型本身的旋转速度。", "模型的转速设置为 1。",
    "모델 회전 속도", "모델 자체의 회전 속도를 정한다.", "회전 속도가 1로 설정된다.",
    "Tốc độ bàn xoay", "Đặt tốc độ xoay mô hình.", "Mô hình xoay với tốc độ 1.",
  ),
  "3d_turn_table_axis": entry(
    "模型旋转轴", "选择模型旋转轴和旋转方向。", "模型绕 Y 轴旋转。",
    "모델 회전축", "모델의 회전축과 방향을 선택한다.", "모델이 Y축을 중심으로 돈다.",
    "Trục bàn xoay", "Chọn trục xoay mô hình.", "Mô hình xoay quanh trục Y.",
  ),
  "3d_background": entry(
    "查看器背景", "设置 3D 查看区域的背景色。", "查看区域呈浅灰色。",
    "뷰어 배경", "3D 표시 영역의 배경색을 지정한다.", "뷰어가 밝은 회색으로 표시된다.",
    "Nền 3D", "Chọn màu nền trình xem.", "Nền màu xám nhạt.",
  ),
  "3d_loading": entry(
    "加载时机", "选择何时开始加载模型。", "无需滚动到模型位置即可开始加载。",
    "불러오기 시점", "모델을 불러오기 시작할 시점을 고른다.", "뷰어가 화면에 들어오기 전부터 모델을 불러온다.",
    "Tải mô hình", "Chọn thời điểm bắt đầu tải.", "Mô hình được tải trước khi cuộn đến.",
  ),
  "3d_convert": entry(
    "GLB 转换", "选择自动转换、禁用转换或强制重新生成 GLB。", "此 OBJ 不会自动转换为 GLB。",
    "GLB 변환", "자동 변환, 변환 끄기, 강제 변환 중에서 선택한다.", "이 OBJ 파일은 GLB로 자동 변환되지 않는다.",
    "Chuyển đổi 3D", "Điều khiển chuyển đổi tự động sang GLB.", "Tệp OBJ này không được chuyển đổi tự động.",
  ),
  "3d_convert_force": entry(
    "强制重新转换", "即使已有缓存也重新生成 GLB。", "从原始 OBJ 重新生成 GLB。",
    "강제 재변환", "저장된 변환 결과가 있어도 GLB를 다시 만든다.", "원본 OBJ로 GLB를 다시 생성한다.",
    "Buộc chuyển đổi", "Tạo lại tệp GLB.", "Tệp GLB được tạo lại từ OBJ.",
  ),
  "3d_convert_scale": entry(
    "转换比例", "导入 OBJ 或 STL 时缩放几何尺寸。", "转换后尺寸为原来的百分之一。",
    "변환 배율", "OBJ나 STL을 가져올 때 크기를 조절한다.", "변환 후 크기는 원래 크기의 100분의 1이다.",
    "Tỷ lệ chuyển đổi", "Điều chỉnh kích thước khi chuyển đổi.", "Kích thước còn 1/100 ban đầu.",
  ),
  "3d_convert_up": entry(
    "源文件向上轴", "指定源模型中哪个方向朝上。", "按 Y 轴正方向朝上导入。",
    "원본의 위쪽 축", "원본 모델에서 위쪽을 나타내는 축을 정한다.", "Y축의 양의 방향을 위로 가져온다.",
    "Hướng lên", "Chọn trục hướng lên khi nhập.", "Chiều dương trục Y hướng lên.",
  ),
  "3d_convert_center": entry(
    "转换时居中", "控制导入时是否校正模型中心。", "跳过居中校正。",
    "변환 시 중심 맞춤", "가져올 때 모델 중심을 맞출지 정한다.", "중심 보정을 건너뛴다.",
    "Đưa về tâm", "Đặt mô hình vào giữa khi chuyển đổi.", "Bỏ qua bước đưa về tâm.",
  ),
  color: entry(
    "文字颜色", "设置文字前景色。", "Sample 显示为蓝色。",
    "글자색", "글자에 사용할 색을 정한다.", "Sample이 파란색으로 표시된다.",
    "Màu chữ", "Đặt màu văn bản.", "Sample có màu xanh lam.",
  ),
  text_background: entry(
    "文字背景色", "仅在所选字符后方填充颜色。", "只有 Sample 的文字背景为黄色。",
    "글자 배경색", "선택한 글자 뒤에만 색을 채운다.", "Sample에만 노란색 강조 표시가 생긴다.",
    "Màu nền chữ", "Tô nền riêng cho ký tự.", "Chỉ các chữ trong Sample được tô vàng.",
  ),
  font_size: entry(
    "字号", "设置文字或整个块的字号。", "Sample 的字号为 18 pt。",
    "글자 크기", "문자 범위나 블록의 글자 크기를 정한다.", "Sample이 18pt로 표시된다.",
    "Cỡ chữ", "Đặt kích thước chữ.", "Sample có cỡ 18 pt.",
  ),
  font_weight: entry(
    "字重", "调整笔画粗细，normal 可取消 Markdown 加粗效果。", "Sample 变为粗体。",
    "글자 굵기", "글자 굵기를 조절한다. normal로 Markdown 굵게 효과를 해제할 수 있다.", "Sample이 굵게 표시된다.",
    "Độ đậm chữ", "Đặt độ đậm của nét chữ.", "Sample được in đậm.",
  ),
  font_family: entry(
    "字体", "选用阅读设备上安装的字体。", "设备安装了 Yu Gothic 时使用该字体。",
    "글꼴", "기기에 설치된 글꼴을 사용한다.", "기기에 Yu Gothic이 있으면 Sample에 적용된다.",
    "Phông chữ", "Chọn phông chữ cho văn bản.", "Sample dùng Yu Gothic nếu đã cài.",
  ),
  font_style: entry(
    "字形", "选择正体、斜体或倾斜字形。", "Sample 呈斜体。",
    "글자 모양", "보통, 이탤릭, 기울임 중에서 고른다.", "Sample이 이탤릭체로 표시된다.",
    "Kiểu chữ", "Chọn chữ đứng hoặc nghiêng.", "Sample được in nghiêng.",
  ),
  underline: entry(
    "下划线", "添加或取消文字下划线。", "仅 Sample 的下划线被取消。",
    "밑줄", "글자에 밑줄을 긋거나 해제한다.", "문단의 밑줄이 Sample 부분에서만 사라진다.",
    "Gạch chân", "Thêm hoặc bỏ đường gạch chân.", "Chỉ Sample bỏ gạch chân của đoạn.",
  ),
  strike: entry(
    "删除线", "添加或取消删除线。", "Sample 带删除线。",
    "취소선", "글자에 취소선을 긋거나 해제한다.", "Sample에 취소선이 표시된다.",
    "Gạch ngang", "Kẻ đường ngang qua chữ.", "Sample có đường gạch ngang.",
  ),
  ruby: entry(
    "注音", "在文字上方标注读音。", "基板上方显示读音「きばん」。",
    "루비 문자", "글자 위에 읽는 법을 표시한다.", "基板 위에 きばん이 표시된다.",
    "Cách đọc", "Ghi cách đọc phía trên chữ.", "きばん hiện trên 基板.",
  ),
  letter_spacing: entry(
    "字间距", "设置字符之间的额外距离。", "Sample 的字间距增加 0.12 em。",
    "자간", "글자 사이에 추가할 간격을 정한다.", "Sample의 자간이 0.12em 늘어난다.",
    "Giãn ký tự", "Điều chỉnh khoảng cách giữa các ký tự.", "Khoảng cách tăng 0,12 em.",
  ),
  line_height: entry(
    "行高", "设置每行文字所占的高度。", "行高为字号的 1.6 倍。",
    "줄 높이", "한 줄이 차지하는 높이를 정한다.", "줄 높이가 글자 크기의 1.6배가 된다.",
    "Chiều cao dòng", "Đặt khoảng cách giữa các dòng.", "Chiều cao dòng bằng 1,6 lần cỡ chữ.",
  ),
  table_cell_padding: entry(
    "单元格内边距", "同时设置所有单元格的垂直和水平内边距。", "上下各 1 mm，左右各 2 mm。",
    "셀 안쪽 여백", "모든 셀의 세로와 가로 여백을 함께 정한다.", "위아래는 1mm, 좌우는 2mm이다.",
    "Khoảng đệm ô", "Đặt khoảng trống bên trong ô bảng.", "Đệm dọc 1 mm và ngang 2 mm.",
  ),
  table_cell_padding_x: entry(
    "单元格左右内边距", "设置单元格内容左右的留白。", "左右各留 2 mm。",
    "셀 좌우 여백", "셀 내용의 왼쪽과 오른쪽 여백을 정한다.", "양쪽에 각각 2mm의 여백이 생긴다.",
    "Đệm ngang của ô", "Đặt khoảng đệm trái và phải.", "Mỗi bên thêm 2 mm.",
  ),
  table_cell_padding_y: entry(
    "单元格上下内边距", "设置单元格内容上下的留白。", "上下各留 1 mm。",
    "셀 상하 여백", "셀 내용의 위아래 여백을 정한다.", "위아래에 각각 1mm의 여백이 생긴다.",
    "Đệm dọc của ô", "Đặt khoảng đệm trên và dưới.", "Trên và dưới mỗi bên thêm 1 mm.",
  ),
  table_fit: entry(
    "表格缩放", "auto 在超宽时缩小表格，shrink 优先压缩留白，off 保持原尺寸。", "先压缩留白，仍然超宽时再缩小文字。",
    "표 자동 맞춤", "auto는 너비 초과 시 축소하고 shrink는 여백부터 줄이며 off는 원래 크기를 유지한다.", "셀 여백을 줄여도 너비가 넘치면 글자도 줄인다.",
    "Thu gọn bảng", "Điều chỉnh bảng khi vượt chiều rộng.", "Bảng giảm khoảng đệm rồi giảm cỡ chữ nếu vẫn tràn.",
  ),
  table_layout: entry(
    "列宽计算", "选择根据内容或固定布局计算列宽。", "较长的内容不会随意改变列宽。",
    "열 너비 계산", "내용이나 고정 레이아웃을 기준으로 열 너비를 정한다.", "내용이 길어도 고정된 열 너비를 유지한다.",
    "Bố cục bảng", "Chọn cách tính độ rộng cột.", "Nội dung dài không thay đổi độ rộng cột cố định.",
  ),
  layout: entry(
    "排列方向", "将范围中的块按行或列排列。", "A 和 B 并排显示。",
    "배치 방향", "범위 안의 블록을 가로나 세로로 배치한다.", "A와 B가 나란히 놓인다.",
    "Bố cục", "Xếp các khối theo hàng hoặc cột.", "A và B nằm cạnh nhau.",
  ),
  ratio: entry(
    "分配比例", "用比例和固定尺寸指定表格列宽、横排的宽度或竖排的高度。", "B 的宽度为 A 的两倍。",
    "분할 비율", "비율과 고정 길이로 표 열 너비, 가로 배치 너비 또는 세로 배치 높이를 지정한다.", "B에 A의 두 배 너비를 할당한다.",
    "Tỷ lệ", "Chia không gian theo trọng số hoặc độ dài cố định.", "B rộng gấp đôi A.",
  ),
  gap: entry(
    "元素间距", "设置布局中相邻子项的距离。", "A 和 B 相隔 12 px。",
    "요소 간격", "레이아웃에서 이웃한 요소 사이의 간격을 정한다.", "A와 B 사이에 12px의 간격이 생긴다.",
    "Khoảng cách", "Đặt khoảng trống giữa các khối.", "A và B cách nhau 12 px.",
  ),
  wrap: entry(
    "自动换行", "横向空间不足时允许子项移到下一行。", "宽度不足时 B 移到下一行。",
    "자동 줄 바꿈", "한 줄에 들어가지 않는 요소를 다음 줄로 보낸다.", "너비가 부족하면 B가 다음 줄로 이동한다.",
    "Xuống dòng", "Cho phép chuyển khối sang dòng mới.", "B xuống dòng khi hàng không đủ chỗ.",
  ),
  page_size: entry(
    "纸张大小", "选择标准纸型、宽高比或自定义尺寸。", "纸张为纵向 A5，148 × 210 mm。",
    "용지 크기", "표준 용지, 화면 비율 또는 사용자 지정 크기를 고른다.", "용지가 세로 A5 크기인 148 × 210mm가 된다.",
    "Khổ giấy", "Chọn khổ giấy hoặc tỷ lệ trang.", "Giấy A5 dọc, 148 × 210 mm.",
  ),
  page_direction: entry(
    "纸张方向", "选择纵向或横向排版。", "A4 纸横放，尺寸为 297 × 210 mm。",
    "용지 방향", "용지의 세로 또는 가로 방향을 고른다.", "A4 용지가 가로 297 × 210mm가 된다.",
    "Hướng giấy", "Chọn hướng dọc hoặc ngang.", "Giấy A4 ngang, 297 × 210 mm.",
  ),
  page_width: entry(
    "纸张宽度", "设置自定义纸张的宽度。", "纸张宽 160 mm，高 220 mm。",
    "용지 너비", "사용자 지정 용지의 너비를 정한다.", "용지 너비는 160mm, 높이는 220mm가 된다.",
    "Chiều rộng giấy", "Đặt chiều rộng giấy tùy chỉnh.", "Giấy rộng 160 mm và cao 220 mm.",
  ),
  page_height: entry(
    "纸张高度", "设置自定义纸张的高度。", "纸张宽 160 mm，高 220 mm。",
    "용지 높이", "사용자 지정 용지의 높이를 정한다.", "용지 너비는 160mm, 높이는 220mm가 된다.",
    "Chiều cao giấy", "Đặt chiều cao giấy tùy chỉnh.", "Giấy rộng 160 mm và cao 220 mm.",
  ),
  page_font_size: entry(
    "正文字号", "设置纸张视图的正文基准字号。", "正文字号为 12 pt。",
    "본문 글자 크기", "용지 보기에서 본문의 기본 글자 크기를 정한다.", "본문의 기본 글자 크기는 12pt이다.",
    "Cỡ chữ trên giấy", "Đặt cỡ chữ cơ sở của nội dung.", "Cỡ chữ cơ sở là 12 pt.",
  ),
  page_font_family: entry(
    "正文字体", "设置纸张视图的正文字体。", "安装 Yu Gothic 后正文使用该字体。",
    "본문 글꼴", "용지에서 본문에 적용할 글꼴을 지정한다.", "설치된 경우 본문에 Yu Gothic을 적용한다.",
    "Phông chữ trên giấy", "Chọn phông chữ cho nội dung.", "Nội dung dùng Yu Gothic nếu đã cài.",
  ),
  page_heading_font_family: entry(
    "标题字体", "为纸张上的标题指定单独的字体。", "安装 Noto Serif JP 后标题使用该字体。",
    "제목 글꼴", "용지의 제목에 별도 글꼴을 지정한다.", "설치된 경우 제목에 Noto Serif JP를 적용한다.",
    "Phông chữ tiêu đề", "Chọn phông chữ cho tiêu đề trên giấy.", "Tiêu đề dùng Noto Serif JP nếu đã cài.",
  ),
  page_margin: entry(
    "页边距", "同时设置四边的空白，各边可以单独覆盖。", "四边各留 15 mm。",
    "용지 여백", "네 변의 여백을 동시에 정한다. 각 변의 값을 따로 바꿀 수 있다.", "네 변에 각각 15mm의 여백이 생긴다.",
    "Lề trang", "Đặt lề cho bốn cạnh trang.", "Bốn lề đều rộng 15 mm.",
  ),
  page_margin_top: entry(
    "上边距", "设置正文区与纸张上边缘的距离。", "顶部留 20 mm。",
    "위 여백", "본문 영역과 용지 위쪽 가장자리 사이의 거리를 정한다.", "위쪽에 20mm의 여백이 생긴다.",
    "Lề trên", "Đặt khoảng cách từ mép trên đến nội dung.", "Nội dung cách mép trên 20 mm.",
  ),
  page_margin_right: entry(
    "右边距", "设置正文区与纸张右边缘的距离。", "右侧留 20 mm。",
    "오른쪽 여백", "본문 영역과 용지 오른쪽 가장자리 사이의 거리를 정한다.", "오른쪽에 20mm의 여백이 생긴다.",
    "Lề phải", "Đặt khoảng cách từ mép phải đến nội dung.", "Nội dung cách mép phải 20 mm.",
  ),
  page_margin_bottom: entry(
    "下边距", "设置正文区与纸张下边缘的距离。", "底部留 20 mm。",
    "아래 여백", "본문 영역과 용지 아래쪽 가장자리 사이의 거리를 정한다.", "아래쪽에 20mm의 여백이 생긴다.",
    "Lề dưới", "Đặt khoảng cách từ mép dưới đến nội dung.", "Nội dung cách mép dưới 20 mm.",
  ),
  page_margin_left: entry(
    "左边距", "设置正文区与纸张左边缘的距离。", "左侧留出 24 mm 用于装订。",
    "왼쪽 여백", "본문 영역과 용지 왼쪽 가장자리 사이의 거리를 정한다.", "왼쪽에 제본용 여백 24mm가 생긴다.",
    "Lề trái", "Đặt khoảng cách từ mép trái đến nội dung.", "Lề trái 24 mm để đóng gáy.",
  ),
  page_number: entry(
    "页码位置", "选择位置或用 show、hide、none 控制页码。", "页码在底部居中显示。",
    "쪽 번호 위치", "위치를 지정하거나 show, hide, none으로 표시 여부를 조절한다.", "용지 아래쪽 가운데에 쪽 번호가 표시된다.",
    "Số trang", "Đặt vị trí số trang.", "Số trang nằm giữa phía dưới trang.",
  ),
  page_number_format: entry(
    "页码格式", "组合当前页码、总页数和文字。", "两页分别显示 1 / 2 和 2 / 2。",
    "쪽 번호 형식", "현재 쪽 번호, 전체 쪽 수와 일반 문자를 조합한다.", "두 쪽에 각각 1 / 2와 2 / 2가 표시된다.",
    "Định dạng số trang", "Kết hợp số trang hiện tại và tổng số trang.", "Hai trang hiện 1 / 2 và 2 / 2.",
  ),
  page_number_start: entry(
    "起始页码", "设置新编号序列的第一个号码。", "两页的页码依次为 5、6。",
    "시작 번호", "쪽 번호를 매기기 시작할 값을 정한다.", "쪽 번호가 5, 6으로 이어진다.",
    "Số trang bắt đầu", "Chọn số đầu tiên của dãy.", "Hai trang mang số 5 và 6.",
  ),
  page_number_reset: entry(
    "重新编号", "从此处开始新的页码序列。", "第二区间从 1 开始编号。",
    "쪽 번호 다시 시작", "여기서부터 쪽 번호를 새로 매긴다.", "두 번째 구간에서 1로 다시 시작한다.",
    "Đánh số lại", "Bắt đầu dãy số mới.", "Phần thứ hai bắt đầu từ trang 1.",
  ),
  page_number_count: entry(
    "计入页数", "控制当前页是否参与计数。", "封面不计数，下一页从 1 开始。",
    "쪽 수에 포함", "현재 쪽을 번호 계산에 포함할지 정한다.", "표지를 제외하고 다음 쪽부터 1로 센다.",
    "Tính vào số trang", "Chọn có tính trang này vào dãy số hay không.", "Bỏ qua bìa, trang sau bắt đầu từ 1.",
  ),
  page_number_visible: entry(
    "显示页码", "保留位置设置并显示或隐藏页码。", "封面隐藏页码，下一页显示 2。",
    "쪽 번호 표시", "위치 설정을 유지한 채 쪽 번호를 표시하거나 숨긴다.", "표지 번호는 숨기고 다음 쪽에는 2가 표시된다.",
    "Hiện số trang", "Ẩn hoặc hiện số mà vẫn đếm trang.", "Bìa ẩn số, trang sau hiện 2.",
  ),
  page_number_style: entry(
    "页码样式", "选择十进制数字、罗马数字或字母编号。", "两页的页码为 i、ii。",
    "쪽 번호 모양", "아라비아 숫자, 로마 숫자 또는 알파벳을 선택한다.", "쪽 번호가 i, ii로 표시된다.",
    "Kiểu số trang", "Chọn kiểu chữ số.", "Số trang hiện là i và ii.",
  ),
  page_number_font_size: entry(
    "页码字号", "设置页码的文字大小。", "页码以 12 pt 显示。",
    "쪽 번호 크기", "쪽 번호의 글자 크기를 정한다.", "쪽 번호가 12pt로 표시된다.",
    "Cỡ số trang", "Đặt cỡ chữ cho số trang.", "Số trang có cỡ 12 pt.",
  ),
  page_number_color: entry(
    "页码颜色", "设置页码的文字颜色。", "页码显示为蓝色。",
    "쪽 번호 색", "쪽 번호의 글자색을 정한다.", "쪽 번호가 파란색으로 표시된다.",
    "Màu số trang", "Chọn màu số trang.", "Số trang màu xanh lam.",
  ),
  page_number_margin_top: entry(
    "页码上边距", "调整上方页码距纸张顶边的距离。", "页码距顶边 10 mm。",
    "쪽 번호 위쪽 거리", "위쪽 쪽 번호와 용지 윗변 사이의 거리를 정한다.", "위쪽 가장자리에서 10mm 떨어진 곳에 표시된다.",
    "Khoảng cách số trang từ trên", "Đặt khoảng cách đến mép trên.", "Số trang cách mép trên 10 mm.",
  ),
  page_number_margin_bottom: entry(
    "页码下边距", "调整下方页码距纸张底边的距离。", "页码距底边 10 mm。",
    "쪽 번호 아래쪽 거리", "아래쪽 쪽 번호와 용지 아랫변 사이의 거리를 정한다.", "아래쪽 가장자리에서 10mm 떨어진 곳에 표시된다.",
    "Khoảng cách số trang từ dưới", "Đặt khoảng cách đến mép dưới.", "Số trang cách mép dưới 10 mm.",
  ),
  page_number_margin_left: entry(
    "页码左边距", "调整左侧页码距纸张左边缘的距离。", "左下角页码距左边缘 15 mm。",
    "쪽 번호 왼쪽 거리", "왼쪽 쪽 번호와 용지 왼쪽 가장자리 사이의 거리를 정한다.", "왼쪽 아래 번호가 왼쪽 가장자리에서 15mm 떨어진 곳에 표시된다.",
    "Khoảng cách số trang từ trái", "Đặt khoảng cách đến mép trái.", "Số ở góc dưới trái cách mép trái 15 mm.",
  ),
  page_number_margin_right: entry(
    "页码右边距", "调整右侧页码距纸张右边缘的距离。", "右下角页码距右边缘 15 mm。",
    "쪽 번호 오른쪽 거리", "오른쪽 쪽 번호와 용지 오른쪽 가장자리 사이의 거리를 정한다.", "오른쪽 아래 번호가 오른쪽 가장자리에서 15mm 떨어진 곳에 표시된다.",
    "Khoảng cách số trang từ phải", "Đặt khoảng cách đến mép phải.", "Số ở góc dưới phải cách mép phải 15 mm.",
  ),
  mermaid_font_size: entry(
    "图表字号", "设置 Mermaid 图表的基准字号。", "基准字号为 14 px。",
    "도표 글자 크기", "Mermaid 도표의 기본 글자 크기를 정한다.", "기본 글자 크기가 14px이 된다.",
    "Cỡ chữ Mermaid", "Đặt cỡ chữ cơ sở của sơ đồ.", "Cỡ chữ là 14 px.",
  ),
  mermaid_gantt_font_size: entry(
    "任务和坐标轴字号", "设置甘特图任务名和坐标轴标签字号。", "任务名和坐标轴标签以 14 px 显示。",
    "작업 및 축 글자 크기", "간트 차트의 작업 이름과 축 이름 크기를 정한다.", "작업과 축 이름이 14px로 표시된다.",
    "Cỡ chữ Gantt", "Đặt cỡ nhãn công việc và trục.", "Các nhãn có cỡ 14 px.",
  ),
  mermaid_gantt_section_font_size: entry(
    "分组名字号", "设置甘特图分组名称的字号。", "Plan 的字号为 16 px。",
    "구역 이름 크기", "간트 차트의 구역 이름 크기를 정한다.", "Plan이 16px로 표시된다.",
    "Cỡ nhãn phần Gantt", "Đặt cỡ chữ cho tên phần.", "Nhãn Plan có cỡ 16 px.",
  ),
  mermaid_gantt_auto_bar_size: entry(
    "自动调整任务条", "根据字号计算任务条高度和间隔。", "高度和间隔随字号调整。",
    "막대 자동 맞춤", "글자 크기에 맞춰 간트 막대의 높이와 간격을 계산한다.", "높이와 간격이 글자 크기에 맞춰진다.",
    "Tự chỉnh thanh Gantt", "Tính chiều cao và khoảng cách theo cỡ chữ.", "Thanh thay đổi theo cỡ chữ.",
  ),
  mermaid_gantt_bar_height: entry(
    "任务条高度", "以像素指定任务条高度或使用自动值。", "每个任务条高 36 px。",
    "막대 높이", "작업 막대 높이를 픽셀 단위로 지정하거나 자동 계산한다.", "각 막대의 높이가 36px이 된다.",
    "Chiều cao thanh Gantt", "Đặt chiều cao thanh công việc.", "Mỗi thanh cao 36 px.",
  ),
  mermaid_gantt_bar_gap: entry(
    "任务条间隔", "以像素指定任务条间隔或自动调节。", "相邻任务条相距 8 px。",
    "막대 간격", "작업 막대 간격을 픽셀 단위로 지정하거나 자동 계산한다.", "막대 사이 간격이 8px이 된다.",
    "Khoảng cách thanh Gantt", "Đặt khoảng cách giữa các thanh.", "Hai thanh liền kề cách nhau 8 px.",
  ),
  mermaid_gantt_text_line_height: entry(
    "任务条文字行高", "调整计算任务条高度时使用的行高倍数。", "按字号的 1.4 倍计算行高。",
    "막대 글자 줄 높이", "막대 높이 계산에 사용할 줄 높이 배율을 조절한다.", "글자 크기의 1.4배를 줄 높이로 사용한다.",
    "Chiều cao dòng Gantt", "Đặt hệ số chiều cao dòng khi tự chỉnh.", "Chiều cao dòng bằng 1,4 lần cỡ chữ.",
  ),
  mermaid_gantt_bar_padding_y: entry(
    "任务条上下内边距", "计算任务条高度时预留文字上下空间。", "文字上下各预留 6 px。",
    "막대 상하 여백", "막대 높이를 계산할 때 글자 위아래에 여백을 둔다.", "글자 위아래에 각각 6px을 확보한다.",
    "Đệm dọc thanh Gantt", "Chừa chỗ trên và dưới nhãn.", "Nhãn có khoảng đệm 6 px phía trên và dưới.",
  ),
  mermaid_gantt_min_bar_height: entry(
    "任务条最小高度", "限制自动计算的任务条最小高度。", "任务条高度至少为 28 px。",
    "막대 최소 높이", "자동 계산한 막대 높이의 하한을 정한다.", "자동 막대 높이가 최소 28px로 유지된다.",
    "Chiều cao thanh tối thiểu", "Đặt giới hạn dưới khi tự chỉnh.", "Thanh cao ít nhất 28 px.",
  ),
  mermaid_gantt_max_bar_height: entry(
    "任务条最大高度", "限制自动计算的任务条最大高度。", "任务条高度最多为 48 px。",
    "막대 최대 높이", "자동 계산한 막대 높이의 상한을 정한다.", "자동 막대 높이가 최대 48px로 제한된다.",
    "Chiều cao thanh tối đa", "Đặt giới hạn trên khi tự chỉnh.", "Thanh cao tối đa 48 px.",
  ),
  mermaid_theme: entry(
    "Mermaid 主题", "按名称选择图表主题预设。", "图表采用 kmark_clean 预设。",
    "Mermaid 테마", "이름으로 도표 테마를 선택한다.", "도표에 kmark_clean 설정이 적용된다.",
    "Chủ đề Mermaid", "Chọn chủ đề cho sơ đồ.", "Dùng mẫu kmark_clean.",
  ),
  mermaid_background: entry(
    "图表背景色", "设置 Mermaid 图框内的背景颜色。", "图表背景与纸张颜色一致。",
    "도표 배경색", "Mermaid 프레임 안의 배경색을 정한다.", "배경색이 용지 색과 같아진다.",
    "Nền Mermaid", "Chọn nền cho sơ đồ.", "Nền sơ đồ cùng màu với giấy.",
  ),
  mermaid_init_merge: entry(
    "初始设置优先级", "决定图内初始设置与 kMark 冲突时的优先级。", "冲突时优先使用 kMark 的字号。",
    "초기 설정 우선순위", "도표 초기 설정과 kMark 설정이 겹칠 때 우선순위를 정한다.", "글자 크기가 겹치면 kMark 설정이 우선한다.",
    "Kết hợp thiết lập Mermaid", "Chọn thứ tự ưu tiên giữa init và kMark.", "Cỡ chữ kMark được ưu tiên khi có xung đột.",
  ),
  define: entry(
    "定义样式", "为一组格式命名，供同一文档后续引用。", "创建 accent 并将蓝色粗体应用到 Sample。",
    "스타일 정의", "같은 문서 안에서 재사용할 서식에 이름을 붙인다.", "accent를 정의해 Sample에 파란색 굵은 글자를 적용한다.",
    "Định nghĩa kiểu", "Đặt tên cho một nhóm thiết lập để dùng lại.", "Kiểu accent làm Sample đậm và có màu xanh.",
  ),
  use: entry(
    "使用样式", "引用前面定义的样式，允许单独覆盖字段。", "Sample 保留 accent 的粗体，文字颜色改为红色。",
    "스타일 적용", "앞에서 정의한 스타일을 적용하고 일부 항목만 덮어쓸 수 있다.", "accent의 굵기는 유지하고 글자색만 빨간색으로 바꾼다.",
    "Áp dụng kiểu", "Dùng kiểu đã định nghĩa trước đó.", "Sample giữ nét đậm của accent và đổi sang màu đỏ.",
  ),
  ...pageRegion("header", "页眉", "머리글", "上", "위"),
  ...pageRegion("footer", "页脚", "바닥글", "下", "아래"),
};

function pageRegion(region: string, z: string, k: string, side: string, edge: string): Record<string, Entry> {
  const key = "page_" + region;
  const v = region === "header" ? "Đầu trang" : "Chân trang";
  const part = v.toLowerCase();
  return {
    [key]: entry(z, "显示或隐藏" + z + "。", z + "显示 Report。", k, k + " 표시 여부를 정한다.", k + "에 Report가 표시된다.", v, "Bật hoặc đặt nội dung " + part + ".", "Report hiện ở " + part + "."),
    [key + "_left"]: entry(z + "左侧", "设置" + z + "左侧文字。", "左侧显示 Report。", k + " 왼쪽", k + " 왼쪽의 내용을 정한다.", "왼쪽에 Report가 표시된다.", "Bên trái " + part, "Đặt nội dung phía trái.", "Report hiện bên trái."),
    [key + "_center"]: entry(z + "中央", "设置" + z + "中央文字。", "中央显示 Draft。", k + " 가운데", k + " 가운데의 내용을 정한다.", "가운데에 Draft가 표시된다.", "Giữa " + part, "Đặt nội dung ở giữa.", "Draft hiện ở giữa."),
    [key + "_right"]: entry(z + "右侧", "设置" + z + "右侧文字。", "右侧显示 Review。", k + " 오른쪽", k + " 오른쪽의 내용을 정한다.", "오른쪽에 Review가 표시된다.", "Bên phải " + part, "Đặt nội dung phía phải.", "Review hiện bên phải."),
    [key + "_opacity"]: entry(z + "不透明度", "设置" + z + "的不透明度。", z + "的不透明度为 60%。", k + " 불투명도", k + "의 불투명도를 설정한다.", "불투명도가 60%가 된다.", "Độ mờ đục " + part, "Đặt độ mờ đục.", "Độ mờ đục là 60%."),
    [key + "_offset"]: entry(z + "偏移量", "设置" + z + "与纸张" + side + "边缘的距离。", z + "距" + side + "边缘 6 mm。", k + " 위치", k + "과 용지 " + edge + "쪽 가장자리 사이의 거리를 정한다.", edge + "쪽에서 6mm 떨어져 표시된다.", "Vị trí " + part, "Đặt khoảng cách tới mép giấy.", "Cách mép giấy 6 mm."),
    [key + "_border_size"]: entry(z + "分隔线粗细", "设置" + z + "分隔线的宽度。", "线宽为 1 px。", k + " 구분선 두께", k + " 구분선의 두께를 정한다.", "두께가 1px이 된다.", "Độ dày đường kẻ " + part, "Đặt độ dày đường phân cách.", "Đường kẻ dày 1 px."),
    [key + "_border_color"]: entry(z + "分隔线颜色", "设置" + z + "分隔线的颜色。", "分隔线显示为蓝色。", k + " 구분선 색", k + " 구분선의 색을 정한다.", "구분선이 파란색이 된다.", "Màu đường kẻ " + part, "Chọn màu đường phân cách.", "Đường kẻ màu xanh lam."),
    [key + "_border_style"]: entry(z + "分隔线样式", "选择" + z + "分隔线的线型。", "分隔线显示为虚线。", k + " 구분선 모양", k + " 구분선의 모양을 선택한다.", "구분선에 파선이 표시된다.", "Kiểu đường kẻ " + part, "Chọn kiểu đường phân cách.", "Đường kẻ nét đứt."),
    [key + "_font_size"]: entry(z + "字号", "设置" + z + "字号。", "使用 9 pt 文字。", k + " 글자 크기", k + " 글자 크기를 정한다.", "9pt로 표시된다.", "Cỡ chữ " + part, "Đặt cỡ chữ.", "Cỡ chữ là 9 pt."),
    [key + "_font_family"]: entry(z + "字体", "选择" + z + "字体。", "若已安装则使用 Yu Gothic。", k + " 글꼴", k + "의 글꼴을 선택한다.", "설치된 경우 Yu Gothic으로 표시된다.", "Phông chữ " + part, "Chọn phông chữ.", "Dùng Yu Gothic nếu đã cài."),
    [key + "_font_color"]: entry(z + "文字颜色", "设置" + z + "文字的颜色。", "文字呈深灰色。", k + " 글자색", k + " 글자색을 설정한다.", "글자가 짙은 회색으로 표시된다.", "Màu chữ " + part, "Chọn màu văn bản.", "Chữ màu xám đậm."),
    [key + "_padding"]: entry(z + "内边距", "设置" + z + "内侧的留白。", "上下各 1 mm，左右各 2 mm。", k + " 안쪽 여백", k + " 안의 여백을 정한다.", "위아래 1mm, 좌우 2mm의 여백이 생긴다.", "Khoảng đệm " + part, "Đặt khoảng trống bên trong.", "Đệm dọc 1 mm và ngang 2 mm."),
  };
}
