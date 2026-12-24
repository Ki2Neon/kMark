import type { KmarkParamSpec } from "../kmark-completion/core/types";
import { KMARK_PARAM_GROUPS, KMARK_PARAM_SPECS } from "../kmark-completion/schema/kmarkParamSpecs";
import { referenceCopy } from "./referenceContent";
import { groupedPath, parameterExample } from "./referenceExamples";
import { parameterLocale } from "./parameterLocale";
import { parameterBody } from "./referenceRules";
import type { HelpLanguage, HelpTopic, LocalText } from "./types";

const pair = (ja: string, en: string, zh: string, ko: string, vi: string): LocalText => ({ ja, en, zh, ko, vi });
const all = (format: (lang: HelpLanguage) => string): LocalText =>
  pair(format("ja"), format("en"), format("zh"), format("ko"), format("vi"));
const tick = (s: string) => "\x60" + s + "\x60";
const groupId = (key: string) => "group." + key;
const paramId = (key: string) => "param." + key;
const groupKeys = new Set(KMARK_PARAM_GROUPS);
const params = new Map(KMARK_PARAM_SPECS.map(spec => [spec.name, spec]));

/** A syntax family can span several toolbar categories, e.g. page_valign and page_size. */
const groups: Readonly<Record<string, LocalText>> = {
  dummy: pair("ダミー", "Samples", "示例素材", "예시 자료", "Mẫu"),
  dummy_text: pair("ダミーテキスト", "Sample text", "示例文本", "예시 텍스트", "Văn bản mẫu"),
  "3d": pair("3D モデル", "3D models", "3D 模型", "3D 모델", "Mô hình 3D"),
  "3d_auto": pair("カメラの自動操作", "Automatic camera motion", "自动相机运动", "카메라 자동 동작", "Chuyển động camera tự động"),
  "3d_auto_rotate": pair("カメラの自動回転", "Camera orbit", "相机环绕", "카메라 자동 회전", "Quỹ đạo camera"),
  "3d_camera": pair("カメラと視点", "Camera and viewpoint", "相机与视角", "카메라와 시점", "Camera và góc nhìn"),
  "3d_convert": pair("モデル変換", "Model conversion", "模型转换", "모델 변환", "Chuyển đổi mô hình"),
  "3d_light": pair("照明", "Lighting", "光照", "조명", "Chiếu sáng"),
  "3d_turn": pair("モデルの回転", "Model rotation", "模型旋转", "모델 회전", "Xoay mô hình"),
  "3d_turn_table": pair("ターンテーブル", "Turntable", "转台", "회전대", "Bàn xoay"),
  block: pair("ブロック", "Blocks", "块", "블록", "Khối"),
  border: pair("枠線", "Borders", "边框", "테두리", "Đường viền"),
  font: pair("フォント", "Typography", "字体", "글꼴", "Phông chữ"),
  heading: pair("見出し", "Headings", "标题", "제목", "Tiêu đề"),
  heading_number: pair("見出し番号", "Heading numbering", "标题编号", "제목 번호", "Đánh số tiêu đề"),
  letter: pair("文字間隔", "Letter spacing", "字间距", "자간", "Giãn ký tự"),
  layout: pair("分割領域内の配置", "Placement in a slot", "分区内的块位置", "분할 영역 안의 배치", "Vị trí khối trong ô"),
  line: pair("行の高さ", "Line height", "行高", "줄 높이", "Chiều cao dòng"),
  mermaid: pair("Mermaid 図", "Mermaid diagrams", "Mermaid 图表", "Mermaid 도표", "Sơ đồ Mermaid"),
  mermaid_font: pair("図の文字", "Diagram type", "图表文字", "도표 글자", "Chữ trong sơ đồ"),
  mermaid_gantt: pair("ガントチャート", "Gantt charts", "甘特图", "간트 차트", "Biểu đồ Gantt"),
  mermaid_gantt_auto: pair("自動調整", "Automatic sizing", "自动调整", "자동 맞춤", "Tự động chỉnh kích thước"),
  mermaid_gantt_auto_bar: pair("バーの自動調整", "Automatic bar sizing", "任务条自动调整", "막대 자동 맞춤", "Tự động chỉnh thanh"),
  mermaid_gantt_bar: pair("タスクのバー", "Task bars", "任务条", "작업 막대", "Thanh công việc"),
  mermaid_gantt_bar_padding: pair("バーの内側余白", "Bar padding", "任务条内边距", "막대 안쪽 여백", "Khoảng đệm thanh"),
  mermaid_gantt_font: pair("タスク名と軸の文字", "Task and axis labels", "任务和坐标轴标签", "작업과 축 이름", "Nhãn công việc và trục"),
  mermaid_gantt_max: pair("高さの上限", "Height limits", "高度上限", "높이 상한", "Giới hạn chiều cao"),
  mermaid_gantt_max_bar: pair("バーの最大高さ", "Maximum bar height", "任务条最大高度", "막대 최대 높이", "Chiều cao thanh tối đa"),
  mermaid_gantt_min: pair("高さの下限", "Minimum height", "高度下限", "높이 하한", "Chiều cao tối thiểu"),
  mermaid_gantt_min_bar: pair("バーの最小高さ", "Minimum bar height", "任务条最小高度", "막대 최소 높이", "Chiều cao thanh tối thiểu"),
  mermaid_gantt_section: pair("区分", "Sections", "任务分组", "구역", "Phần"),
  mermaid_gantt_section_font: pair("区分名の文字", "Section labels", "分组名称", "구역 이름", "Nhãn phần"),
  mermaid_gantt_text: pair("バー内の文字", "Text in bars", "任务条内文字", "막대 안의 글자", "Chữ trong thanh"),
  mermaid_gantt_text_line: pair("バー内の行高", "Line height in bars", "任务条内行高", "막대 안의 줄 높이", "Chiều cao dòng trong thanh"),
  mermaid_init: pair("初期設定", "Initialization", "初始设置", "초기 설정", "Khởi tạo"),
  margin: pair("外側の余白", "Margins", "外边距", "바깥 여백", "Lề ngoài"),
  padding: pair("内側の余白", "Padding", "内边距", "안쪽 여백", "Khoảng đệm"),
  page: pair("用紙", "Paper", "纸张", "용지", "Giấy"),
  page_font: pair("用紙の本文書式", "Body type on paper", "纸张正文字体", "용지 본문 글꼴", "Phông chữ nội dung trên giấy"),
  page_footer: pair("フッター", "Footer", "页脚", "바닥글", "Chân trang"),
  page_footer_border: pair("フッターの罫線", "Footer rule", "页脚分隔线", "바닥글 구분선", "Đường kẻ chân trang"),
  page_footer_padding: pair("フッターの内側余白", "Footer padding", "页脚内边距", "바닥글 안쪽 여백", "Khoảng đệm chân trang"),
  page_footer_font: pair("フッターの文字", "Footer type", "页脚文字", "바닥글 글자", "Phông chữ chân trang"),
  page_header: pair("ヘッダー", "Header", "页眉", "머리글", "Đầu trang"),
  page_header_border: pair("ヘッダーの罫線", "Header rule", "页眉分隔线", "머리글 구분선", "Đường kẻ đầu trang"),
  page_header_padding: pair("ヘッダーの内側余白", "Header padding", "页眉内边距", "머리글 안쪽 여백", "Khoảng đệm đầu trang"),
  page_header_font: pair("ヘッダーの文字", "Header type", "页眉文字", "머리글 글자", "Phông chữ đầu trang"),
  page_heading: pair("用紙の見出し", "Headings on paper", "纸张标题", "용지 제목", "Tiêu đề trên giấy"),
  page_heading_font: pair("用紙の見出し書体", "Heading type on paper", "纸张标题字体", "용지 제목 글꼴", "Phông chữ tiêu đề trên giấy"),
  page_margin: pair("用紙の余白", "Paper margins", "页边距", "용지 여백", "Lề trang"),
  page_number: pair("ページ番号", "Page numbering", "页码", "쪽 번호", "Đánh số trang"),
  page_number_font: pair("ページ番号の文字", "Page numeral type", "页码文字", "쪽 번호 글자", "Phông chữ số trang"),
  page_number_margin: pair("ページ番号の位置", "Page number offsets", "页码位置", "쪽 번호 위치", "Vị trí số trang"),
  table: pair("表", "Tables", "表格", "표", "Bảng"),
  table_cell: pair("表のセル", "Table cells", "表格单元格", "표 셀", "Ô trong bảng"),
  table_cell_padding: pair("セルの内側余白", "Cell padding", "单元格内边距", "셀 안쪽 여백", "Khoảng đệm ô"),
  text: pair("文字の背景色", "Text highlight", "文字背景色", "텍스트 배경색", "Màu nền văn bản"),
  toc: pair("目次", "Table of contents", "目录", "목차", "Mục lục"),
  toc_min: pair("目次の開始レベル", "First contents level", "目录起始级别", "목차 시작 단계", "Cấp đầu tiên trong mục lục"),
  video: pair("動画", "Video", "视频", "동영상", "Video"),
  video_poster: pair("動画のポスター", "Video poster", "视频封面", "동영상 표지", "Ảnh đại diện video"),
};

const categories: readonly HelpTopic[] = [
  {
    id: "category.text", parent: "reference", title: pair("文字とスタイル", "Text and styles", "文字与样式", "글자와 스타일", "Văn bản và kiểu"),
    body: pair("文字範囲を囲んで書式を指定する。繰り返し使う書式は define で定義し、後ろで use により参照する。",
      "Enclose a text run to format it. Use define to name a reusable style and use to apply it later.", "为一段文字添加格式。用 define 定义可复用的样式，然后用 use 引用。", "글자 범위를 정해 서식을 적용한다. define으로 재사용할 스타일을 정의하고 이후에 use로 적용한다.",
      "Bao quanh đoạn văn bản cần định dạng. Dùng define để đặt tên kiểu và use để áp dụng về sau."),
    related: ["param.font_size", "param.color", "param.define", "param.use"],
  },
  {
    id: "category.blocks", parent: "reference", title: pair("段落・表・レイアウト", "Paragraphs, tables and layout", "段落、表格与布局", "문단, 표 및 레이아웃", "Đoạn văn, bảng và bố cục"),
    body: pair("layout と ratio で領域を分け、gap で間隔を取る。layout_align と layout_valign で各領域にブロックを置き、align と valign でその中の文字・画像・動画を揃える。",
      "Divide space with layout and ratio. Set the gap between slots with gap. Place each block with layout_align and layout_valign. Align its text, image or video with align and valign.",
      "用 layout 和 ratio 划分区域，用 gap 设置间距。用 layout_align 和 layout_valign 放置块，用 align 和 valign 对齐块内的文字、图片和视频。",
      "layout과 ratio로 영역을 나누고 gap으로 간격을 정한다. layout_align과 layout_valign으로 블록을 배치하고 align과 valign으로 내부의 글자, 이미지, 동영상을 정렬한다.",
      "Chia vùng bằng layout và ratio, đặt khoảng cách bằng gap. Đặt khối trong ô bằng layout_align và layout_valign. Căn chữ, ảnh và video trong khối bằng align và valign."),
    related: ["group.layout", "param.align", "param.valign", "param.margin", "param.padding", "param.layout", "param.ratio", "group.table"],
  },
  {
    id: "category.paper", parent: "reference", title: pair("用紙・目次・見出し番号", "Paper, contents and numbering", "纸张、目录与编号", "용지, 목차 및 번호", "Giấy, mục lục và đánh số"),
    body: pair("用紙の範囲は設定変更と明示改ページで確認する。目次のリンクは対応する見出しへ移動する。",
      "Check page settings across explicit breaks and section boundaries. Contents links point to the corresponding headings.", "在设置边界和手动分页位置检查纸张设置。目录链接指向相应标题。", "설정이 바뀌는 위치와 명시적 쪽 나눔에서 용지 설정을 확인한다. 목차 링크로 해당 제목에 이동한다.",
      "Kiểm tra thiết lập trang tại chỗ ngắt trang và ranh giới các phần. Liên kết mục lục dẫn tới tiêu đề tương ứng."),
    related: ["group.page", "group.page_number", "group.toc", "group.heading_number"],
  },
  {
    id: "category.media", parent: "reference", title: pair("画像・動画・3D・図", "Images, video, 3D and diagrams", "图片、视频、3D 与图表", "이미지, 동영상, 3D 및 도표", "Hình ảnh, video, 3D và sơ đồ"),
    body: pair("画像・動画・3D は同じ Markdown の画像記法を使い、ファイル形式に応じて設定が適用される。図はコードブロックの直前に指定を置く。",
      "Images, videos and models share Markdown image syntax. File type determines which settings apply. Place diagram settings just above the code fence.", "图片、视频和模型都使用 Markdown 图片语法。文件类型决定适用的设置。图表设置写在代码块前一行。", "이미지, 동영상, 모델은 모두 Markdown 이미지 문법을 사용한다. 파일 형식에 따라 설정이 적용된다. 도표 설정은 코드 블록 바로 앞에 둔다.",
      "Ảnh, video và mô hình dùng chung cú pháp ảnh Markdown. Thiết lập áp dụng tùy loại tệp. Đặt thiết lập sơ đồ ngay trước khối mã."),
    related: ["param.width", "param.height", "param.align", "param.valign", "group.video", "group.3d", "group.mermaid"],
  },
];

function category(key: string): string {
  if (["3d", "mermaid", "video", "dummy"].includes(key)) return "category.media";
  if (["page", "heading", "toc"].includes(key)) return "category.paper";
  if (["font", "text", "letter", "ruby", "color", "underline", "strike", "use", "define"].includes(key)) return "category.text";
  return "category.blocks";
}

function parent(key: string): string {
  const separator = key.lastIndexOf("_");
  return separator < 0 ? category(key) : groupId(key.slice(0, separator));
}

const exampleKeys: Record<string, string> = {
  "3d": "3d_view", "3d_convert": "3d_convert_scale", "3d_camera": "3d_camera_position",
  font: "font_size", page: "page_size", page_header: "page_header_center", page_footer: "page_footer_center",
  page_number: "page_number_format", heading: "heading_number", table: "table_cell_padding",
};

/** These prefixes can themselves take a value, separately from their children. */
const combined: Record<string, string> = {
  dummy_text: "dummy_text:400(lang:en)",
  "3d_auto_rotate": "3d(auto(rotate:true(speed:1.5)))",
  "3d_convert": "3d(convert:force(scale:0.5 up:y))",
  "3d_turn_table": "3d(turn(table:true(axis:y speed:1)))",
  heading_number: "heading(number:true(from:2 depth:2))",
  layout: "layout:row(align:center valign:center) ratio:1:1",
  page_footer: 'page(footer:true(right:"Draft"))',
  page_header: 'page(header:true(left:"Report"))',
  margin: "margin:2mm(left:auto)",
  padding: "padding:2mm(x:4mm left:8mm)",
  page_header_padding: "page(header(padding:1mm(x:2mm)))",
  page_footer_padding: "page(footer(padding:1mm(y:2mm)))",
  page_margin: "page(margin:15mm(top:10mm))",
  page_number: 'page(number:bottom-center(format:"{page} / {total}"))',
  table_cell_padding: "table(cell(padding:1mm(x:2mm)))",
  toc: 'toc:true(title:"Contents" depth:3)',
  video_poster: "video(poster:./poster.png(time:5s))",
};

function groupTopic(key: string): HelpTopic {
  const title = groups[key];
  const prefix = key + "_";
  const fields = KMARK_PARAM_SPECS.filter(s => s.name.startsWith(prefix));
  const subgroups = KMARK_PARAM_GROUPS.filter(g => parent(g) === groupId(key));
  const direct = fields.filter(s => s.path.length === key.split("_").length + 1);
  const spec = params.get(exampleKeys[key]) ?? fields[0];
  const value = referenceCopy[spec.name].value;
  const flat = tick(spec.name + ":" + value);
  const short = tick(groupedPath(spec, value));
  const links = [...subgroups.map(groupId), ...direct.map(s => paramId(s.name))];
  if (key === "table") links.push(paramId("ratio"));
  if (params.has(key)) links.unshift(paramId(key));
  const body = (lang: HelpLanguage) => {
    const labels = links.map(id => {
      const name = id.slice(id.indexOf(".") + 1);
      const isGroup = id.startsWith("group.");
      const localized = isGroup ? groups[name][lang] : parameterLocale(name, lang)?.label;
      return "- [" + name + (isGroup ? "(…)" : "") + " · " + localized + "](#" + id + ")";
    });
    const intro = pair(
      tick(prefix) + " で始まる設定を括弧内にまとめられる。" + short + " と " + flat + " は同じ指定。",
      "Group keys starting with " + tick(prefix) + " in parentheses. " + short + " has the same effect as " + flat + ".",
      "可在括号内合并以 " + tick(prefix) + " 开头的设置。" + short + " 与 " + flat + " 等效。",
      tick(prefix) + "로 시작하는 설정을 괄호로 묶는다. " + short + " 표기는 " + flat + " 표기와 같다.",
      "Nhóm các khóa bắt đầu bằng " + tick(prefix) + " trong ngoặc. " + short + " tương đương với " + flat + ".",
    );
    const own = combined[key]
      ? pair("親と子を同時に指定できる。例 ", "The parent can also take a value, as in ", "父项和子项可以同时赋值。例如 ", "상위 항목과 하위 항목에 값을 함께 지정할 수 있다. 예 ", "Có thể gán giá trị cho cả mục cha, ví dụ ")[lang] + tick(combined[key])
      : pair("この名前はグループ専用。値は子項目に指定する。", "This name only groups settings. Assign values to the child fields.", "此名称只用于分组。请给子项赋值。", "이 이름은 그룹 전용이다. 값은 하위 항목에 지정한다.", "Tên này chỉ dùng để nhóm thiết lập. Hãy gán giá trị cho mục con.")[lang];
    return [intro[lang], own, "### " + pair("項目", "Fields", "项目", "항목", "Các trường")[lang], labels.join("\n")].join("\n\n");
  };
  return {
    id: groupId(key), parent: parent(key),
    title: all(lang => key + "(…) · " + title[lang]),
    body: all(body),
    keywords: [key, key + "(", title.ja, title.en],
    examples: [parameterExample(spec, true)],
    related: [paramId(spec.name), ...(params.has(key) ? [paramId(key)] : [])],
  };
}

function parameterTopic(spec: KmarkParamSpec): HelpTopic {
  const key = spec.name;
  const title = referenceCopy[key].name;
  const owner = groupKeys.has(key) ? groupId(key) : parent(key);
  return {
    id: paramId(key), parent: owner,
    title: all(lang => key + " · " + parameterLocale(key, lang)!.label),
    body: all(lang => parameterBody(spec, lang)),
    keywords: [key, spec.label, title, ...spec.aliases ?? [], ...spec.values ?? []],
    examples: [parameterExample(spec, false)],
    related: key === "ratio" ? [owner, "formatting.ratio", "param.layout", "param.gap", "param.wrap", "group.table"]
      : key === "underline" || key === "font_style" ? [owner, "formatting.underline"] : [owner],
  };
}

const root: HelpTopic = {
  id: "reference",
  title: pair("パラメータ一覧", "Parameter reference", "参数参考", "매개변수 참조", "Tra cứu tham số"),
  keywords: ["kMark", "設定", "記法", "移行", "migration", "parameters", "syntax"],
  body: pair(
    "公開パラメータ " + params.size + " 件とグループ " + groupKeys.size + " 件。名前、用途、旧名から検索できる。\n\n"
    + categories.map(c => "- [" + c.title.ja + "](#" + c.id + ")").join("\n")
    + "\n\n### 記法と優先順位\n\n括弧は長い名前の共通部分をまとめる。本文の範囲を指定するには開始の \x60{\x60 と終了の \x60}\x60 を使う。同じキーを繰り返した場合は最後の有効値が優先される。\n\n"
    + "複数行の指定は \x60<!--\x60 と同じ行に \x60kmark\x60 または \x60k\x60 を置く。\x60//\x60 から行末と \x60/* … */\x60 の中はコメントになる。\n\n"
    + "### 旧記法の移行\n\n詳細パネルの「文書の旧記法を変換」で旧名を変換し、プレビューを確認して保存する。変換はまとめて元に戻せる。",
    "Browse " + params.size + " parameters and " + groupKeys.size + " groups. Search by name, purpose or legacy spelling.\n\n"
    + categories.map(c => "- [" + c.title.en + "](#" + c.id + ")").join("\n")
    + "\n\n### Syntax and precedence\n\nParentheses group keys by their shared prefix. Use \x60{\x60 and \x60}\x60 to enclose a range of content. When a field occurs more than once, its last valid value wins.\n\n"
    + "Start a multiline directive with \x60kmark\x60 or \x60k\x60 on the same line as \x60<!--\x60. Use \x60//\x60 for the rest of a line or \x60/* … */\x60 for a block comment.\n\n"
    + "### Migrating older documents\n\nUse the legacy syntax conversion command in the details panel, check the preview and save. The conversion can be undone in one step.",
    "共有 " + params.size + " 个公开参数和 " + groupKeys.size + " 个分组。可以按名称、用途或旧名称搜索。\n\n"
    + categories.map(c => "- [" + c.title.zh + "](#" + c.id + ")").join("\n")
    + "\n\n### 语法与优先级\n\n括号可合并具有相同前缀的键。用 \x60{\x60 和 \x60}\x60 包围内容范围。同一项多次出现时以最后一个有效值为准。\n\n"
    + "多行指令需将 \x60kmark\x60 或 \x60k\x60 写在 \x60<!--\x60 所在行。用 \x60//\x60 注释行内剩余部分，用 \x60/* … */\x60 注释一段内容。\n\n"
    + "### 从旧语法迁移\n\n在详细面板中运行旧语法转换，查看预览后保存。可以一次性撤销整个转换。",
    "공개 매개변수 " + params.size + "개와 그룹 " + groupKeys.size + "개가 있다. 이름, 용도, 이전 이름으로 검색할 수 있다.\n\n"
    + categories.map(c => "- [" + c.title.ko + "](#" + c.id + ")").join("\n")
    + "\n\n### 문법과 우선순위\n\n괄호로 같은 접두사의 키를 묶는다. 본문 범위는 \x60{\x60 와 \x60}\x60 로 지정한다. 같은 키를 여러 번 쓰면 마지막 유효 값이 적용된다.\n\n"
    + "여러 줄에 걸쳐 쓸 때는 \x60<!--\x60 와 같은 줄에 \x60kmark\x60 또는 \x60k\x60 를 쓴다. \x60//\x60 부터 줄 끝까지 또는 \x60/* … */\x60 사이는 주석이다.\n\n"
    + "### 이전 문법 변환\n\n세부 설정 패널에서 이전 문법 변환을 실행하고 미리 보기를 확인한 후 저장한다. 한 번에 실행 취소할 수 있다.",
    "Có " + params.size + " tham số và " + groupKeys.size + " nhóm. Tìm theo tên, công dụng hoặc tên cũ.\n\n" + categories.map(c => "- [" + c.title.vi + "](#" + c.id + ")").join("\n") + "\n\n### Cú pháp và thứ tự ưu tiên\n\nDùng ngoặc để nhóm các khóa cùng tiền tố. Đặt nội dung giữa \x60{\x60 và \x60}\x60. Giá trị hợp lệ cuối cùng của mỗi khóa được ưu tiên.\n\nVới chỉ thị nhiều dòng, đặt \x60kmark\x60 hoặc \x60k\x60 cùng dòng với \x60<!--\x60. Dùng \x60//\x60 để chú thích đến cuối dòng hoặc \x60/* … */\x60 cho một đoạn.\n\n### Chuyển đổi cú pháp cũ\n\nChọn chuyển đổi trong bảng định dạng, xem trước rồi lưu. Có thể hoàn tác một lần.",
  ),
  examples: [{
    code: "<!-- kmark {\n  font(size:14pt weight:bold)\n  color:#2563eb\n-->\nSample\n<!-- kmark } -->\nBody",
    result: pair("Sample だけが青い 14 pt の太字になる。", "Only Sample appears in blue, bold 14 pt type.", "只有 Sample 使用 14 pt 蓝色粗体。", "Sample만 14pt 파란색 굵은 글자로 표시된다.", "Chỉ Sample có chữ đậm màu xanh cỡ 14 pt."),
  }],
  related: ["param.font_size", "group.page", "param.define", "param.use"],
};

export const referenceTopics: readonly HelpTopic[] = [
  root,
  ...categories,
  ...KMARK_PARAM_GROUPS.map(groupTopic),
  ...KMARK_PARAM_SPECS.map(parameterTopic),
];
