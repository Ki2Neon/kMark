import { parameterLocale } from "../../help/parameterLocale";
import type { HelpLanguage } from "../../help/types";
import type { KmarkCompletionSection, KmarkParamSpec, KmarkSnippetSpec } from "../core/types";
import { KMARK_PARAM_SPECS } from "./kmarkParamSpecs";
import { KMARK_SNIPPET_SPECS } from "./kmarkSnippetSpecs";

type Text = Readonly<Record<HelpLanguage, string>>;
const text = (ja: string, en: string, zh: string, ko: string, vi: string): Text => ({ ja, en, zh, ko, vi });

export const completionSections: Readonly<Record<KmarkCompletionSection, Text>> = {
  dummy: text("ダミー", "Samples", "示例素材", "예시 자료", "Mẫu"),
  image: text("画像", "Image", "图片", "이미지", "Hình ảnh"),
  video: text("動画", "Video", "视频", "동영상", "Video"),
  model: text("3D モデル", "3D model", "3D 模型", "3D 모델", "Mô hình 3D"),
  mermaid: text("Mermaid", "Mermaid", "Mermaid", "Mermaid", "Mermaid"),
  plantuml: text("PlantUML", "PlantUML", "PlantUML", "PlantUML", "PlantUML"),
  heading: text("見出し", "Heading", "标题", "제목", "Tiêu đề"),
  page: text("用紙", "Paper", "纸张", "용지", "Giấy"),
  scope: text("範囲", "Scope", "范围", "범위", "Phạm vi"),
  table: text("表", "Table", "表格", "표", "Bảng"),
  text: text("文字", "Text", "文字", "글자", "Văn bản"),
  toc: text("目次", "Contents", "目录", "목차", "Mục lục"),
  style: text("スタイル", "Style", "样式", "스타일", "Kiểu"),
  snippet: text("スニペット", "Snippet", "代码片段", "코드 조각", "Đoạn mã"),
  general: text("全般", "General", "常规", "일반", "Chung"),
};

export const completionTerms = {
  group: text("グループ", "Group", "分组", "그룹", "Nhóm"),
  directory: text("フォルダー", "Folder", "文件夹", "폴더", "Thư mục"),
  font: text("端末のフォント", "Installed font", "本机字体", "설치된 글꼴", "Phông chữ đã cài"),
  title: text("タイトル", "Title", "标题", "제목", "Tiêu đề"),
  use: text("定義済みスタイルを適用", "Apply named style", "应用已定义的样式", "정의된 스타일 적용", "Áp dụng kiểu đã định nghĩa"),
};

type Translation = { label: Text; description: Omit<Text, "ja"> };
function snippet(label: Text, en: string, zh: string, ko: string, vi: string): Translation {
  return { label, description: { en, zh, ko, vi } };
}

const snippets: Readonly<Record<string, Translation>> = {
  "align right": snippet(text("右揃え", "Align right", "右对齐", "오른쪽 정렬", "Căn phải"),
    "Align the text to the right of the block.", "让文字靠块的右侧对齐。", "블록 안의 글자를 오른쪽에 맞춘다.", "Căn văn bản về bên phải khối."),
  "align center": snippet(text("中央揃え", "Center text", "居中对齐", "가운데 정렬", "Căn giữa văn bản"),
    "Center the text inside the block.", "将文字在块内居中。", "블록 안의 글자를 가운데에 맞춘다.", "Căn văn bản ở giữa khối."),
  "image size": snippet(text("画像の寸法", "Image dimensions", "图片尺寸", "이미지 크기", "Kích thước ảnh"),
    "Set both image dimensions.", "同时设置图片的宽度和高度。", "이미지의 너비와 높이를 함께 정한다.", "Đặt cả chiều rộng và chiều cao ảnh."),
  "image width": snippet(text("画像の幅", "Image width", "图片宽度", "이미지 너비", "Chiều rộng ảnh"),
    "Set only the image width.", "仅设置图片宽度。", "이미지 너비만 지정한다.", "Chỉ đặt chiều rộng ảnh."),
  "image border": snippet(text("画像の枠線", "Image border", "图片边框", "이미지 테두리", "Viền ảnh"),
    "Add a border to the image.", "给图片添加边框。", "이미지에 테두리를 추가한다.", "Thêm đường viền cho ảnh."),
  "scope row": snippet(text("横並びの範囲", "Row layout", "横向排列", "가로 배치", "Bố cục theo hàng"),
    "Arrange the blocks inside this scope in a row.", "将范围内的块横向排列。", "범위 안의 블록을 가로로 나열한다.", "Xếp các khối trong phạm vi này thành một hàng."),
  "scope column": snippet(text("縦並びの範囲", "Column layout", "纵向排列", "세로 배치", "Bố cục theo cột"),
    "Stack the blocks inside this scope vertically.", "将范围内的块纵向排列。", "범위 안의 블록을 세로로 나열한다.", "Xếp dọc các khối trong phạm vi này."),
  "page A4 vertical": snippet(text("A4 縦", "A4 portrait", "A4 纵向", "A4 세로", "A4 dọc"),
    "Use portrait A4 paper for this scope.", "设置纵向 A4 纸。", "범위에 세로 A4 용지를 적용한다.", "Dùng giấy A4 dọc cho phạm vi này."),
  "page A4 horizontal": snippet(text("A4 横", "A4 landscape", "A4 横向", "A4 가로", "A4 ngang"),
    "Use landscape A4 paper for this scope.", "设置横向 A4 纸。", "범위에 가로 A4 용지를 적용한다.", "Dùng giấy A4 ngang cho phạm vi này."),
  "page header": snippet(text("ヘッダー", "Page header", "页眉", "머리글", "Đầu trang"),
    "Set left header text.", "设置左侧页眉。", "왼쪽 머리글을 지정한다.", "Đặt văn bản bên trái đầu trang."),
  toc: snippet(text("目次の挿入", "Table of contents", "插入目录", "목차 삽입", "Mục lục"),
    "Build a table of contents from the following headings.", "根据后续标题生成目录。", "이후의 제목으로 목차를 만든다.", "Tạo mục lục từ các tiêu đề sau đây."),
  "heading number": snippet(text("見出しの階層番号", "Heading numbers", "标题分级编号", "제목 단계별 번호", "Số tiêu đề"),
    "Number headings by their level.", "按层级为标题编号。", "제목 단계에 따라 번호를 매긴다.", "Đánh số tiêu đề theo cấp."),
  "table compact": snippet(text("表の余白と文字詰め", "Compact table", "紧凑表格", "좁은 표", "Bảng thu gọn"),
    "Reduce cell padding and text size.", "缩小单元格内边距和字号。", "셀 여백과 글자 크기를 줄인다.", "Giảm khoảng đệm ô và cỡ chữ."),
  "use style": snippet(text("スタイルの適用", "Use style", "应用样式", "스타일 적용", "Áp dụng kiểu"),
    "Reference a style defined earlier.", "引用前面定义的样式。", "앞에서 정의한 스타일을 참조한다.", "Tham chiếu kiểu đã định nghĩa trước đó."),
};

export function snippetText(spec: KmarkSnippetSpec, language: HelpLanguage) {
  const translation = snippets[spec.label];
  return {
    label: translation.label[language],
    description: language === "ja" ? spec.description : translation.description[language],
  };
}

const labels = new Map<HelpLanguage, ReadonlyMap<string, ReturnType<typeof parameterLocale>>>();
const multiword = new Map<HelpLanguage, readonly string[]>();

function localizedFields(language: HelpLanguage) {
  let fields = labels.get(language);
  if (!fields) {
    fields = new Map(KMARK_PARAM_SPECS.map(spec => [spec.name, parameterLocale(spec.name, language)]));
    labels.set(language, fields);
  }
  return fields;
}

export function parameterText(spec: KmarkParamSpec, language: HelpLanguage) {
  return localizedFields(language).get(spec.name)!;
}

/** A translated label can span several words. Extend only a known label
 * prefix, never an earlier value, separator or content outside the directive.
 */
export function localizedPrefix(body: string, prefix: string, language: HelpLanguage): string {
  if (!prefix || !body.slice(0, -prefix.length).endsWith(" ")) return prefix;
  let words = multiword.get(language);
  if (!words) {
    words = [
      ...Array.from(localizedFields(language).values(), item => item!.label),
      ...KMARK_SNIPPET_SPECS.flatMap(spec => [spec.label, snippetText(spec, language).label]),
    ].filter(label => label.includes(" ")).map(label => label.toLowerCase());
    multiword.set(language, words);
  }
  const phrase = /(?:^|[\s({])([\p{L}\p{N}]+(?: [\p{L}\p{N}]+){1,4})$/u.exec(body.slice(-100))?.[1];
  if (!phrase) return prefix;
  for (let candidate = phrase; candidate.includes(" "); candidate = candidate.slice(candidate.indexOf(" ") + 1)) {
    const part = candidate.toLowerCase();
    if (words.some(word => word.startsWith(part))) return candidate;
  }
  return prefix;
}
