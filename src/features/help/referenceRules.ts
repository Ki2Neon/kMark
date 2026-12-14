import type { KmarkParamSpec } from "../kmark-completion/core/types";
import type { HelpLanguage, LocalText } from "./types";
import { groupedPath } from "./referenceExamples";
import { parameterLocale } from "./parameterLocale";
import { referenceCopy } from "./referenceContent";

const pair = (ja: string, en: string, zh: string, ko: string): LocalText => ({ ja, en, zh, ko });
const tick = (s: string) => "\x60" + s + "\x60";

const placements: Record<string, LocalText> = {
  single: pair("単発", "Single directive", "单次指令", "단일 지시문"),
  inline: pair("文字範囲", "Inline range", "文字范围", "문자 범위"),
  scope: pair("範囲", "Block scope", "块范围", "블록 범위"),
  page: pair("用紙設定", "Page settings", "页面设置", "용지 설정"),
  definition: pair("スタイル定義", "Style definition", "样式定义", "스타일 정의"),
};

const targets: Record<string, LocalText> = {
  text: pair("本文", "Body text", "正文", "본문"), heading: pair("見出し", "Headings", "标题", "제목"), table: pair("表", "Tables", "表格", "표"),
  image: pair("画像", "Images", "图片", "이미지"), video: pair("動画", "Video", "视频", "동영상"), model: pair("3D モデル", "3D models", "3D 模型", "3D 모델"),
  toc: pair("目次", "Contents", "目录", "목차"), mermaid: pair("Mermaid", "Mermaid", "Mermaid", "Mermaid"), plantuml: pair("PlantUML", "PlantUML", "PlantUML", "PlantUML"),
};

const destinations: Record<string, LocalText> = {
  preview: pair("プレビュー", "Preview", "预览", "미리 보기"), print: pair("印刷", "Print", "打印", "인쇄"), paper: pair("用紙表示", "Paper view", "纸张视图", "용지 보기"),
  conversion: pair("変換", "Conversion", "转换", "변환"), definition: pair("定義", "Style definitions", "样式定义", "스타일 정의"),
};


const lengths = pair("非負の長さ。単位なしの整数は px", "Nonnegative length. A bare integer means px.", "非负长度。无单位的整数按 px 计算", "음이 아닌 길이. 단위가 없는 정수는 px로 처리한다.");
const boxes = pair("1〜4 個。全辺、上下・左右、上・左右・下、上・右・下・左の順", "Use 1–4 lengths for all sides, vertical and horizontal, top and sides and bottom, or clockwise from the top.", "1 至 4 个长度。依次表示四边、上下和左右、上和左右和下，或从上方顺时针指定四边", "길이 1~4개. 전체, 상하와 좌우, 위와 좌우와 아래 또는 위쪽부터 시계 방향으로 지정한다.");
const valueTypes: Record<string, LocalText> = {
  length: lengths, size: lengths,
  ratio: pair("単位なしの正整数は比率。単位付きの正の長さは固定寸法で小数も可。", "Positive integers are weights. Positive lengths with units are fixed and may include decimals.", "无单位的正整数表示比例。带单位的正数表示固定长度，可含小数。", "단위 없는 양의 정수는 비율이다. 단위를 붙인 양수는 고정 길이이며 소수도 허용한다."),
  physicalLength: pair("単位付きの非負の長さ", "Nonnegative length with a unit", "带单位的非负长度", "단위가 있는 음이 아닌 길이"),
  angle: pair("角度。単位なしは度", "Angle. A bare number means degrees.", "角度。省略单位时使用度", "각도. 단위가 없으면 도 단위로 해석한다."),
  margin: pair(boxes.ja + "。auto も可", boxes.en + " Each side also accepts auto.", boxes.zh + "。也允许 auto", boxes.ko + " auto도 허용한다."),
  padding: boxes,
  tablePadding: pair("長さを 1 個または 2 個。全辺、または上下・左右", "One length for all sides, or vertical followed by horizontal", "1 或 2 个长度。四边统一或分别设置上下和左右", "길이 1개로 전체를 지정하거나 2개로 상하와 좌우를 지정한다."),
  time: pair("秒数または時刻。5s、01:23.5、01:02:03", "Nonnegative seconds or a time such as 5s, 01:23.5 or 01:02:03", "秒数或时间，如 5s、01:23.5、01:02:03", "초 단위 또는 5s, 01:23.5, 01:02:03 형식의 시간"),
  vector3: pair("有限数 3 個を x,y,z の順にカンマ区切り", "Three finite coordinates separated by commas in x,y,z order", "用逗号分隔的三个有限数，顺序为 x,y,z", "x,y,z 순서로 쉼표로 구분한 유한수 3개"),
  optionalText: pair('文字列。空文字 "" も可', 'Text, including the empty string ""', "字符串，允许空字符串 \"\"", "빈 문자열 \"\"을 포함한 문자열"),
  string: pair("空でない文字列", "Nonempty text", "非空字符串", "비어 있지 않은 문자열"),
  path: pair("画像ファイルのパス", "Path to an image file", "图片文件路径", "이미지 파일 경로"),
  ruby: pair("読み仮名。山括弧とバッククォートは使用不可", "Reading text without angle brackets or backticks", "读音，不可含尖括号或反引号", "꺾쇠괄호와 백틱을 제외한 읽는 법"),
  font: pair('フォント名。空白を含む名前は "Yu Gothic" のように引用', 'Font family. Quote names with spaces, as in "Yu Gothic".', "字体名称。含空格时用引号括起，如 \"Yu Gothic\"", "글꼴 이름. 공백이 있으면 \"Yu Gothic\"처럼 따옴표로 묶는다."),
  identifier: pair("半角英数字とハイフン、アンダースコア", "ASCII letters, digits, hyphens and underscores", "ASCII 字母、数字、连字符和下划线", "영문자, 숫자, 붙임표 및 밑줄"),
  theme: pair("テーマ名", "Theme name", "主题名称", "테마 이름"),
  lineHeight: pair("normal、非負の倍率または長さ", "normal, a nonnegative multiplier or a length", "normal、非负倍数或长度", "normal, 음이 아닌 배율 또는 길이"),
  color: pair("16 進数 3・4・6・8 桁、CSS 色名、transparent、currentColor、rgb()、rgba()、var(--name)", "3, 4, 6 or 8 hex digits after #, a CSS color name, transparent, currentColor, rgb(), rgba() or var(--name)", "# 后接 3、4、6 或 8 位十六进制数、CSS 颜色名、transparent、currentColor、rgb()、rgba()、var(--name)", "# 뒤에 3, 4, 6, 8자리 16진수, CSS 색 이름, transparent, currentColor, rgb(), rgba(), var(--name)"),
  shadow: pair("影の指定。none と false は解除、true は md。例 0 2px 8px #0003", "Shadow preset or offsets and color such as 0 2px 8px #0003. Both none and false remove the shadow. true selects md.", "预设或偏移量和颜色，如 0 2px 8px #0003。none 和 false 取消阴影，true 等同于 md", "기본 그림자 또는 0 2px 8px #0003 같은 위치와 색. none과 false는 그림자를 끄고 true는 md를 선택한다."),
};

function values(spec: KmarkParamSpec, lang: HelpLanguage): string {
  const options = (spec.values ?? []).map(tick).join(" · ");
  switch (spec.rule) {
    case "enum": case "boolean": return options;
    case "enumIgnoreCase": return options + pair("（大文字・小文字を区別しない）", " (case-insensitive)", "（不区分大小写）", " (대소문자 무시)")[lang];
    case "position": return options + pair(" など。空白区切りも可", " or positions separated by a space", "，也可以空格分隔", " 또는 공백으로 구분한 위치")[lang];
    case "integer": case "number": case "numberOrAuto": {
      const kind = spec.rule === "integer" ? pair("整数", "Integer", "整数", "정수") : pair("有限数", "Finite number", "有限数", "유한수");
      const min = spec.min === undefined ? "" : (spec.minExclusive ? " > " : " ≥ ") + spec.min;
      const max = spec.max === undefined ? "" : " ≤ " + spec.max;
      const bounds = spec.min !== undefined && spec.max !== undefined && !spec.minExclusive
        ? " " + spec.min + "–" + spec.max : min + max;
      return kind[lang] + bounds + (spec.rule === "numberOrAuto" ? " / " + tick("auto") : "");
    }
    default: {
      const rule = valueTypes[spec.rule][lang];
      if (!options || spec.rule === "lineHeight") return rule;
      const qualifier = ["theme", "ratio"].includes(spec.rule) ? pair("例", "Examples", "示例", "예") : pair("指定可", "Also accepted", "也可使用", "추가 허용 값");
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
  );
  switch (spec.group) {
    case "dummy": return pair(
      "文中、箇条書き、表のセル、独立した行で使える。素材ファイルは不要。",
      "Use a sample in a sentence, list item or table cell, or on its own line. No external file is required.",
      "可在句子、列表项、表格单元格中使用，也可单独成行。无需外部文件。",
      "문장, 목록 항목, 표의 셀 또는 별도 줄에서 사용할 수 있다. 외부 파일은 필요 없다.",
    );
    case "toc": return pair("この目次だけに適用。別の目次には引き継がれない。", "Applies to this contents list only. Other lists keep their own settings.", "仅应用于此目录，不传递到其他目录。", "이 목차에만 적용하며 다른 목차에는 상속되지 않는다.");
    case "page": return pair("次の変更まで有効。範囲内では未指定の用紙設定を外側から引き継ぎ、範囲を閉じると元に戻る。", "Page settings continue until changed. A scope inherits unspecified fields and restores its parent settings when closed.", "持续到下次更改。范围内从外层继承未指定的页面设置，范围结束时恢复。", "변경할 때까지 유지된다. 지정하지 않은 용지 설정은 상위 범위에서 상속하며 범위를 닫으면 원래 설정으로 돌아간다.");
    case "layout": return pair("囲んだ子要素の配置に適用。入れ子のレイアウトは別に指定する。", "The layout controls the children of this scope. Set nested layouts separately.", "控制此范围中的子项。嵌套布局需另行指定。", "범위 안의 하위 요소에 적용한다. 중첩 레이아웃은 따로 정한다.");
    case "style": return pair("同じ名前の直前の定義を使用。参照先に直接書いた設定が優先される。", "The most recent preceding definition is used. Explicit settings at the point of use take priority.", "使用之前最近一次同名定义，引用处直接设置的值优先。", "같은 이름의 가장 최근 정의를 사용한다. 참조 위치에 직접 지정한 설정이 우선한다.");
    case "heading": return pair("単発なら次の見出しだけ、範囲なら囲んだ見出しに適用。内側の指定が優先される。", "A single directive applies to the next heading. Within a scope, closer settings override outer ones.", "单次指令仅作用于下一标题，范围指令作用于范围内的标题。内层优先。", "한 번 지정하면 다음 제목에만, 범위를 지정하면 그 안의 제목에 적용된다. 안쪽 설정이 우선한다.");
    default:
      if (spec.name === "ruby") return pair("囲んだ文字だけに読みを付ける。", "The reading belongs to the enclosed text only.", "只给范围内的文字注音。", "둘러싼 글자에만 읽는 법을 표시한다.");
      if (spec.name === "page_valign") return pair("単発なら 1 ブロック、範囲ならまとまり全体を配置する。", "Positions a single block or the enclosed group as a whole.", "单次指定放置一个块，范围指定将整组一起放置。", "단일 지시문은 한 블록을, 범위 지시문은 전체 묶음을 배치한다.");
      return pair("内側の指定が優先。同じ階層では直接指定がスタイルより優先される。未指定の項目は外側から引き継ぐ。", "Closer settings win. At the same level, direct fields override a named style. Unspecified fields inherit from the enclosing scope.", "内层设置优先。同一层中直接指定的值优先于样式。未指定项继承外层。", "안쪽 설정이 우선한다. 같은 단계에서는 직접 지정한 값이 스타일보다 우선한다. 나머지 항목은 바깥 범위에서 상속한다.");
  }
}

const migration: Record<string, LocalText> = {
  text_align: pair("本文・見出しの旧 align に相当。表やメディアの位置には block_align、子要素の配置には layout_align を使う。", "Replaces align for text and headings. Use block_align for tables and media or layout_align for child blocks.", "替代正文和标题中的旧 align。表格或媒体使用 block_align，子项使用 layout_align。", "본문과 제목의 이전 align에 해당한다. 표와 미디어에는 block_align을, 하위 요소에는 layout_align을 쓴다."),
  block_align: pair("表・画像・動画・3D・図の旧 align の移行先。", "Replaces align for tables, images, video, 3D models and diagrams.", "替代表格、图片、视频、3D 和图表中的旧 align。", "표, 이미지, 동영상, 3D, 도표의 이전 align을 대체한다."),
  layout_align: pair("範囲の開始行にある旧 align の移行先。", "Replaces align on a scope opener.", "替代范围开始行中的旧 align。", "범위 시작 줄의 이전 align을 대체한다."),
  layout_valign: pair("レイアウト内の旧 valign に相当。", "Replaces legacy valign for layout children.", "替代布局中的旧 valign。", "레이아웃의 이전 valign을 대체한다."),
  valign: pair("子要素の縦揃えは layout_valign、用紙内の位置は page_valign を使う。", "Use layout_valign for layout children and page_valign for placement on paper.", "子项垂直对齐用 layout_valign，页面内定位用 page_valign。", "하위 요소에는 layout_valign, 용지 내 위치에는 page_valign을 쓴다."),
  block_background: pair("旧 bg と background は、ブロックなら block_background、文字範囲なら text_background に置き換える。", "Replace bg or background with block_background for blocks and text_background for inline text.", "旧 bg 和 background 在块内改为 block_background，在文字范围内改为 text_background。", "이전 bg와 background는 블록에서는 block_background로, 문자 범위에서는 text_background로 바꾼다."),
  text_background: pair("旧 background_color と、文字範囲内の bg または background の移行先。", "Replaces background_color and the inline forms of bg and background.", "替代旧 background_color 及文字范围内的 bg 和 background。", "이전 background_color와 문자 범위 안의 bg, background를 대체한다."),
  page_direction: pair("旧 portrait は vertical、landscape は horizontal に置き換える。", "Replace portrait with vertical and landscape with horizontal.", "将 portrait 改为 vertical，将 landscape 改为 horizontal。", "portrait은 vertical로, landscape는 horizontal로 바꾼다."),
};

export function parameterBody(spec: KmarkParamSpec, lang: HelpLanguage): string {
  const labels = parameterLocale(spec.name, lang)!;
  const copy = referenceCopy[spec.name];
  const rows: string[] = [];
  const row = (label: string, value: string) => rows.push("- **" + label + "** " + value);
  const list = (keys: readonly string[], items: Record<string, LocalText>) =>
    keys.flatMap(key => items[key]?.[lang] ? [items[key][lang]] : []).join(lang === "ja" ? "・" : lang === "zh" ? "、" : ", ");
  const flat = tick(spec.name + ":" + copy.value);
  const short = spec.name === "ratio" ? " / " + tick("layout:row(ratio:1:2)") + " / " + tick("table(ratio:1:2)")
    : spec.path.length > 1 ? " / " + tick(groupedPath(spec, copy.value)) : "";
  row(pair("書き方", "Syntax", "书写方式", "표기법")[lang], flat + short);
  row(pair("許容値", "Values", "允许值", "허용 값")[lang], values(spec, lang));
  if (spec.units.length) row(pair("単位", "Units", "单位", "단위")[lang], spec.units.map(tick).join(" · "));
  row(pair("既定値", "Default", "默认值", "기본값")[lang], spec.defaultValue === undefined ? (pair("指定なし", "Unset", "未指定", "미지정")[lang]) : tick(spec.defaultValue));
  row(pair("指定範囲", "Scope", "指定范围", "지정 범위")[lang], list(spec.contexts, placements));
  const fallback = spec.group === "page" ? pair("用紙", "Pages", "纸张", "용지") : spec.group === "layout"
    ? pair("囲んだ子要素", "Child blocks", "范围内子项", "범위 안의 하위 요소") : spec.name === "define"
    ? pair("後続の参照", "Subsequent uses", "后续引用", "이후 참조") : pair("スタイルの適用先", "Styled elements", "应用样式的元素", "스타일을 적용할 요소");
  const target = spec.name === "ratio"
    ? pair("表の列・配置範囲直下のブロック", "Table columns and direct child blocks", "表格列和布局的直接子块", "표의 열과 레이아웃 바로 아래 블록")[lang]
    : list(spec.contexts, targets) || fallback[lang];
  row(pair("対象", "Targets", "适用对象", "적용 대상")[lang], target);
  row(pair("反映先", "Output", "输出", "출력")[lang], list(spec.effects, destinations));
  row(pair("継承", "Inheritance", "继承", "상속")[lang], inheritance(spec)[lang]);
  if (spec.constraints) row(pair("条件", "Conditions", "条件", "조건")[lang], labels.constraints);
  if (spec.aliases?.length) {
    const label = spec.name === "ratio" ? pair("別名", "Aliases", "别名", "별칭") : pair("旧名", "Legacy names", "旧名称", "이전 이름");
    row(label[lang], spec.aliases.map(tick).join(" · "));
  }
  if (migration[spec.name]) row(pair("移行", "Migration", "迁移", "이전")[lang], migration[spec.name][lang]);
  const intro = labels.description;
  const notes: string[] = [];
  if (spec.name === "layout" || spec.name === "ratio") notes.push(pair(
    "範囲で ratio だけを指定すると横並び。layout:col と layout:column は同じ縦並び。用紙では ratio を加えると現在ページの残りを上下に分け、入りきらない内容を縮小する。",
    "A scope with just ratio defaults to a horizontal row. Both layout:col and layout:column stack items vertically. Add ratio in paper view to divide the rest of the page and shrink oversized content to fit.",
    "在范围中只设置 ratio 时默认横排。layout:col 和 layout:column 都表示竖排。在纸张视图中添加 ratio 即可上下分配当前页的剩余空间，超出时自动缩小内容。",
    "범위에 ratio만 지정하면 가로로 배치된다. layout:col과 layout:column은 같은 세로 배치다. 용지 보기에서 ratio를 추가하면 현재 페이지의 남은 높이를 나누고 넘치는 내용을 축소한다.",
  )[lang]);
  if (["image", "video", "model"].includes(spec.group)) notes.push(pair(
    "例のファイル名を手元のファイルに置き換えてプレビューで確認する。",
    "Replace the sample paths with your local files and check the preview.",
    "将示例文件路径替换为本地文件，然后查看预览。",
    "예제 경로를 로컬 파일로 바꾸고 미리 보기에서 확인한다.",
  )[lang]);
  if (spec.effects.includes("paper")) notes.push(pair(
    "用紙表示または印刷プレビューで確認する。",
    "Check the result in paper view or print preview.",
    "请在纸张视图或打印预览中查看结果。",
    "용지 보기나 인쇄 미리 보기에서 결과를 확인한다.",
  )[lang]);
  if (spec.name === "mermaid_init_merge") notes.push(pair(
    "merge と user-first は図内の初期設定を優先。kmark-first は kMark を優先。replace は図内の初期設定を基準にする。",
    "merge and user-first favor the diagram’s init settings. kmark-first favors explicit kMark fields. replace uses the diagram’s own init settings.",
    "merge 和 user-first 优先使用图内设置，kmark-first 优先使用 kMark 设置，replace 以图内设置为基础。",
    "merge와 user-first는 도표 설정을, kmark-first는 kMark 설정을 우선한다. replace는 도표 초기 설정을 기준으로 한다.",
  )[lang]);
  if (spec.contexts.includes("inline") && spec.group !== "dummy" && spec.name !== "ruby" && spec.name !== "use") notes.push(pair(
    "「直接書式をクリア」は文字単位の kMark 指定と太字・斜体・下線・取り消し線の記号やタグを外し、親の書式に戻す。",
    "Clear direct formatting removes inline kMark styles and the markers for bold, italics, underline and strikethrough, restoring inherited styles.",
    "清除直接格式会移除行内 kMark 样式以及粗体、斜体、下划线和删除线标记，恢复继承的样式。",
    "직접 서식 지우기는 인라인 kMark 서식과 굵게, 기울임꼴, 밑줄, 취소선 표시를 제거하여 상위 서식으로 되돌린다.",
  )[lang]);
  return [intro, rows.join("\n"), ...notes].join("\n\n");
}
