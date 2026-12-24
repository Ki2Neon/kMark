import type { KmarkParamSpec } from "../kmark-completion/core/types";
import type { HelpLanguage, LocalText } from "./types";
import { groupedPath } from "./referenceExamples";
import { parameterLocale } from "./parameterLocale";
import { referenceCopy } from "./referenceContent";

const pair = (ja: string, en: string, zh: string, ko: string, vi: string): LocalText => ({ ja, en, zh, ko, vi });
const tick = (s: string) => "\x60" + s + "\x60";

const placements: Record<string, LocalText> = {
  single: pair("単発", "Single directive", "单次指令", "단일 지시문", "Chỉ thị đơn"),
  inline: pair("文字範囲", "Inline range", "文字范围", "문자 범위", "Phạm vi trong dòng"),
  scope: pair("範囲", "Block scope", "块范围", "블록 범위", "Phạm vi khối"),
  page: pair("用紙設定", "Page settings", "页面设置", "용지 설정", "Thiết lập trang"),
  definition: pair("スタイル定義", "Style definition", "样式定义", "스타일 정의", "Định nghĩa kiểu"),
};

const targets: Record<string, LocalText> = {
  text: pair("本文", "Body text", "正文", "본문", "Nội dung"), heading: pair("見出し", "Headings", "标题", "제목", "Tiêu đề"), table: pair("表", "Tables", "表格", "표", "Bảng"),
  image: pair("画像", "Images", "图片", "이미지", "Hình ảnh"), video: pair("動画", "Video", "视频", "동영상", "Video"), model: pair("3D モデル", "3D models", "3D 模型", "3D 모델", "Mô hình 3D"),
  toc: pair("目次", "Contents", "目录", "목차", "Mục lục"), mermaid: pair("Mermaid", "Mermaid", "Mermaid", "Mermaid", "Mermaid"), plantuml: pair("PlantUML", "PlantUML", "PlantUML", "PlantUML", "PlantUML"),
};

const destinations: Record<string, LocalText> = {
  preview: pair("プレビュー", "Preview", "预览", "미리 보기", "Xem trước"), print: pair("印刷", "Print", "打印", "인쇄", "In"), paper: pair("用紙表示", "Paper view", "纸张视图", "용지 보기", "Chế độ giấy"),
  conversion: pair("変換", "Conversion", "转换", "변환", "Chuyển đổi"), definition: pair("定義", "Style definitions", "样式定义", "스타일 정의", "Định nghĩa kiểu"),
};


const lengths = pair("非負の長さ。単位なしの整数は px", "Nonnegative length. A bare integer means px.", "非负长度。无单位的整数按 px 计算", "음이 아닌 길이. 단위가 없는 정수는 px로 처리한다.", "Độ dài không âm. Số nguyên không có đơn vị được tính bằng px.");
const boxes = pair("1〜4 個。全辺、上下・左右、上・左右・下、上・右・下・左の順", "Use 1–4 lengths for all sides, vertical and horizontal, top and sides and bottom, or clockwise from the top.", "1 至 4 个长度。依次表示四边、上下和左右、上和左右和下，或从上方顺时针指定四边", "길이 1~4개. 전체, 상하와 좌우, 위와 좌우와 아래 또는 위쪽부터 시계 방향으로 지정한다.", "Dùng 1–4 độ dài cho cả bốn cạnh, dọc và ngang, trên và hai bên và dưới, hoặc theo chiều kim đồng hồ từ trên.");
const valueTypes: Record<string, LocalText> = {
  length: lengths, size: lengths,
  ratio: pair("単位なしの正整数は比率。単位付きの正の長さは固定寸法で小数も可。", "Positive integers are weights. Positive lengths with units are fixed and may include decimals.", "无单位的正整数表示比例。带单位的正数表示固定长度，可含小数。", "단위 없는 양의 정수는 비율이다. 단위를 붙인 양수는 고정 길이이며 소수도 허용한다.", "Số nguyên dương là trọng số. Độ dài dương kèm đơn vị là kích thước cố định, có thể có phần thập phân."),
  physicalLength: pair("単位付きの非負の長さ", "Nonnegative length with a unit", "带单位的非负长度", "단위가 있는 음이 아닌 길이", "Độ dài không âm kèm đơn vị"),
  angle: pair("角度。単位なしは度", "Angle. A bare number means degrees.", "角度。省略单位时使用度", "각도. 단위가 없으면 도 단위로 해석한다.", "Góc. Số không có đơn vị được tính bằng độ."),
  margin: pair(boxes.ja + "。auto も可", boxes.en + " Each side also accepts auto.", boxes.zh + "。也允许 auto", boxes.ko + " auto도 허용한다.", boxes.vi + " Mỗi cạnh cũng nhận auto."),
  padding: boxes,
  tablePadding: pair("長さを 1 個または 2 個。全辺、または上下・左右", "One length for all sides, or vertical followed by horizontal", "1 或 2 个长度。四边统一或分别设置上下和左右", "길이 1개로 전체를 지정하거나 2개로 상하와 좌우를 지정한다.", "Một độ dài cho mọi cạnh hoặc chiều dọc rồi chiều ngang"),
  time: pair("秒数または時刻。5s、01:23.5、01:02:03", "Nonnegative seconds or a time such as 5s, 01:23.5 or 01:02:03", "秒数或时间，如 5s、01:23.5、01:02:03", "초 단위 또는 5s, 01:23.5, 01:02:03 형식의 시간", "Số giây không âm hoặc mốc thời gian như 5s, 01:23.5 hoặc 01:02:03"),
  vector3: pair("有限数 3 個を x,y,z の順にカンマ区切り", "Three finite coordinates separated by commas in x,y,z order", "用逗号分隔的三个有限数，顺序为 x,y,z", "x,y,z 순서로 쉼표로 구분한 유한수 3개", "Ba tọa độ hữu hạn theo thứ tự x,y,z, phân cách bằng dấu phẩy"),
  optionalText: pair('文字列。空文字 "" も可', 'Text, including the empty string ""', "字符串，允许空字符串 \"\"", "빈 문자열 \"\"을 포함한 문자열", "Văn bản, kể cả chuỗi rỗng \"\""),
  string: pair("空でない文字列", "Nonempty text", "非空字符串", "비어 있지 않은 문자열", "Văn bản không rỗng"),
  path: pair("画像ファイルのパス", "Path to an image file", "图片文件路径", "이미지 파일 경로", "Đường dẫn đến tệp ảnh"),
  ruby: pair("読み仮名。山括弧とバッククォートは使用不可", "Reading text without angle brackets or backticks", "读音，不可含尖括号或反引号", "꺾쇠괄호와 백틱을 제외한 읽는 법", "Cách đọc không chứa dấu ngoặc nhọn < > hoặc dấu huyền ngược"),
  font: pair('フォント名。空白を含む名前は "Yu Gothic" のように引用', 'Font family. Quote names with spaces, as in "Yu Gothic".', "字体名称。含空格时用引号括起，如 \"Yu Gothic\"", "글꼴 이름. 공백이 있으면 \"Yu Gothic\"처럼 따옴표로 묶는다.", "Tên phông chữ. Đặt tên có khoảng trắng trong dấu ngoặc kép như \"Yu Gothic\"."),
  identifier: pair("半角英数字とハイフン、アンダースコア", "ASCII letters, digits, hyphens and underscores", "ASCII 字母、数字、连字符和下划线", "영문자, 숫자, 붙임표 및 밑줄", "Chữ cái ASCII, chữ số, dấu gạch nối và gạch dưới"),
  theme: pair("テーマ名", "Theme name", "主题名称", "테마 이름", "Tên chủ đề"),
  lineHeight: pair("normal、非負の倍率または長さ", "normal, a nonnegative multiplier or a length", "normal、非负倍数或长度", "normal, 음이 아닌 배율 또는 길이", "normal, hệ số không âm hoặc độ dài"),
  color: pair("16 進数 3・4・6・8 桁、CSS 色名、transparent、currentColor、rgb()、rgba()、var(--name)", "3, 4, 6 or 8 hex digits after #, a CSS color name, transparent, currentColor, rgb(), rgba() or var(--name)", "# 后接 3、4、6 或 8 位十六进制数、CSS 颜色名、transparent、currentColor、rgb()、rgba()、var(--name)", "# 뒤에 3, 4, 6, 8자리 16진수, CSS 색 이름, transparent, currentColor, rgb(), rgba(), var(--name)", "3, 4, 6 hoặc 8 chữ số thập lục phân sau #, tên màu CSS, transparent, currentColor, rgb(), rgba() hoặc var(--name)"),
  shadow: pair("影の指定。none と false は解除、true は md。例 0 2px 8px #0003", "Shadow preset or offsets and color such as 0 2px 8px #0003. Both none and false remove the shadow. true selects md.", "预设或偏移量和颜色，如 0 2px 8px #0003。none 和 false 取消阴影，true 等同于 md", "기본 그림자 또는 0 2px 8px #0003 같은 위치와 색. none과 false는 그림자를 끄고 true는 md를 선택한다.", "Mẫu bóng hoặc độ lệch và màu như 0 2px 8px #0003. none và false xóa bóng. true chọn md."),
};

function values(spec: KmarkParamSpec, lang: HelpLanguage): string {
  const options = (spec.values ?? []).map(tick).join(" · ");
  switch (spec.rule) {
    case "enum": case "boolean": return options;
    case "enumIgnoreCase": return options + pair("（大文字・小文字を区別しない）", " (case-insensitive)", "（不区分大小写）", " (대소문자 무시)", " (không phân biệt chữ hoa và chữ thường)")[lang];
    case "position": return options + pair(" など。空白区切りも可", " or positions separated by a space", "，也可以空格分隔", " 또는 공백으로 구분한 위치", " hoặc các vị trí phân cách bằng dấu cách")[lang];
    case "integer": case "number": case "numberOrAuto": {
      const kind = spec.rule === "integer" ? pair("整数", "Integer", "整数", "정수", "Số nguyên") : pair("有限数", "Finite number", "有限数", "유한수", "Số hữu hạn");
      const min = spec.min === undefined ? "" : (spec.minExclusive ? " > " : " ≥ ") + spec.min;
      const max = spec.max === undefined ? "" : " ≤ " + spec.max;
      const bounds = spec.min !== undefined && spec.max !== undefined && !spec.minExclusive
        ? " " + spec.min + "–" + spec.max : min + max;
      return kind[lang] + bounds + (spec.rule === "numberOrAuto" ? " / " + tick("auto") : "");
    }
    default: {
      const rule = valueTypes[spec.rule][lang];
      if (!options || spec.rule === "lineHeight") return rule;
      const qualifier = ["theme", "ratio"].includes(spec.rule) ? pair("例", "Examples", "示例", "예", "Ví dụ") : pair("指定可", "Also accepted", "也可使用", "추가 허용 값", "Cũng chấp nhận");
      return rule + " · " + qualifier[lang] + " " + options;
    }
  }
}

function inheritance(spec: KmarkParamSpec): LocalText {
  if (spec.name === "ratio") return pair(
    "表または範囲の直下だけに適用。入れ子の表や配置は別に指定する。",
    "Only the current table or direct children of the layout use these proportions. Set nested layouts and tables separately.",
    "仅作用于当前表格或布局的直接子项。嵌套布局和表格单独设置。",
    "현재 표 또는 레이아웃의 바로 아래 요소에 적용한다. 중첩 레이아웃과 표는 따로 지정한다.",
    "Tỷ lệ chỉ áp dụng cho bảng hiện tại hoặc phần tử con trực tiếp. Thiết lập riêng cho bố cục và bảng lồng nhau.",
  );
  switch (spec.group) {
    case "dummy": return pair(
      "文中、箇条書き、表のセル、独立した行で使える。素材ファイルは不要。",
      "Use a sample in a sentence, list item or table cell, or on its own line. No external file is required.",
      "可在句子、列表项、表格单元格中使用，也可单独成行。无需外部文件。",
      "문장, 목록 항목, 표의 셀 또는 별도 줄에서 사용할 수 있다. 외부 파일은 필요 없다.",
      "Dùng mẫu trong câu, mục danh sách, ô bảng hoặc trên dòng riêng. Không cần tệp bên ngoài.",
    );
    case "toc": return pair("この目次だけに適用。別の目次には引き継がれない。", "Applies to this contents list only. Other lists keep their own settings.", "仅应用于此目录，不传递到其他目录。", "이 목차에만 적용하며 다른 목차에는 상속되지 않는다.", "Chỉ áp dụng cho mục lục này. Các mục lục khác không kế thừa.");
    case "page": return pair("次の変更まで有効。範囲内では未指定の用紙設定を外側から引き継ぎ、範囲を閉じると元に戻る。", "Page settings continue until changed. A scope inherits unspecified fields and restores its parent settings when closed.", "持续到下次更改。范围内从外层继承未指定的页面设置，范围结束时恢复。", "변경할 때까지 유지된다. 지정하지 않은 용지 설정은 상위 범위에서 상속하며 범위를 닫으면 원래 설정으로 돌아간다.", "Thiết lập trang có hiệu lực đến khi thay đổi. Phạm vi kế thừa các giá trị chưa đặt và khôi phục thiết lập cũ khi đóng.");
    case "layout": return pair("囲んだ子要素の配置に適用。入れ子のレイアウトは別に指定する。", "The layout controls the children of this scope. Set nested layouts separately.", "控制此范围中的子项。嵌套布局需另行指定。", "범위 안의 하위 요소에 적용한다. 중첩 레이아웃은 따로 정한다.", "Bố cục áp dụng cho các phần tử con trong phạm vi. Thiết lập riêng cho bố cục lồng nhau.");
    case "style": return pair("同じ名前の直前の定義を使用。参照先に直接書いた設定が優先される。", "The most recent preceding definition is used. Explicit settings at the point of use take priority.", "使用之前最近一次同名定义，引用处直接设置的值优先。", "같은 이름의 가장 최근 정의를 사용한다. 참조 위치에 직접 지정한 설정이 우선한다.", "Dùng định nghĩa cùng tên gần nhất phía trước. Các trường ghi trực tiếp được ưu tiên.");
    case "heading": return pair("単発なら次の見出しだけ、範囲なら囲んだ見出しに適用。内側の指定が優先される。", "A single directive applies to the next heading. Within a scope, closer settings override outer ones.", "单次指令仅作用于下一标题，范围指令作用于范围内的标题。内层优先。", "한 번 지정하면 다음 제목에만, 범위를 지정하면 그 안의 제목에 적용된다. 안쪽 설정이 우선한다.", "Chỉ thị đơn áp dụng cho tiêu đề tiếp theo, phạm vi áp dụng cho các tiêu đề bên trong. Thiết lập bên trong được ưu tiên.");
    default:
      if (spec.name === "ruby") return pair("囲んだ文字だけに読みを付ける。", "The reading belongs to the enclosed text only.", "只给范围内的文字注音。", "둘러싼 글자에만 읽는 법을 표시한다.", "Chỉ thêm cách đọc cho phần văn bản được bao quanh.");
      if (spec.name === "page_valign") return pair("単発なら 1 ブロック、範囲ならまとまり全体を配置する。", "Positions a single block or the enclosed group as a whole.", "单次指定放置一个块，范围指定将整组一起放置。", "단일 지시문은 한 블록을, 범위 지시문은 전체 묶음을 배치한다.", "Định vị một khối hoặc cả nhóm được bao quanh.");
      return pair("内側の指定が優先。同じ階層では直接指定がスタイルより優先される。未指定の項目は外側から引き継ぐ。", "Closer settings win. At the same level, direct fields override a named style. Unspecified fields inherit from the enclosing scope.", "内层设置优先。同一层中直接指定的值优先于样式。未指定项继承外层。", "안쪽 설정이 우선한다. 같은 단계에서는 직접 지정한 값이 스타일보다 우선한다. 나머지 항목은 바깥 범위에서 상속한다.", "Thiết lập gần nhất được ưu tiên. Cùng cấp thì trường trực tiếp ưu tiên hơn kiểu có tên. Các trường còn lại kế thừa từ phạm vi ngoài.");
  }
}

const migration: Record<string, LocalText> = {
  valign: pair("レイアウト内でもブロック内部の指定。ブロック自体の縦位置は block_valign、用紙内の縦位置は page_valign を使う。", "Even inside a layout, valign aligns content within a block. Use block_valign for the block and page_valign for placement on paper.", "在布局中，valign 仍用于块内对齐。块的垂直位置用 block_valign，页面内的位置用 page_valign。", "레이아웃 안에서도 valign은 블록 내부에 적용된다. 블록 위치에는 block_valign, 용지 내 위치에는 page_valign을 쓴다.", "Trong bố cục, valign vẫn căn nội dung bên trong khối. Dùng block_valign cho khối và page_valign cho vị trí trên giấy."),
  block_background: pair("旧 bg と background は、ブロックなら block_background、文字範囲なら text_background に置き換える。", "Replace bg or background with block_background for blocks and text_background for inline text.", "旧 bg 和 background 在块内改为 block_background，在文字范围内改为 text_background。", "이전 bg와 background는 블록에서는 block_background로, 문자 범위에서는 text_background로 바꾼다.", "Thay bg hoặc background bằng block_background cho khối và text_background cho văn bản trong dòng."),
  text_background: pair("旧 background_color と、文字範囲内の bg または background の移行先。", "Replaces background_color and the inline forms of bg and background.", "替代旧 background_color 及文字范围内的 bg 和 background。", "이전 background_color와 문자 범위 안의 bg, background를 대체한다.", "Thay background_color và các dạng bg, background trong dòng."),
  page_direction: pair("旧 portrait は vertical、landscape は horizontal に置き換える。", "Replace portrait with vertical and landscape with horizontal.", "将 portrait 改为 vertical，将 landscape 改为 horizontal。", "portrait은 vertical로, landscape는 horizontal로 바꾼다.", "Thay portrait bằng vertical và landscape bằng horizontal."),
};

export function parameterBody(spec: KmarkParamSpec, lang: HelpLanguage): string {
  const labels = parameterLocale(spec.name, lang)!;
  const copy = referenceCopy[spec.name];
  const rows: string[] = [];
  const row = (label: string, value: string) => rows.push("- **" + label + "** " + value);
  const list = (keys: readonly string[], items: Record<string, LocalText>) =>
    keys.flatMap(key => items[key]?.[lang] ? [items[key][lang]] : []).join(lang === "ja" ? "・" : lang === "zh" ? "、" : ", ");
  const flat = tick(spec.name + ":" + copy.value);
  const short = spec.name === "ratio" ? " / " + tick(groupedPath(spec, copy.value)) + " / " + tick("layout:row(ratio:1:2)") + " / " + tick("table(ratio:1:2)")
    : spec.path.length > 1 ? " / " + tick(groupedPath(spec, copy.value)) : "";
  row(pair("書き方", "Syntax", "书写方式", "표기법", "Cú pháp")[lang], flat + short);
  row(pair("許容値", "Values", "允许值", "허용 값", "Giá trị")[lang], values(spec, lang));
  if (spec.units.length) row(pair("単位", "Units", "单位", "단위", "Đơn vị")[lang], spec.units.map(tick).join(" · "));
  row(pair("既定値", "Default", "默认值", "기본값", "Mặc định")[lang], spec.defaultValue === undefined ? (pair("指定なし", "Unset", "未指定", "미지정", "Chưa đặt")[lang]) : tick(spec.defaultValue));
  row(pair("指定範囲", "Scope", "指定范围", "지정 범위", "Phạm vi")[lang], list(spec.contexts, placements));
  const fallback = spec.group === "page" ? pair("用紙", "Pages", "纸张", "용지", "Trang") : spec.group === "layout"
    ? pair("囲んだ子要素", "Child blocks", "范围内子项", "범위 안의 하위 요소", "Khối con") : spec.name === "define"
    ? pair("後続の参照", "Subsequent uses", "后续引用", "이후 참조", "Lần dùng tiếp theo") : pair("スタイルの適用先", "Styled elements", "应用样式的元素", "스타일을 적용할 요소", "Phần tử được định dạng");
  const target = spec.name === "ratio"
    ? pair("表の列・配置範囲直下のブロック", "Table columns and direct child blocks", "表格列和布局的直接子块", "표의 열과 레이아웃 바로 아래 블록", "Cột bảng và khối con trực tiếp")[lang]
    : list(spec.contexts, targets) || fallback[lang];
  row(pair("対象", "Targets", "适用对象", "적용 대상", "Đối tượng")[lang], target);
  row(pair("反映先", "Output", "输出", "출력", "Đầu ra")[lang], list(spec.effects, destinations));
  row(pair("継承", "Inheritance", "继承", "상속", "Kế thừa")[lang], inheritance(spec)[lang]);
  if (spec.constraints) row(pair("条件", "Conditions", "条件", "조건", "Điều kiện")[lang], labels.constraints);
  if (spec.aliases?.length) {
    const label = spec.name === "ratio" ? pair("別名", "Aliases", "别名", "별칭", "Bí danh") : pair("旧名", "Legacy names", "旧名称", "이전 이름", "Tên cũ");
    row(label[lang], spec.aliases.map(tick).join(" · "));
  }
  if (migration[spec.name]) row(pair("移行", "Migration", "迁移", "이전", "Chuyển đổi")[lang], migration[spec.name][lang]);
  const intro = labels.description;
  const notes: string[] = [];
  if (["layout", "ratio", "width", "height", "block_align", "block_valign"].includes(spec.name)) notes.push(pair(
    "ratio で分割すると横並びでは各枠の幅、縦並びでは各枠の高さを使い切る。ブロックごとの寸法指定が優先され、% は各枠を基準にする。内容に合わせるには width:fit または height:fit を使う。",
    "With ratio, blocks fill the slot width in a row and the slot height in a column. Individual dimensions take precedence. Percentages refer to the slot. Use width:fit or height:fit to size a block to its content.",
    "用 ratio 分区时，横排的块占满区域宽度，竖排的块占满区域高度。单个块的尺寸设置优先，百分比以它所在的区域为基准。用 width:fit 或 height:fit 可使尺寸适应内容。",
    "ratio로 나누면 가로 배치에서는 칸의 너비를, 세로 배치에서는 칸의 높이를 채운다. 개별 블록에 지정한 크기가 우선하며 %는 해당 칸을 기준으로 계산한다. 내용에 맞추려면 width:fit 또는 height:fit을 쓴다.",
    "Với ratio, khối chiếm hết chiều rộng của ô khi xếp ngang và hết chiều cao khi xếp dọc. Kích thước đặt riêng cho khối được ưu tiên. Phần trăm tính theo ô chứa khối. Dùng width:fit hoặc height:fit để vừa với nội dung.",
  )[lang]);
  if (spec.name === "block_align" || spec.name === "block_valign") notes.push(pair(
    "レイアウトの開始行で各ブロックの既定値を指定し、個別に上書きできる。領域内に余白がない方向には移動しない。",
    "Set a default for children on the opening line of a layout and override it on individual blocks. A block can move only where its slot has space to spare.",
    "布局起始行设置各块的默认值，可逐块覆盖。块只能沿区域中有剩余空间的方向移动。",
    "레이아웃 시작 줄에서 각 블록의 기본값을 정하고 블록마다 바꿀 수 있다. 칸 안에 여유가 있는 방향으로만 이동한다.",
    "Đặt mặc định ở dòng mở bố cục rồi ghi đè cho từng khối. Khối chỉ di chuyển theo chiều còn chỗ trống trong vùng.",
  )[lang]);
  if (spec.name === "layout" || spec.name === "ratio") notes.push(pair(
    "範囲で ratio だけを指定すると横並び。layout:col と layout:column は同じ縦並び。用紙では縦並びに ratio を加えると現在ページの残りを上下に分ける。縦分割と height を指定した横分割では、枠を超える内容を縮小してから配置する。",
    "A scope with just ratio defaults to a row. Both layout:col and layout:column stack items vertically. On paper, ratio divides the remaining page height in a column. In columns and rows with an explicit height, oversized blocks shrink before placement.",
    "在范围中只设置 ratio 时默认横排。layout:col 和 layout:column 都表示竖排。纸张视图中，竖排加 ratio 会分配当前页的剩余高度。竖排分区和指定了 height 的横排分区会先缩小超出区域的内容，再按指定位置对齐。",
    "범위에 ratio만 지정하면 가로로 배치된다. layout:col과 layout:column은 같은 세로 배치다. 용지 보기에서 세로 배치에 ratio를 추가하면 현재 페이지의 남은 높이를 나눈다. 세로 분할과 height를 지정한 가로 분할에서는 칸보다 큰 내용을 축소한 뒤 배치한다.",
    "Phạm vi chỉ có ratio mặc định xếp ngang. layout:col và layout:column đều xếp dọc. Trên giấy, ratio chia chiều cao còn lại của trang cho bố cục dọc. Với bố cục dọc hoặc bố cục ngang có height, nội dung vượt khung được thu nhỏ trước khi căn vị trí.",
  )[lang]);
  if (["image", "video", "model"].includes(spec.group)) notes.push(pair(
    "例のファイル名を手元のファイルに置き換えてプレビューで確認する。",
    "Replace the sample paths with your local files and check the preview.",
    "将示例文件路径替换为本地文件，然后查看预览。",
    "예제 경로를 로컬 파일로 바꾸고 미리 보기에서 확인한다.",
    "Thay đường dẫn mẫu bằng tệp cục bộ và kiểm tra bản xem trước.",
  )[lang]);
  if (spec.effects.includes("paper")) notes.push(pair(
    "用紙表示または印刷プレビューで確認する。",
    "Check the result in paper view or print preview.",
    "请在纸张视图或打印预览中查看结果。",
    "용지 보기나 인쇄 미리 보기에서 결과를 확인한다.",
    "Kiểm tra trong chế độ giấy hoặc xem trước khi in.",
  )[lang]);
  if (spec.name === "mermaid_init_merge") notes.push(pair(
    "merge と user-first は図内の初期設定を優先。kmark-first は kMark を優先。replace は図内の初期設定を基準にする。",
    "merge and user-first favor the diagram’s init settings. kmark-first favors explicit kMark fields. replace uses the diagram’s own init settings.",
    "merge 和 user-first 优先使用图内设置，kmark-first 优先使用 kMark 设置，replace 以图内设置为基础。",
    "merge와 user-first는 도표 설정을, kmark-first는 kMark 설정을 우선한다. replace는 도표 초기 설정을 기준으로 한다.",
    "merge và user-first ưu tiên init của sơ đồ. kmark-first ưu tiên trường kMark ghi trực tiếp. replace dùng init riêng của sơ đồ.",
  )[lang]);
  if (spec.contexts.includes("inline") && spec.group !== "dummy" && spec.name !== "ruby" && spec.name !== "use") notes.push(pair(
    "「直接書式をクリア」は文字単位の kMark 指定と太字・斜体・下線・取り消し線の記号やタグを外し、親の書式に戻す。",
    "Clear direct formatting removes inline kMark styles and the markers for bold, italics, underline and strikethrough, restoring inherited styles.",
    "清除直接格式会移除行内 kMark 样式以及粗体、斜体、下划线和删除线标记，恢复继承的样式。",
    "직접 서식 지우기는 인라인 kMark 서식과 굵게, 기울임꼴, 밑줄, 취소선 표시를 제거하여 상위 서식으로 되돌린다.",
    "Xóa định dạng trực tiếp sẽ bỏ kiểu kMark trong dòng cùng dấu đậm, nghiêng, gạch chân và gạch ngang để khôi phục kiểu kế thừa.",
  )[lang]);
  return [intro, rows.join("\n"), ...notes].join("\n\n");
}
