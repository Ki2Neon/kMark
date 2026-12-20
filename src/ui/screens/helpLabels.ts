import type { HelpLanguage } from "../../features/help/types";

export const languageNames = {
  ja: "日本語",
  en: "English",
  zh: "简体中文",
  ko: "한국어",
  vi: "Tiếng Việt",
} as const;

export const helpLanguages = Object.keys(languageNames) as HelpLanguage[];

export function isHelpLanguage(value: string | null): value is HelpLanguage {
  return value !== null && Object.prototype.hasOwnProperty.call(languageNames, value);
}

export const helpLabels = {
  ja: {
    title: "kMark ヘルプ", back: "戻る", forward: "進む", home: "ホーム", history: "履歴", language: "言語",
    contents: "目次", breadcrumbs: "現在の位置", children: "この章の項目", related: "関連項目",
    toggle: (title: string, open: boolean) => title + (open ? "を折りたたむ" : "を展開"),
    search: "ヘルプを検索", clear: "検索をクリア", count: (n: number) => "検索結果 " + n + " 件",
    empty: "別の語句やパラメータ名で検索してください。",
    example: "入力例", result: "結果", copy: "コピー", copied: "コピー済み", insert: "文書に挿入", inserted: "挿入済み",
    copyFailure: "入力例を選択してコピーしてください。",
    insertFailure: "挿入できません。文書を確認するか、例をコピーしてください。",
    offline: "文書に接続されていないため、コピーして利用してください。",
    action: "操作", scope: "対象", current: "現在の割り当て", or: " または ", unassigned: "未設定",
  },
  en: {
    title: "kMark Help", back: "Back", forward: "Forward", home: "Home", history: "History", language: "Language",
    contents: "Contents", breadcrumbs: "Breadcrumbs", children: "In this section", related: "Related topics",
    toggle: (title: string, open: boolean) => (open ? "Collapse " : "Expand ") + title,
    search: "Search help", clear: "Clear search", count: (n: number) => n + (n === 1 ? " result" : " results"),
    empty: "Try a different word or parameter name.",
    example: "Example", result: "Result", copy: "Copy", copied: "Copied", insert: "Insert", inserted: "Inserted",
    copyFailure: "Select and copy the example manually.",
    insertFailure: "Could not insert. Check the document or copy this example.",
    offline: "No connected document. Copy the example to use it.",
    action: "Action", scope: "Scope", current: "Current shortcut", or: " or ", unassigned: "Unassigned",
  },
  zh: {
    title: "kMark 帮助", back: "后退", forward: "前进", home: "主页", history: "历史记录", language: "语言",
    contents: "目录", breadcrumbs: "当前位置", children: "本章内容", related: "相关主题",
    toggle: (title: string, open: boolean) => (open ? "折叠" : "展开") + title,
    search: "搜索帮助", clear: "清除搜索", count: (n: number) => "找到 " + n + " 条结果",
    empty: "请尝试其他关键字或参数名。",
    example: "输入示例", result: "效果", copy: "复制", copied: "已复制", insert: "插入文档", inserted: "已插入",
    copyFailure: "请选择示例内容并手动复制。",
    insertFailure: "无法插入。请检查文档或复制示例。",
    offline: "未连接到文档，请复制示例后使用。",
    action: "操作", scope: "范围", current: "当前快捷键", or: " 或 ", unassigned: "未设置",
  },
  vi: {
    title: "Trợ giúp kMark", back: "Quay lại", forward: "Tiến", home: "Trang chủ", history: "Lịch sử", language: "Ngôn ngữ",
    contents: "Mục lục", breadcrumbs: "Vị trí hiện tại", children: "Trong phần này", related: "Chủ đề liên quan",
    toggle: (title: string, open: boolean) => (open ? "Thu gọn " : "Mở rộng ") + title,
    search: "Tìm trong trợ giúp", clear: "Xóa tìm kiếm", count: (n: number) => n + " kết quả",
    empty: "Hãy thử từ khác hoặc tên tham số.",
    example: "Ví dụ", result: "Kết quả", copy: "Sao chép", copied: "Đã sao chép", insert: "Chèn", inserted: "Đã chèn",
    copyFailure: "Chọn và sao chép ví dụ theo cách thủ công.",
    insertFailure: "Không thể chèn. Kiểm tra tài liệu hoặc sao chép ví dụ này.",
    offline: "Chưa kết nối với tài liệu. Hãy sao chép ví dụ để sử dụng.",
    action: "Thao tác", scope: "Phạm vi", current: "Phím tắt hiện tại", or: " hoặc ", unassigned: "Chưa gán",
  },
  ko: {
    title: "kMark 도움말", back: "뒤로", forward: "앞으로", home: "홈", history: "방문 기록", language: "언어",
    contents: "목차", breadcrumbs: "현재 위치", children: "이 장의 항목", related: "관련 항목",
    toggle: (title: string, open: boolean) => title + (open ? " 접기" : " 펼치기"),
    search: "도움말 검색", clear: "검색어 지우기", count: (n: number) => "검색 결과 " + n + "개",
    empty: "다른 검색어나 매개변수 이름으로 검색해 보세요.",
    example: "입력 예시", result: "결과", copy: "복사", copied: "복사됨", insert: "문서에 삽입", inserted: "삽입됨",
    copyFailure: "예시를 선택한 다음 직접 복사하세요.",
    insertFailure: "삽입할 수 없습니다. 문서를 확인하거나 예시를 복사하세요.",
    offline: "연결된 문서가 없습니다. 예시를 복사해서 사용하세요.",
    action: "작업", scope: "적용 범위", current: "현재 단축키", or: " 또는 ", unassigned: "미지정",
  },
};
