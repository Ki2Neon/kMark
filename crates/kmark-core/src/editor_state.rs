use crate::{ensure_markdown_file_name, StartupEditMode, StoredEdit};

pub const DEFAULT_MARKDOWN: &str = concat!(
    "## kMark へようこそ\n\n",
    "**Edit** に Markdown を書くと、**Preview** で仕上がりを確認できる。\n\n",
    "- 文字を選んでツールバーで書式を変更。表や用紙の設定は **詳細** から。\n",
    "- ファイルを開く・保存するにはサイドバーの **ファイル** を選択。\n",
    "- 使い方は **ヘルプ** のマニュアルへ。キーの確認・変更は **キーボードショートカット** から。",
);

fn welcome_text(language: &str) -> &'static str {
    match language {
        "en" => concat!(
            "## Welcome to kMark\n\n",
            "Write Markdown in **Edit** and check the result in **Preview**.\n\n",
            "- Select text to format it with the toolbar. Open **More** for table and page settings.\n",
            "- Open and save documents under **File** in the sidebar.\n",
            "- See the manual under **Help**. View or change key bindings in **Keyboard shortcuts**.",
        ),
        "zh" => concat!(
            "## 欢迎使用 kMark\n\n",
            "在**编辑**区输入 Markdown，在**预览**区查看效果。\n\n",
            "- 选中文字后用工具栏设置格式。在**详细**中调整表格和页面。\n",
            "- 在侧栏的**文件**中打开或保存文档。\n",
            "- 在**帮助**中阅读使用手册。在**键盘快捷键**中查看或修改按键。",
        ),
        "ko" => concat!(
            "## kMark 시작하기\n\n",
            "**편집**에서 Markdown을 작성하고 **미리 보기**에서 결과를 확인하세요.\n\n",
            "- 글자를 선택한 후 도구 모음에서 서식을 지정하세요. 표와 용지는 **상세**에서 조정할 수 있습니다.\n",
            "- 사이드바의 **파일**에서 문서를 열거나 저장하세요.\n",
            "- **도움말**에서 사용 설명서를 읽고 **키보드 단축키**에서 키를 확인하거나 변경하세요.",
        ),
        "vi" => concat!(
            "## Chào mừng bạn đến với kMark\n\n",
            "Viết Markdown trong **Chỉnh sửa** và kiểm tra kết quả trong **Xem trước**.\n\n",
            "- Chọn văn bản để định dạng bằng thanh công cụ. Mở **Thêm** để thiết lập bảng và trang.\n",
            "- Mở và lưu tài liệu trong mục **Tệp** trên thanh bên.\n",
            "- Xem hướng dẫn trong **Trợ giúp**. Xem hoặc đổi tổ hợp phím trong **Phím tắt bàn phím**.",
        ),
        _ => DEFAULT_MARKDOWN,
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EditorState {
    content: String,
    file_name: String,
    file_path: Option<String>,
    is_dirty: bool,
    last_saved_at: Option<u64>,
    error_message: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EditorStats {
    words: usize,
    characters: usize,
    lines: usize,
    reading_minutes: usize,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EditorStateAction {
    BootstrapLoaded(EditorState),
    ContentChanged(String),
    DocumentLoaded {
        file_name: String,
        file_path: Option<String>,
        content: String,
        loaded_at: Option<u64>,
    },
    DocumentReset,
    SaveSucceeded {
        file_name: String,
        file_path: Option<String>,
        saved_at: u64,
    },
    ErrorRaised(String),
    ErrorCleared,
}

impl EditorState {
    pub fn new(
        content: impl Into<String>,
        file_name: impl Into<String>,
        file_path: Option<String>,
        is_dirty: bool,
        last_saved_at: Option<u64>,
        error_message: Option<String>,
    ) -> Self {
        Self {
            content: content.into(),
            file_name: ensure_markdown_file_name(&file_name.into()),
            file_path: normalize_file_path(file_path),
            is_dirty,
            last_saved_at,
            error_message: error_message
                .map(|message| message.trim().to_owned())
                .filter(|message| !message.is_empty()),
        }
    }

    pub fn content(&self) -> &str {
        &self.content
    }

    pub fn file_name(&self) -> &str {
        &self.file_name
    }

    pub fn file_path(&self) -> Option<&str> {
        self.file_path.as_deref()
    }

    pub fn is_dirty(&self) -> bool {
        self.is_dirty
    }

    pub fn last_saved_at(&self) -> Option<u64> {
        self.last_saved_at
    }

    pub fn error_message(&self) -> Option<&str> {
        self.error_message.as_deref()
    }
}

impl EditorStats {
    pub fn words(&self) -> usize {
        self.words
    }

    pub fn characters(&self) -> usize {
        self.characters
    }

    pub fn lines(&self) -> usize {
        self.lines
    }

    pub fn reading_minutes(&self) -> usize {
        self.reading_minutes
    }
}

pub fn create_initial_editor_state() -> EditorState {
    EditorState {
        content: DEFAULT_MARKDOWN.to_owned(),
        file_name: ensure_markdown_file_name(""),
        file_path: None,
        is_dirty: false,
        last_saved_at: None,
        error_message: None,
    }
}

pub fn create_blank_editor_state() -> EditorState {
    EditorState {
        content: String::new(),
        file_name: ensure_markdown_file_name(""),
        file_path: None,
        is_dirty: false,
        last_saved_at: None,
        error_message: None,
    }
}

pub fn create_startup_editor_state(
    startup_edit_mode: StartupEditMode,
    _stored_edit: Option<&StoredEdit>,
) -> EditorState {
    if startup_edit_mode == StartupEditMode::Blank {
        return create_blank_editor_state();
    }

    create_initial_editor_state()
}

/// Applied only while bootstrapping a fresh welcome page. Switching language
/// later must never rewrite an open document or a stored draft.
pub fn create_localized_startup_editor_state(
    mode: StartupEditMode,
    stored_edit: Option<&StoredEdit>,
    language: &str,
) -> EditorState {
    let mut state = create_startup_editor_state(mode, stored_edit);
    if mode == StartupEditMode::StartPage && stored_edit.is_none() {
        state.content = welcome_text(language).to_owned();
    }
    state
}

pub fn reduce_editor_state(state: &EditorState, action: &EditorStateAction) -> EditorState {
    match action {
        EditorStateAction::BootstrapLoaded(next_state) => next_state.clone(),
        EditorStateAction::ContentChanged(content) => {
            if state.content == *content {
                return state.clone();
            }

            EditorState {
                content: content.clone(),
                file_name: state.file_name.clone(),
                file_path: state.file_path.clone(),
                is_dirty: true,
                last_saved_at: state.last_saved_at,
                error_message: None,
            }
        }
        EditorStateAction::DocumentLoaded {
            file_name,
            file_path,
            content,
            loaded_at,
        } => EditorState {
            content: content.clone(),
            file_name: ensure_markdown_file_name(file_name),
            file_path: normalize_file_path(file_path.clone()),
            is_dirty: false,
            last_saved_at: *loaded_at,
            error_message: None,
        },
        EditorStateAction::DocumentReset => create_initial_editor_state(),
        EditorStateAction::SaveSucceeded {
            file_name,
            file_path,
            saved_at,
        } => EditorState {
            content: state.content.clone(),
            file_name: ensure_markdown_file_name(file_name),
            file_path: normalize_file_path(file_path.clone()),
            is_dirty: false,
            last_saved_at: Some(*saved_at),
            error_message: None,
        },
        EditorStateAction::ErrorRaised(message) => EditorState {
            content: state.content.clone(),
            file_name: state.file_name.clone(),
            file_path: state.file_path.clone(),
            is_dirty: state.is_dirty,
            last_saved_at: state.last_saved_at,
            error_message: Some(message.clone()),
        },
        EditorStateAction::ErrorCleared => {
            if state.error_message.is_none() {
                return state.clone();
            }

            EditorState {
                content: state.content.clone(),
                file_name: state.file_name.clone(),
                file_path: state.file_path.clone(),
                is_dirty: state.is_dirty,
                last_saved_at: state.last_saved_at,
                error_message: None,
            }
        }
    }
}

fn normalize_file_path(file_path: Option<String>) -> Option<String> {
    file_path
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
}

pub fn derive_editor_stats(content: &str) -> EditorStats {
    let trimmed_content = content.trim();
    let words = if trimmed_content.is_empty() {
        0
    } else {
        trimmed_content.split_whitespace().count()
    };
    let characters = content.chars().count();
    let lines = if content.is_empty() {
        1
    } else {
        content.split('\n').count()
    };

    EditorStats {
        words,
        characters,
        lines,
        reading_minutes: if words == 0 {
            0
        } else {
            usize::max(1, words.div_ceil(200))
        },
    }
}

#[cfg(test)]
mod tests {
    use crate::StoredEdit;

    use super::{
        create_blank_editor_state, create_initial_editor_state, create_startup_editor_state,
        derive_editor_stats, reduce_editor_state, EditorStateAction,
    };

    #[test]
    fn welcome_page_describes_controls_without_assuming_key_bindings() {
        let start = create_initial_editor_state();
        for item in [
            "ツールバー",
            "サイドバー",
            "ヘルプ",
            "キーボードショートカット",
        ] {
            assert!(start.content().contains(item));
        }
        assert!(!start.content().contains("Ctrl"));
        assert!(!start.is_dirty());
        assert!(
            create_startup_editor_state(crate::StartupEditMode::Blank, None)
                .content()
                .is_empty()
        );
    }

    #[test]
    fn welcome_text_is_localized_only_when_creating_a_new_start_page() {
        use super::create_localized_startup_editor_state as create;
        use crate::StartupEditMode::{Blank, StartPage};
        let draft = StoredEdit::new("notes", "hello", None, Some(7));
        for (language, title) in [
            ("ja", "ようこそ"),
            ("zh", "欢迎使用"),
            ("ko", "시작하기"),
            ("vi", "Chào mừng"),
            ("en", "Welcome"),
            ("unknown", "ようこそ"),
        ] {
            let welcome = create(StartPage, None, language);
            assert!(welcome.content().contains(title));
            assert!(!welcome.is_dirty());
            assert!(create(Blank, None, language).content().is_empty());
            assert_eq!(
                create(StartPage, Some(&draft), language),
                create_startup_editor_state(StartPage, Some(&draft))
            );
        }
    }

    #[test]
    fn creates_startup_state_without_reopening_stored_edit() {
        let stored_edit =
            StoredEdit::new("notes", "hello", Some("C:\\notes.md".to_owned()), Some(7));
        let editor_state =
            create_startup_editor_state(crate::StartupEditMode::StartPage, Some(&stored_edit));

        assert_eq!(editor_state, create_initial_editor_state());
    }

    #[test]
    fn reduces_editor_state() {
        let state = create_initial_editor_state();
        let changed_state = reduce_editor_state(
            &state,
            &EditorStateAction::ContentChanged("changed".to_owned()),
        );

        assert_eq!(changed_state.content(), "changed");
        assert!(changed_state.is_dirty());

        let reset_state = reduce_editor_state(&changed_state, &EditorStateAction::DocumentReset);

        assert_eq!(reset_state, create_initial_editor_state());
    }

    #[test]
    fn reducer_owns_document_file_path_transitions() {
        let loaded_state = reduce_editor_state(
            &create_initial_editor_state(),
            &EditorStateAction::DocumentLoaded {
                file_name: "notes".to_owned(),
                file_path: Some("  C:\\docs\\notes.md  ".to_owned()),
                content: "loaded".to_owned(),
                loaded_at: Some(3),
            },
        );
        assert_eq!(loaded_state.file_path(), Some("C:\\docs\\notes.md"));

        let saved_state = reduce_editor_state(
            &loaded_state,
            &EditorStateAction::SaveSucceeded {
                file_name: "saved".to_owned(),
                file_path: Some("C:\\docs\\saved.md".to_owned()),
                saved_at: 4,
            },
        );
        assert_eq!(saved_state.file_path(), Some("C:\\docs\\saved.md"));

        let reset_state = reduce_editor_state(&saved_state, &EditorStateAction::DocumentReset);
        assert_eq!(reset_state.file_path(), None);
    }

    #[test]
    fn derives_editor_stats() {
        let stats = derive_editor_stats("alpha beta\ngamma");

        assert_eq!(stats.words(), 3);
        assert_eq!(stats.lines(), 2);
        assert_eq!(stats.reading_minutes(), 1);
    }

    #[test]
    fn creates_blank_editor_state() {
        let editor_state = create_blank_editor_state();

        assert_eq!(editor_state.content(), "");
        assert_eq!(editor_state.file_name(), "untitled.md");
    }
}
