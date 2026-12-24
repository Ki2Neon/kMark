import schema from "../kmark-completion/schema/kmark-param-schema.json";
import { referenceCopy } from "./referenceContent";
import { translations } from "./referenceTranslations";
import type { HelpLanguage } from "./types";

type ParameterText = { readonly label: string; readonly description: string; readonly constraints: string };
const ratioSlot = {
  en: "Applies inside a slot created by ratio.",
  zh: "仅在 ratio 划分的区域内生效。",
  ko: "ratio로 나눈 칸 안에서 적용된다.",
  vi: "Áp dụng trong ô chia bằng ratio.",
};
const constraintText: Readonly<Record<string, Record<"en" | "zh" | "ko" | "vi", string>>> = {
  layout_align: ratioSlot,
  layout_valign: ratioSlot,
  dummy_text: { en: "Use 1–100,000 characters. The default language follows kMark.", zh: "1–100000 个字符。默认采用 kMark 的界面语言。", ko: "1~100000자. 기본 언어는 kMark 표시 언어를 따른다.", vi: "Dùng 1–100.000 ký tự. Mặc định theo ngôn ngữ kMark." },
  dummy_text_lang: { en: "Use together with dummy_text.", zh: "与 dummy_text 搭配使用。", ko: "dummy_text와 함께 사용한다.", vi: "Dùng cùng dummy_text." },
  valign: { en: "The block needs extra height for vertical alignment to be visible.", zh: "仅在块内有额外高度时生效。", ko: "블록 안에 남는 높이가 있어야 한다.", vi: "Khối cần có chiều cao dư để thấy hiệu ứng căn dọc." },
  page_valign: { en: "Placement is relative to the current sheet’s text area.", zh: "相对于当前纸张的正文区定位。", ko: "현재 용지의 본문 영역을 기준으로 한다.", vi: "Vị trí tính theo vùng văn bản của trang hiện tại." },
  toc: { en: "Only headings after the directive are included.", zh: "只收录指令之后的标题。", ko: "지시문 다음에 있는 제목만 포함한다.", vi: "Chỉ gồm các tiêu đề sau chỉ thị." },
  toc_depth: { en: "Must be at least toc_min_depth.", zh: "不得低于 toc_min_depth。", ko: "toc_min_depth 이상이어야 한다.", vi: "Không nhỏ hơn toc_min_depth." },
  toc_min_depth: { en: "Must not exceed toc_depth.", zh: "不得高于 toc_depth。", ko: "toc_depth 이하여야 한다.", vi: "Không lớn hơn toc_depth." },
  toc_title: { en: 'Use an empty string "" to hide the title.', zh: "空字符串可隐藏标题。", ko: "빈 문자열로 제목을 숨긴다.", vi: "Dùng chuỗi rỗng \"\" để ẩn tiêu đề." },
  video_autoplay: { en: "Some browsers require muted playback.", zh: "部分浏览器要求静音。", ko: "일부 브라우저에서는 음소거가 필요하다.", vi: "Một số trình duyệt yêu cầu tắt tiếng." },
  video_poster_time: { en: "An explicit video_poster takes precedence.", zh: "优先使用 video_poster。", ko: "video_poster가 우선한다.", vi: "video_poster được chỉ định trực tiếp sẽ được ưu tiên." },
  "3d_fov": { en: "Applies to perspective projection.", zh: "仅在透视投影中生效。", ko: "원근 투영에서만 적용된다.", vi: "Áp dụng cho phép chiếu phối cảnh." },
  "3d_camera_position": { en: "Overrides view direction, angles and distance.", zh: "优先于视角方向、角度和距离。", ko: "방향, 각도, 거리보다 우선한다.", vi: "Ghi đè hướng nhìn, góc và khoảng cách." },
  "3d_auto_rotate_speed": { en: "Requires 3d_auto_rotate:true.", zh: "需开启 3d_auto_rotate:true。", ko: "3d_auto_rotate:true가 필요하다.", vi: "Cần 3d_auto_rotate:true." },
  "3d_turn_table_speed": { en: "Requires 3d_turn_table:true.", zh: "需开启 3d_turn_table:true。", ko: "3d_turn_table:true가 필요하다.", vi: "Cần 3d_turn_table:true." },
  "3d_turn_table_axis": { en: "Requires 3d_turn_table:true.", zh: "需开启 3d_turn_table:true。", ko: "3d_turn_table:true가 필요하다.", vi: "Cần 3d_turn_table:true." },
  "3d_convert": { en: "GLB files already have the target format. Use never to skip automatic conversion.", zh: "GLB 无需转换。never 关闭自动转换。", ko: "GLB는 변환할 필요가 없다. never는 자동 변환을 끈다.", vi: "GLB đã đúng định dạng. Dùng never để bỏ qua chuyển đổi tự động." },
  "3d_convert_force": { en: "3d_convert:never takes precedence.", zh: "3d_convert:never 优先。", ko: "3d_convert:never가 우선한다.", vi: "3d_convert:never được ưu tiên." },
  "3d_convert_scale": { en: "OBJ and STL only. The value must remain positive and finite at single precision.", zh: "仅限 OBJ 和 STL。必须为有限的正单精度数。", ko: "OBJ와 STL만 지원한다. 유한한 양의 단정밀도 수여야 한다.", vi: "Chỉ OBJ và STL. Giá trị phải dương và hữu hạn ở độ chính xác đơn." },
  "3d_convert_up": { en: "OBJ and STL only.", zh: "仅限 OBJ 和 STL。", ko: "OBJ와 STL만 지원한다.", vi: "Chỉ OBJ và STL." },
  "3d_convert_center": { en: "OBJ and STL only.", zh: "仅限 OBJ 和 STL。", ko: "OBJ와 STL만 지원한다.", vi: "Chỉ OBJ và STL." },
  layout: { en: "Applies to the entire scope.", zh: "应用于整个范围。", ko: "범위 전체에 적용된다.", vi: "Áp dụng cho cả phạm vi." },
  ratio: { en: "Separate positive integer weights or fixed lengths with colons.", zh: "用冒号分隔正整数比例或固定尺寸。", ko: "양의 정수 비율이나 고정 길이를 콜론으로 구분한다.", vi: "Phân cách trọng số nguyên dương hoặc độ dài cố định bằng dấu hai chấm." },
  gap: { en: "Sets spacing between items inside the scope.", zh: "设置范围内子项的间距。", ko: "범위 안의 요소 사이 간격이다.", vi: "Đặt khoảng cách giữa các mục trong phạm vi." },
  wrap: { en: "Use within a layout that may need to wrap.", zh: "在布局内换行。", ko: "레이아웃 안에서 줄을 바꾼다.", vi: "Dùng trong bố cục có thể cần xuống dòng." },
  page_size: { en: "Supply both dimensions for custom paper. Aspect ratio presets initially use landscape orientation.", zh: "custom 必须同时设置宽高。比例预设默认为横向。", ko: "custom에는 너비와 높이가 모두 필요하다. 비율로 지정하면 처음에 가로 방향이 된다.", vi: "Đặt cả hai kích thước cho giấy tùy chỉnh. Mẫu tỷ lệ khung hình mặc định nằm ngang." },
  page_direction: { en: "Use vertical for portrait and horizontal for landscape.", zh: "vertical 为纵向，horizontal 为横向。", ko: "vertical은 세로, horizontal은 가로이다.", vi: "Dùng vertical cho hướng dọc và horizontal cho hướng ngang." },
  page_width: { en: "Specify page_height as well.", zh: "与 page_height 一起设置。", ko: "page_height와 함께 지정한다.", vi: "Đặt cả page_height." },
  page_height: { en: "Specify page_width as well.", zh: "与 page_width 一起设置。", ko: "page_width와 함께 지정한다.", vi: "Đặt cả page_width." },
  mermaid_theme: { en: "Use 1–64 ASCII letters, digits, hyphens or underscores.", zh: "1 至 64 个 ASCII 字母、数字、连字符或下划线。", ko: "영문자, 숫자, 붙임표, 밑줄을 1~64자 사용한다.", vi: "Dùng 1–64 chữ cái ASCII, chữ số, dấu gạch nối hoặc gạch dưới." },
  mermaid_background: { en: "Overrides block_background.", zh: "优先于 block_background。", ko: "block_background보다 우선한다.", vi: "Ghi đè block_background." },
  page_header: { en: "Setting false also clears header text.", zh: "false 同时清除页眉文字。", ko: "false는 머리글 내용도 지운다.", vi: "Đặt false cũng xóa nội dung đầu trang." },
  page_footer: { en: "Setting false also clears footer text.", zh: "false 同时清除页脚文字。", ko: "false는 바닥글 내용도 지운다.", vi: "Đặt false cũng xóa nội dung chân trang." },
  page_number_format: { en: "Use {page} and {total}. The format cannot be empty.", zh: "支持 {page} 和 {total}，不可为空。", ko: "{page}와 {total}을 사용할 수 있다. 빈 문자열은 허용하지 않는다.", vi: "Dùng {page} và {total}. Định dạng không được rỗng." },
  page_number_start: { en: "Used at the start of the document or when page_number_reset:true begins a new sequence.", zh: "用于文档开头或 page_number_reset:true 的区间。", ko: "문서 시작이나 page_number_reset:true인 구간에 사용한다.", vi: "Dùng ở đầu tài liệu hoặc khi page_number_reset:true bắt đầu dãy số mới." },
  page_number_reset: { en: "Applied once at the start of the range.", zh: "仅在范围开头执行一次。", ko: "범위 시작에서 한 번만 적용한다.", vi: "Áp dụng một lần ở đầu phạm vi." },
  page_number_visible: { en: "The position stays in place when visibility changes.", zh: "保留原位置并切换显示状态。", ko: "위치를 유지하고 표시 여부만 전환한다.", vi: "Vị trí giữ nguyên khi thay đổi trạng thái hiển thị." },
  define: { en: "Use a standalone comment. Redefinitions affect later uses.", zh: "使用独立注释定义，重新定义只影响后续引用。", ko: "별도 주석에 정의한다. 다시 정의하면 이후 참조에 적용된다.", vi: "Dùng chú thích riêng. Định nghĩa lại ảnh hưởng đến các lần dùng sau." },
  use: { en: "The definition must precede this use. Explicit fields take priority.", zh: "需先定义再引用。直接指定的值优先。", ko: "먼저 정의해야 한다. 직접 지정한 값이 우선한다.", vi: "Phải định nghĩa trước khi dùng. Các trường ghi trực tiếp được ưu tiên." },
};

const byName = new Map<string, typeof schema.params[number]>();
for (const spec of schema.params) {
  byName.set(spec.name, spec);
  for (const alias of spec.aliases) byName.set(alias, spec);
}

/** Shared wording for help, the details panel and parameter completion. */
export function parameterLocale(name: string, language: HelpLanguage): ParameterText | undefined {
  const spec = byName.get(name);
  if (!spec) return undefined;
  if (language === "ja") return { label: spec.label, description: spec.description, constraints: spec.constraints };
  const key = spec.name;
  const constraints = spec.constraints ? constraintText[key][language] : "";
  if (language === "en") {
    const { name: label, description } = referenceCopy[key];
    return { label, description, constraints };
  }
  const { label, description } = translations[key][language];
  return { label, description, constraints };
}
