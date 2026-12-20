import { parameterLocale } from "../../help/parameterLocale";
import type { HelpLanguage, LocalText } from "../../help/types";

const text = (ja: string, en: string, zh: string, ko: string, vi: string): LocalText => ({ ja, en, zh, ko, vi });

const syntax = [
  text("閉じ引用符が必要", "Missing closing quotation mark", "缺少结束引号", "닫는 따옴표 필요", "Thiếu dấu ngoặc kép đóng"),
  text("値の閉じ括弧が必要", "Missing closing parenthesis in value", "值缺少右括号", "값에 닫는 괄호 필요", "Thiếu dấu đóng ngoặc trong giá trị"),
  text("対応する開き括弧がない", "No matching opening parenthesis", "缺少对应的左括号", "여는 괄호 없음", "Không có dấu mở ngoặc tương ứng"),
  text("グループ名が必要", "Missing group name", "缺少分组名", "그룹 이름 필요", "Thiếu tên nhóm"),
  text("閉じ括弧が必要", "Missing closing parenthesis", "缺少右括号", "닫는 괄호 필요", "Thiếu dấu đóng ngoặc"),
  text("コメントの末尾に */ が必要", "Missing */ at the end of the comment", "注释末尾缺少 */", "주석 끝에 */ 필요", "Thiếu */ ở cuối chú thích"),
];

const structure = [
  text("kMark の範囲を閉じるコメントが必要", "Missing kmark scope close comment", "缺少结束 kMark 范围的注释", "kMark 범위를 닫는 주석 필요", "Thiếu chú thích đóng phạm vi kMark"),
  text("kMark コメントが閉じていない", "Unclosed kmark comment", "kMark 注释未闭合", "닫히지 않은 kMark 주석", "Chú thích kMark chưa đóng"),
  text("対応する kMark の範囲開始コメントがない", "Unexpected kmark scope close comment", "缺少对应的 kMark 范围开始注释", "대응하는 kMark 범위 시작 주석 없음", "Không có chú thích mở phạm vi kMark tương ứng"),
];

const messages = new Map([
  ...syntax.map(item => [item.ja, item] as const),
  ...structure.map(item => [item.en, item] as const),
]);

const categories = [
  text("不明な kMark グループ", "Unknown kmark group", "未知的 kMark 分组", "알 수 없는 kMark 그룹", "Nhóm kMark không xác định"),
  text("未対応のパラメータ", "Unsupported parameter", "不支持的参数", "지원하지 않는 매개변수", "Tham số không được hỗ trợ"),
  text("不明なパラメータ", "Unknown parameter", "未知参数", "알 수 없는 매개변수", "Tham số không xác định"),
  text("不明な kMark スタイル", "Unknown kmark style", "未知的 kMark 样式", "알 수 없는 kMark 스타일", "Kiểu kMark không xác định"),
  text("この位置では使用できないパラメータ", "Parameter not applicable here", "此处不能使用的参数", "여기서 사용할 수 없는 매개변수", "Không thể dùng tham số tại đây"),
  text("重複したパラメータ", "Duplicate parameter", "重复的参数", "중복된 매개변수", "Tham số trùng lặp"),
];

const missing = text("値が必要なパラメータ", "Missing value for", "缺少参数值", "값이 필요한 매개변수", "Thiếu giá trị cho");
const invalid = text("無効な値", "Invalid value for", "无效的参数值", "잘못된 값", "Giá trị không hợp lệ cho");
const allowed = text("指定可能な値", "Allowed values", "可用值", "허용되는 값", "Giá trị cho phép");
const suggestion = text("修正候補", "Did you mean", "建议改为", "추천 매개변수", "Có phải bạn muốn nhập");
const ambiguous = text("define 内で意味が曖昧", "Ambiguous parameter in define", "在 define 中含义不明确", "define에서 의미가 모호함", "Tham số không rõ nghĩa trong define");
const choose = text("次から選択", "Choose", "请选用", "다음 중 선택", "Chọn");

/** Localize only diagnostic templates. Preserve offsets, raw values, canonical
 * names and suggestions emitted by the validator, including unknown messages. */
export function warningText(message: string, language: HelpLanguage): string {
  const fixed = messages.get(message);
  if (fixed) return fixed[language];

  const bad = /^Invalid value for ([^:\n]+): (.*)$/su.exec(message);
  if (bad) {
    const [, key, value] = bad;
    const position = value.lastIndexOf("\n");
    const suffix = value.slice(position + 1);
    const constraints = parameterLocale(key, "ja")?.constraints;
    let help = "";
    if (position >= 0 && suffix.startsWith("Allowed values: ")) {
      help = allowed[language] + suffix.slice(allowed.en.length);
    } else if (position >= 0 && constraints && suffix === constraints) {
      help = parameterLocale(key, language)?.constraints ?? constraints;
    }
    const detail = help ? value.slice(0, position) + "\n" + help : value;
    return invalid[language] + " " + key + ": " + detail;
  }
  if (language === "en") return message;
  const count = /^Ratio count mismatch\. Expected (\d+), found (\d+)\.$/u.exec(message);
  if (count) {
    const [, expected, actual] = count;
    return {
      ja: "ratio の個数が一致しない。必要な値は " + expected + " 個、指定は " + actual + " 個",
      zh: "ratio 数量不匹配。需要 " + expected + " 个值，实际为 " + actual + " 个",
      vi: "Số giá trị ratio không khớp. Cần " + expected + ", đã nhập " + actual,
      ko: "ratio 항목 수 불일치. 필요한 값 " + expected + "개, 입력한 값 " + actual + "개",
    }[language];
  }
  if (message.startsWith(missing.en + " ")) return missing[language] + ": " + message.slice(missing.en.length + 1);
  const choices = /^Ambiguous parameter: (.+) in define\. Choose (.+)\.$/u.exec(message);
  if (choices) return ambiguous[language] + ": " + choices[1] + "\n" + choose[language] + ": " + choices[2];
  for (const category of categories) {
    if (!message.startsWith(category.en + ": ")) continue;
    const name = message.slice(category.en.length + 2);
    const replacement = category.en === "Unknown parameter" && /^(.+)\nDid you mean (.+)\?$/u.exec(name);
    const detail = replacement ? replacement[1] + "\n" + suggestion[language] + ": " + replacement[2] : name;
    return category[language] + ": " + detail;
  }
  return message;
}
