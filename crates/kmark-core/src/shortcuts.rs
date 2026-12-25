//! Application commands shared by the editor, the settings screen, and persisted preferences.
//! An omitted entry inherits defaults. An empty list deliberately unbinds the command.
use std::collections::BTreeMap;

pub type ShortcutOverrides = BTreeMap<String, Vec<String>>;

pub struct CommandSpec {
    pub id: &'static str,
    pub label: &'static str,
    pub label_en: &'static str,
    pub label_zh: &'static str,
    pub label_vi: &'static str,
    pub label_ko: &'static str,
    pub scope: &'static str,
    pub defaults: &'static [&'static str],
}

const fn command(
    id: &'static str,
    labels: [&'static str; 5],
    scope: &'static str,
    defaults: &'static [&'static str],
) -> CommandSpec {
    let [label, label_en, label_zh, label_ko, label_vi] = labels;
    CommandSpec {
        id,
        label,
        label_en,
        label_zh,
        label_ko,
        label_vi,
        scope,
        defaults,
    }
}

/// The prefix of the stable id identifies the settings category. Scope defines
/// where bindings can run, independently of how the commands are presented.
#[rustfmt::skip]
pub static COMMANDS: &[CommandSpec] = &[
    command("file.new", ["新規作成", "New document", "新建文档", "새 문서", "Tài liệu mới"], "global", &["Mod+N"]),
    command("file.open", ["開く", "Open document", "打开文档", "문서 열기", "Mở tài liệu"], "global", &["Mod+O"]),
    command("file.save", ["上書き保存", "Save", "保存", "저장", "Lưu"], "global", &["Mod+S"]),
    command("file.saveAs", ["名前を付けて保存", "Save as", "另存为", "다른 이름으로 저장", "Lưu thành"], "global", &["Mod+Shift+S"]),
    command("file.print", ["印刷", "Print", "打印", "인쇄", "In"], "global", &["Mod+P"]),
    command("file.exportHtml", ["HTML を出力", "Export HTML", "导出 HTML", "HTML로 내보내기", "Xuất HTML"], "global", &["F2 X"]),
    command("file.recent", ["履歴", "History", "历史记录", "기록", "Lịch sử"], "global", &["F2 O"]),
    command("file.memos", ["メモ", "Memo", "备忘录", "메모", "Ghi chú"], "global", &["F2 M"]),
    command("file.folder", [".md のフォルダーを開く", "Open containing folder", "打开文件所在文件夹", "파일이 있는 폴더 열기", "Mở thư mục chứa tệp"], "global", &["F2 Y"]),
    command("view.menu", ["メニューの開閉", "Toggle menu", "显示或隐藏菜单", "메뉴 표시 전환", "Mở/đóng menu"], "global", &["Mod+Shift+B"]),
    command("view.preview", ["プレビューの表示切替", "Toggle preview", "显示或隐藏预览", "미리 보기 표시 전환", "Bật/tắt xem trước"], "global", &["F8"]),
    command("view.paper", ["通常・用紙表示の切替", "Toggle paper mode", "切换普通和纸张视图", "일반 및 용지 보기 전환", "Bật/tắt chế độ giấy"], "global", &["Shift+F8"]),
    command("view.subwindow", ["サブウィンドウを開く", "Open preview window", "打开预览窗口", "미리 보기 창 열기", "Mở cửa sổ xem trước"], "global", &["F2 W"]),
    command("view.lineNumbers", ["行番号の表示切替", "Toggle line numbers", "显示或隐藏行号", "줄 번호 표시 전환", "Hiện/ẩn số dòng"], "global", &["F2 N"]),
    command("view.lineWrapping", ["本文の折り返し切替", "Toggle text wrapping", "切换正文自动换行", "본문 줄 바꿈 전환", "Bật/tắt ngắt dòng văn bản"], "global", &["F2 Z"]),
    command("view.tableLineWrapping", ["表の折り返し切替", "Toggle table wrapping", "切换表格自动换行", "표 줄 바꿈 전환", "Bật/tắt ngắt dòng bảng"], "global", &[]),
    command("view.layout", ["PC・Mobile の切替", "Toggle desktop and mobile layout", "切换桌面和移动布局", "데스크톱 및 모바일 레이아웃 전환", "Đổi bố cục máy tính và di động"], "global", &["F2 V"]),
    command("view.colors", ["プレビューの配色切替", "Toggle preview colors", "切换预览配色", "미리 보기 색상 전환", "Đổi màu xem trước"], "global", &["F2 T"]),
    command("edit.undo", ["元に戻す", "Undo", "撤销", "실행 취소", "Hoàn tác"], "editor", &["Mod+Z"]),
    command("edit.redo", ["やり直す", "Redo", "重做", "다시 실행", "Làm lại"], "editor", &["Mod+Shift+Z", "Ctrl+Y"]),
    command("edit.find", ["検索", "Find", "查找", "찾기", "Tìm"], "global", &["Mod+F"]),
    command("edit.replace", ["置換", "Replace", "替换", "바꾸기", "Thay thế"], "global", &["Mod+Shift+F"]),
    command("format.bold", ["太字", "Bold", "粗体", "굵게", "Đậm"], "editor", &["Mod+B"]),
    command("format.italic", ["斜体", "Italic", "斜体", "기울임꼴", "Nghiêng"], "editor", &["Mod+I"]),
    command("format.underline", ["下線", "Underline", "下划线", "밑줄", "Gạch chân"], "editor", &["Mod+U"]),
    command("format.strike", ["取り消し線", "Strikethrough", "删除线", "취소선", "Gạch ngang"], "editor", &["Mod+Shift+X"]),
    command("format.clear", ["直接書式をクリア", "Clear direct formatting", "清除直接格式", "직접 지정한 서식 지우기", "Xóa định dạng trực tiếp"], "editor", &["Mod+\\"]),
    command("format.fontFamily", ["フォント", "Font family", "字体", "글꼴", "Phông chữ"], "editor", &["F2 F"]),
    command("format.fontSize", ["文字サイズ", "Font size", "字号", "글자 크기", "Cỡ chữ"], "editor", &["F2 S"]),
    command("format.color", ["文字色", "Text color", "文字颜色", "글자 색", "Màu chữ"], "editor", &["F2 C"]),
    command("format.background", ["文字の背景色", "Text background", "文字背景色", "글자 배경색", "Màu nền chữ"], "editor", &["F2 B"]),
    command("format.alignLeft", ["左揃え", "Align left", "左对齐", "왼쪽 맞춤", "Căn trái"], "editor", &["F2 L"]),
    command("format.alignCenter", ["中央揃え", "Center", "居中", "가운데 맞춤", "Căn giữa"], "editor", &["F2 E"]),
    command("format.alignRight", ["右揃え", "Align right", "右对齐", "오른쪽 맞춤", "Căn phải"], "editor", &["F2 R"]),
    command("format.lineHeight", ["行間", "Line height", "行距", "줄 간격", "Chiều cao dòng"], "editor", &[]),
    command("format.details", ["書式の詳細設定", "Formatting details", "格式详细设置", "서식 세부 설정", "Chi tiết định dạng"], "editor", &["F2 D"]),
    command("format.page", ["用紙設定", "Page setup", "页面设置", "용지 설정", "Thiết lập trang"], "editor", &["F2 P"]),
    command("format.styles", ["スタイル", "Styles", "样式", "스타일", "Kiểu"], "editor", &[]),
    command("format.migrate", ["文書の旧記法を変換", "Migrate legacy syntax", "转换文档中的旧语法", "문서의 이전 문법 변환", "Chuyển đổi cú pháp cũ"], "editor", &[]),
    command("format.migrateItalic", ["旧斜体記法を変換", "Convert legacy italics", "转换旧版斜体语法", "이전 기울임꼴 문법 변환", "Chuyển đổi chữ nghiêng kiểu cũ"], "editor", &[]),
    command("kmark.insert", ["設定を挿入", "Insert directive", "插入设置", "설정 삽입", "Chèn chỉ thị"], "editor", &["Mod+Shift+/"]),
    command("kmark.open", ["範囲の開始を挿入", "Insert scope start", "插入范围起始标记", "범위 시작 표시 삽입", "Chèn đầu phạm vi"], "editor", &["Mod+Shift+["]),
    command("kmark.close", ["範囲の終了を挿入", "Insert scope end", "插入范围结束标记", "범위 종료 표시 삽입", "Chèn cuối phạm vi"], "editor", &["Mod+Shift+]"]),
    command("kmark.comment", ["コメントの切替", "Toggle comment", "切换注释", "주석 전환", "Bật/tắt chú thích"], "editor", &["Mod+/"]),
    command("kmark.complete", ["補完候補を表示", "Show completions", "显示补全建议", "자동 완성 후보 표시", "Hiện gợi ý"], "editor", &["Ctrl+Space"]),
    command("table.insert", ["表を追加", "Insert table", "插入表格", "표 삽입", "Chèn bảng"], "editor", &[]),
    command("table.next", ["右のセルへ", "Next cell", "下一个单元格", "다음 셀", "Ô tiếp theo"], "table", &["Tab"]),
    command("table.previous", ["左のセルへ", "Previous cell", "上一个单元格", "이전 셀", "Ô trước"], "table", &["Shift+Tab"]),
    command("table.down", ["下のセルへ", "Cell below", "下方单元格", "아래쪽 셀", "Ô bên dưới"], "table", &["Enter"]),
    command("table.edgeLeft", ["行の先頭へ", "First cell in row", "行首单元格", "행의 첫 번째 셀", "Ô đầu hàng"], "table", &["Ctrl+ArrowLeft"]),
    command("table.edgeRight", ["行の末尾へ", "Last cell in row", "行尾单元格", "행의 마지막 셀", "Ô cuối hàng"], "table", &["Ctrl+ArrowRight"]),
    command("table.edgeUp", ["列の先頭へ", "First cell in column", "列首单元格", "열의 첫 번째 셀", "Ô đầu cột"], "table", &["Ctrl+ArrowUp"]),
    command("table.edgeDown", ["列の末尾へ", "Last cell in column", "列尾单元格", "열의 마지막 셀", "Ô cuối cột"], "table", &["Ctrl+ArrowDown"]),
    command("table.addRowAbove", ["上に行を追加", "Insert row above", "在上方插入行", "위에 행 삽입", "Chèn hàng bên trên"], "table", &["Ctrl+Shift+Enter"]),
    command("table.addRowBelow", ["下に行を追加", "Insert row below", "在下方插入行", "아래에 행 삽입", "Chèn hàng bên dưới"], "table", &["Ctrl+Enter"]),
    command("table.deleteRow", ["行を削除", "Delete row", "删除行", "행 삭제", "Xóa hàng"], "table", &["Mod+Alt+Enter"]),
    command("table.moveRowUp", ["行を上へ移動", "Move row up", "上移行", "행을 위로 이동", "Di chuyển hàng lên"], "table", &[]),
    command("table.moveRowDown", ["行を下へ移動", "Move row down", "下移行", "행을 아래로 이동", "Di chuyển hàng xuống"], "table", &[]),
    command("table.addColumnLeft", ["左に列を追加", "Insert column left", "在左侧插入列", "왼쪽에 열 삽입", "Chèn cột bên trái"], "table", &["Mod+Alt+ArrowLeft"]),
    command("table.addColumnRight", ["右に列を追加", "Insert column right", "在右侧插入列", "오른쪽에 열 삽입", "Chèn cột bên phải"], "table", &["Mod+Alt+ArrowRight"]),
    command("table.deleteColumn", ["列を削除", "Delete column", "删除列", "열 삭제", "Xóa cột"], "table", &["Mod+Alt+Backspace"]),
    command("table.moveColumnLeft", ["列を左へ移動", "Move column left", "左移列", "열을 왼쪽으로 이동", "Di chuyển cột sang trái"], "table", &["Mod+Alt+Shift+ArrowLeft"]),
    command("table.moveColumnRight", ["列を右へ移動", "Move column right", "右移列", "열을 오른쪽으로 이동", "Di chuyển cột sang phải"], "table", &["Mod+Alt+Shift+ArrowRight"]),
    command("table.alignLeft", ["列を左寄せ", "Align column left", "列左对齐", "열 왼쪽 맞춤", "Căn trái cột"], "table", &["Mod+Alt+L"]),
    command("table.alignCenter", ["列を中央寄せ", "Center column", "列居中", "열 가운데 맞춤", "Căn giữa cột"], "table", &["Mod+Alt+E"]),
    command("table.alignRight", ["列を右寄せ", "Align column right", "列右对齐", "열 오른쪽 맞춤", "Căn phải cột"], "table", &["Mod+Alt+R"]),
    command("table.merge", ["セル結合", "Merge cells", "合并单元格", "셀 병합", "Gộp ô"], "table", &["Mod+Alt+M"]),
    command("table.split", ["結合解除", "Split cells", "取消合并单元格", "셀 병합 해제", "Tách ô"], "table", &["Mod+Alt+U"]),
    command("table.clear", ["選択セルの内容を消去", "Clear selected cells", "清除所选单元格的内容", "선택한 셀 내용 지우기", "Xóa nội dung ô đã chọn"], "table", &["Delete"]),
    command("preview.fit", ["幅に合わせる", "Fit width", "适合宽度", "너비에 맞춤", "Vừa chiều rộng"], "preview", &["F2 1"]),
    command("preview.fitAll", ["用紙全体を表示", "Fit page", "显示整页", "페이지 전체 보기", "Vừa trang"], "preview", &["F2 2"]),
    command("preview.regenerate", ["PlantUML を再生成", "Regenerate PlantUML", "重新生成 PlantUML", "PlantUML 다시 생성", "Tạo lại PlantUML"], "global", &["F2 G"]),
    command("subwindow.fullscreen", ["全画面表示の切替", "Toggle fullscreen", "切换全屏", "전체 화면 전환", "Bật/tắt toàn màn hình"], "subwindow", &["F"]),
    command("subwindow.previous", ["前のページ", "Previous page", "上一页", "이전 페이지", "Trang trước"], "subwindow", &["ArrowLeft", "ArrowUp"]),
    command("subwindow.next", ["次のページ", "Next page", "下一页", "다음 페이지", "Trang tiếp theo"], "subwindow", &["ArrowRight", "ArrowDown"]),
    command("help.manual", ["マニュアル", "Manual", "使用手册", "사용 설명서", "Hướng dẫn sử dụng"], "global", &["F1", "F2 H"]),
    command("help.shortcuts", ["ショートカット設定", "Keyboard shortcuts", "键盘快捷键", "키보드 단축키", "Phím tắt bàn phím"], "global", &["F2 K"]),
];

pub fn catalogue_json() -> String {
    use std::fmt::Write;
    let mut json = String::from("[\n");
    for (i, command) in COMMANDS.iter().enumerate() {
        let group = command.id.split_once('.').unwrap().0;
        writeln!(json, "  {{\"id\": {:?}, \"label\": {:?}, \"labelEn\": {:?}, \"labelZh\": {:?}, \"labelKo\": {:?}, \"labelVi\": {:?}, \"group\": {:?}, \"scope\": {:?}, \"defaults\": {:?}}}{}",
            command.id, command.label, command.label_en, command.label_zh, command.label_ko, command.label_vi,
            group, command.scope, command.defaults,
            if i + 1 == COMMANDS.len() { "" } else { "," }
        ).expect("write command catalogue");
    }
    json.push_str("]\n");
    json
}

const MODIFIERS: [&str; 5] = ["Mod", "Ctrl", "Meta", "Alt", "Shift"];
const NAMED_KEYS: &[&str] = &[
    "ArrowLeft",
    "ArrowRight",
    "ArrowDown",
    "ArrowUp",
    "Home",
    "End",
    "PageDown",
    "PageUp",
    "Backspace",
    "Delete",
    "Insert",
    "Tab",
    "Space",
    "Enter",
    "Escape",
];

fn canonical_key(input: &str) -> Option<String> {
    if input.len() == 1
        && (input.as_bytes()[0].is_ascii_alphanumeric() || "\\/[],-=.';\x60".contains(input))
    {
        return Some(input.to_ascii_uppercase());
    }
    let key = input.to_ascii_lowercase();
    if let Some(n) = key.strip_prefix('f').and_then(|s| s.parse::<u8>().ok()) {
        if (1..=24).contains(&n) && key == format!("f{n}") {
            return Some(format!("F{n}"));
        }
    }
    Some(
        match key.as_str() {
            "slash" => "/",
            "backslash" => "\\",
            "bracketleft" => "[",
            "bracketright" => "]",
            "comma" => ",",
            "period" => ".",
            "minus" => "-",
            "equal" => "=",
            "quote" => "'",
            "semicolon" => ";",
            "backquote" => "\x60",
            "esc" => "Escape",
            "return" => "Enter",
            "left" => "ArrowLeft",
            "right" => "ArrowRight",
            "up" => "ArrowUp",
            "down" => "ArrowDown",
            _ => *NAMED_KEYS.iter().find(|s| s.eq_ignore_ascii_case(input))?,
        }
        .to_owned(),
    )
}

/// Preserve explicit Ctrl and Meta when saving. For conflict detection the
/// platform's primary modifier and portable Mod denote the same physical key.
fn stroke(input: &str, mac: Option<bool>) -> Option<String> {
    let mut parts = input.split('+');
    let key = canonical_key(parts.next_back()?)?;
    let mut pressed = [false; 5];
    for modifier in parts {
        let index = match modifier.to_ascii_lowercase().as_str() {
            "mod" => 0,
            "ctrl" | "control" => {
                if mac == Some(false) {
                    0
                } else {
                    1
                }
            }
            "meta" | "cmd" | "command" => {
                if mac == Some(true) {
                    0
                } else {
                    2
                }
            }
            "alt" | "option" => 3,
            "shift" => 4,
            _ => return None,
        };
        if std::mem::replace(&mut pressed[index], true) {
            return None;
        }
    }
    let mut result = String::new();
    for (active, name) in pressed.into_iter().zip(MODIFIERS) {
        if active {
            result.push_str(name);
            result.push('+');
        }
    }
    result.push_str(&key);
    Some(result)
}

fn sequence(input: &str, mac: Option<bool>) -> Option<String> {
    let mut words = input.split_whitespace();
    let mut result = stroke(words.next()?, mac)?;
    if let Some(second) = words.next() {
        result.push(' ');
        result.push_str(&stroke(second, mac)?);
    }
    words.next().is_none().then_some(result)
}

fn allowed(scope: &str, matched: &str, mac: bool) -> bool {
    let first = matched.split(' ').next().unwrap_or_default();
    let key = first.rsplit('+').next().unwrap_or_default();
    let bare = scope == "subwindow"
        || (scope == "table" && matches!(key, "Enter" | "Tab" | "Delete"))
        || (key.starts_with('F') && key.len() > 1);
    if !bare && (!first.contains('+') || first.starts_with("Shift+")) {
        return false;
    }
    !matched.split(' ').any(|value| {
        value.ends_with("Escape")
            || matches!(
                value,
                "Mod+A"
                    | "Mod+C"
                    | "Mod+V"
                    | "Mod+X"
                    | "Alt+Tab"
                    | "Alt+F4"
                    | "Ctrl+Alt+Delete"
                    | "Mod+Alt+Delete"
            )
            || (mac && matches!(value, "Mod+Q" | "Mod+Tab"))
    })
}

fn overlap(a: &str, b: &str) -> bool {
    a == b || a == "preview" || b == "preview" || (a != "subwindow" && b != "subwindow")
}

fn conflicts(a: &str, b: &str) -> bool {
    a == b
        || a.split_once(' ').is_some_and(|(prefix, _)| prefix == b)
        || b.split_once(' ').is_some_and(|(prefix, _)| prefix == a)
}

/// Sanitize untrusted settings without stealing an unmodified default or
/// changing unrelated preferences. Explicit removal permits swaps. Invalid
/// nonempty lists fall back to their defaults, so re-check their reservations.
pub fn normalize_overrides(input: &ShortcutOverrides, mac: bool) -> ShortcutOverrides {
    let mut result = ShortcutOverrides::new();
    for command in COMMANDS {
        let Some(raw) = input.get(command.id) else {
            continue;
        };
        let cleaned: Vec<_> = raw.iter().filter_map(|item| sequence(item, None)).collect();
        if (raw.is_empty() || !cleaned.is_empty()) && cleaned != command.defaults {
            result.insert(command.id.into(), cleaned);
        }
    }
    if result.is_empty() {
        return result;
    }
    loop {
        let mut used = Vec::new();
        for command in COMMANDS.iter().filter(|c| !result.contains_key(c.id)) {
            for key in command.defaults {
                used.push((
                    command.scope,
                    sequence(key, Some(mac)).expect("valid default"),
                ));
            }
        }
        let mut restored = false;
        for command in COMMANDS {
            let Some(bindings) = result.get_mut(command.id) else {
                continue;
            };
            let unbound = bindings.is_empty();
            bindings.retain(|value| {
                let Some(matched) = sequence(value, Some(mac)) else {
                    return false;
                };
                if !allowed(command.scope, &matched, mac)
                    || used.iter().any(|(scope, other)| {
                        overlap(command.scope, scope) && conflicts(&matched, other)
                    })
                {
                    return false;
                }
                used.push((command.scope, matched));
                true
            });
            if (!unbound && bindings.is_empty()) || bindings.as_slice() == command.defaults {
                result.remove(command.id);
                restored = true;
            }
        }
        if !restored {
            return result;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings(items: &[(&str, &[&str])]) -> ShortcutOverrides {
        items
            .iter()
            .map(|(id, keys)| {
                (
                    (*id).to_owned(),
                    keys.iter().map(|s| (*s).to_owned()).collect(),
                )
            })
            .collect()
    }

    #[test]
    fn exported_commands_are_current() {
        let generated = include_str!("../../../src/domain/shortcutCommands.json");
        assert_eq!(catalogue_json(), generated.replace("\r\n", "\n"));
    }

    #[test]
    fn defaults_are_unique_and_dispatchable_on_both_platforms() {
        for mac in [false, true] {
            let mut used = Vec::<(&str, String)>::new();
            let mut ids = std::collections::BTreeSet::new();
            for command in COMMANDS {
                assert!(ids.insert(command.id));
                for binding in command.defaults {
                    let matched = sequence(binding, Some(mac)).expect("well-formed default");
                    assert!(allowed(command.scope, &matched, mac), "{binding}");
                    for (scope, old) in &used {
                        assert!(
                            !overlap(command.scope, scope) || !conflicts(&matched, old),
                            "{binding} vs {old}"
                        );
                    }
                    used.push((command.scope, matched));
                }
            }
        }
    }

    #[test]
    fn invalid_commands_reserved_keys_and_conflicting_prefixes_fall_back() {
        let input = settings(&[
            ("unknown", &["F7"]),
            (
                "edit.undo",
                &["Alt+F4", "Alt+Tab", "Mod+C", "Shift+Escape", "Ctrl+Ctrl+T"],
            ),
            ("file.open", &["o", "Space", "F2", "F2 Q X", "Mod+S"]),
            ("format.styles", &["Mod+O", "Mod+Z", "F2 H"]),
            ("file.save", &["Mod+S"]),
        ]);
        assert_eq!(normalize_overrides(&input, false), ShortcutOverrides::new());
        assert_eq!(normalize_overrides(&input, true), ShortcutOverrides::new());
    }

    #[test]
    fn overrides_allow_swaps_alternatives_and_explicit_unbinding() {
        let input = settings(&[
            ("file.open", &["mod+s", "ctrl+s", "F7", "F7", "F7 A"]),
            ("file.save", &["mod+o"]),
            ("format.bold", &[]),
            ("format.styles", &["shift+Alt+mod+k", "Mod+B", "F2 A"]),
        ]);
        let expected = settings(&[
            ("file.open", &["Mod+S", "F7"]),
            ("file.save", &["Mod+O"]),
            ("format.bold", &[]),
            ("format.styles", &["Mod+Alt+Shift+K", "Mod+B", "F2 A"]),
        ]);
        assert_eq!(normalize_overrides(&input, false), expected);
        assert_eq!(normalize_overrides(&expected, false), expected);
        assert_eq!(
            normalize_overrides(&input, true)["file.open"],
            ["Mod+S", "Ctrl+S", "F7"]
        );
    }

    #[test]
    fn subwindow_bindings_overlap_with_preview_commands_only() {
        let input = settings(&[
            ("subwindow.fullscreen", &["F1", "Mod+O", "F6"]),
            ("preview.fit", &["F6"]),
        ]);
        let normalized = normalize_overrides(&input, false);
        assert_eq!(normalized["subwindow.fullscreen"], ["F1", "Mod+O"]);
        assert_eq!(normalized["preview.fit"], ["F6"]);
    }
}
