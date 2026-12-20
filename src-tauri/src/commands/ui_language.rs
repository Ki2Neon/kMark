use std::sync::Mutex;

use serde::Deserialize;
use tauri::{Manager, Runtime, WebviewWindow};

use super::CommandErrorPayload;
use crate::{MAIN_WINDOW_LABEL, TRAY_UNTITLED_WINDOW_LABEL_PREFIX};

/// The editor owns the persisted preference. Native dialogs take a snapshot
/// when opening and never store a second copy on disk.
#[derive(Debug, Clone, Copy, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(crate) enum UiLanguage {
    #[default]
    Ja,
    En,
    Zh,
    Ko,
    Vi,
}

#[derive(Default)]
pub(crate) struct NativeLanguage {
    value: Mutex<UiLanguage>,
}

pub(crate) struct Labels {
    #[cfg(desktop)]
    pub quit: &'static str,
    pub help: &'static str,
    pub base_folder: &'static str,
    pub large_file: &'static str,
    pub open: &'static str,
    pub cancel: &'static str,
}

impl UiLanguage {
    pub(crate) fn labels(self) -> Labels {
        match self {
            Self::Ja => Labels {
                #[cfg(desktop)]
                quit: "終了",
                help: "kMark ヘルプ",
                base_folder: "相対パスの基準フォルダを選択",
                large_file: "大容量ファイルを開く",
                open: "開く",
                cancel: "キャンセル",
            },
            Self::En => Labels {
                #[cfg(desktop)]
                quit: "Quit",
                help: "kMark Help",
                base_folder: "Choose a base folder for relative paths",
                large_file: "Open large file",
                open: "Open",
                cancel: "Cancel",
            },
            Self::Zh => Labels {
                #[cfg(desktop)]
                quit: "退出",
                help: "kMark 帮助",
                base_folder: "选择相对路径的基准文件夹",
                large_file: "打开大文件",
                open: "打开",
                cancel: "取消",
            },
            Self::Vi => Labels {
                #[cfg(desktop)]
                quit: "Thoát",
                help: "Trợ giúp kMark",
                base_folder: "Chọn thư mục cơ sở cho đường dẫn tương đối",
                large_file: "Mở tệp lớn",
                open: "Mở",
                cancel: "Hủy",
            },
            Self::Ko => Labels {
                #[cfg(desktop)]
                quit: "종료",
                help: "kMark 도움말",
                base_folder: "상대 경로의 기준 폴더 선택",
                large_file: "대용량 파일 열기",
                open: "열기",
                cancel: "취소",
            },
        }
    }

    pub(crate) fn confirm_open(self, file_name: &str, byte_len: u64) -> String {
        let size = byte_len as f64 / (1024.0 * 1024.0);
        match self {
            Self::Ja => format!("「{file_name}」は {size:.2} MiB（{byte_len} バイト）です。\n読み込みに時間がかかる場合があります。開きますか？"),
            Self::En => format!("“{file_name}” is {size:.2} MiB ({byte_len} bytes).\nLoading may take a while. Open the file?"),
            Self::Zh => format!("“{file_name}”的大小为 {size:.2} MiB（{byte_len} 字节）。\n加载可能需要一些时间。是否打开文件？"),
            Self::Vi => format!("“{file_name}” có dung lượng {size:.2} MiB ({byte_len} byte).\nQuá trình tải có thể mất một lúc. Mở tệp này?"),
            Self::Ko => format!("‘{file_name}’ 파일 크기는 {size:.2} MiB({byte_len}바이트)입니다.\n불러오는 데 시간이 걸릴 수 있습니다. 파일을 여시겠습니까?"),
        }
    }
}

pub(crate) fn current<R: Runtime>(manager: &impl Manager<R>) -> UiLanguage {
    let state = manager.state::<NativeLanguage>();
    let language = state.value.lock().unwrap_or_else(|err| err.into_inner());
    *language
}

fn is_editor(label: &str) -> bool {
    label == MAIN_WINDOW_LABEL
        || label
            .strip_prefix(TRAY_UNTITLED_WINDOW_LABEL_PREFIX)
            .and_then(|suffix| suffix.strip_prefix('-'))
            .is_some_and(|number| !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit()))
}

#[tauri::command]
pub(crate) fn set_ui_language<R: Runtime>(
    window: WebviewWindow<R>,
    language: UiLanguage,
) -> Result<(), CommandErrorPayload> {
    if !is_editor(window.label()) {
        return Err(CommandErrorPayload::new(
            "invalid_editor_window",
            "Only editor windows can change the application language",
        ));
    }
    let state = window.state::<NativeLanguage>();
    *state.value.lock().unwrap_or_else(|err| err.into_inner()) = language;
    // A secondary process or a hidden test window may not own a tray.
    #[cfg(desktop)]
    if let Some(item) = window.try_state::<tauri::menu::MenuItem<R>>() {
        item.set_text(language.labels().quit).map_err(|error| {
            CommandErrorPayload::with_detail(
                "tray_label_failed",
                "Could not update the tray menu",
                error.to_string(),
            )
        })?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn languages_match_frontend_codes_and_native_dialogs_preserve_user_data() {
        assert_eq!(UiLanguage::default(), UiLanguage::Ja);
        for (code, quit, open, title) in [
            ("ja", "終了", "開く", "kMark ヘルプ"),
            ("en", "Quit", "Open", "kMark Help"),
            ("zh", "退出", "打开", "kMark 帮助"),
            ("vi", "Thoát", "Mở", "Trợ giúp kMark"),
            ("ko", "종료", "열기", "kMark 도움말"),
        ] {
            let language: UiLanguage = serde_json::from_str(&format!("\"{code}\"")).unwrap();
            let text = language.labels();
            #[cfg(desktop)]
            assert_eq!(text.quit, quit);
            #[cfg(not(desktop))]
            let _ = quit;
            assert_eq!(text.open, open);
            assert_eq!(text.help, title);
            assert_ne!(text.open, text.cancel);
            assert!(!text.large_file.is_empty() && !text.base_folder.is_empty());
            let message = language.confirm_open("資料{size}.md", 1_572_864);
            for token in ["資料{size}.md", "1.50 MiB", "1572864", "\n"] {
                assert!(message.contains(token), "{message}");
            }
        }
        assert!(serde_json::from_str::<UiLanguage>("\"fr\"").is_err());
    }

    #[test]
    fn only_editor_windows_can_set_native_language() {
        assert!(is_editor("main"));
        assert!(is_editor("tray-untitled-101"));
        for label in [
            "help-123",
            "subwindow-2",
            "tray-untitled-",
            "tray-untitled-2-browser",
        ] {
            assert!(!is_editor(label));
        }
    }
}
