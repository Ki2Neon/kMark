use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard},
};

use kmark_core::{
    ensure_markdown_file_name, normalize_editor_text, EditorDocument, EditorDocumentError,
    EditorDocumentPersistenceSnapshot, EditorMutationAck, EditorMutationBatch,
    EditorMutationImpact, KmarkModelAssetResolution, KmarkModelReference, PreviewRenderCache,
    PreviewRenderChange,
};
use similar::TextDiff;

use crate::{
    ApplicationError, ApplicationErrorCode, ApplicationEvent, CreateDocumentProposal,
    CreateDocumentProposalInput, DocumentFileRepository, DocumentSession, DocumentSnapshot,
    FileEntry, InstanceProposalStatus, ProposalStatus, ReadFileResult, RegisteredRoot, SearchMatch,
    SessionProposal, SessionProposalInput, StagedFileOperation, StagedFileOperationKind, TextEdit,
};

pub trait ApplicationEventSink: Send + Sync {
    fn publish(&self, event: &ApplicationEvent);
}

#[derive(Default)]
pub struct NoopApplicationEventSink;

impl ApplicationEventSink for NoopApplicationEventSink {
    fn publish(&self, _event: &ApplicationEvent) {}
}

#[derive(Default)]
struct ApplicationState {
    next_id: u64,
    roots: Vec<RegisteredRoot>,
    sessions: HashMap<String, DocumentSession>,
    preview_caches: HashMap<String, PreviewRenderCache>,
    preview_impacts: HashMap<String, (u64, Option<EditorMutationImpact>)>,
    session_proposals: HashMap<String, SessionProposal>,
    create_proposals: HashMap<String, CreateDocumentProposal>,
    active_session_id: Option<String>,
}

pub struct ApplicationService {
    instance_id: String,
    state: Mutex<ApplicationState>,
    file_repository: Arc<dyn DocumentFileRepository>,
    event_sink: Arc<dyn ApplicationEventSink>,
}

enum FrontendSaveRevision<'a> {
    Current,
    Expected(u64),
    PersistedSnapshot {
        previous_path: &'a Path,
        snapshot: &'a EditorDocumentPersistenceSnapshot,
    },
}

impl ApplicationService {
    pub fn new(
        instance_id: impl Into<String>,
        file_repository: Arc<dyn DocumentFileRepository>,
        event_sink: Arc<dyn ApplicationEventSink>,
    ) -> Self {
        Self {
            instance_id: instance_id.into(),
            state: Mutex::new(ApplicationState::default()),
            file_repository,
            event_sink,
        }
    }

    pub fn instance_id(&self) -> &str {
        &self.instance_id
    }

    pub fn replace_roots(&self, roots: Vec<RegisteredRoot>) {
        self.lock_state().roots = roots;
    }

    pub fn roots(&self) -> Vec<RegisteredRoot> {
        self.lock_state().roots.clone()
    }

    pub fn register_frontend_session(
        &self,
        window_label: String,
        file_name: String,
        file_path: Option<String>,
        content: String,
        is_dirty: bool,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let roots = self.roots();
        let resolved_location = file_path.as_deref().and_then(|path| {
            self.file_repository
                .resolve_registered_path(&roots, PathBuf::from(path).as_path())
        });
        let persisted_fingerprint =
            resolved_location
                .as_ref()
                .and_then(|(root_id, relative_path)| {
                    roots
                        .iter()
                        .find(|root| root.id == *root_id)
                        .and_then(|root| self.file_repository.fingerprint(root, relative_path).ok())
                });

        let document = EditorDocument::open_markdown(&content, 1, is_dirty);
        let mut state = self.lock_state();
        let session_id = next_id(&self.instance_id, &mut state, "session");
        let (root_id, relative_path) = resolved_location
            .map(|(root_id, relative_path)| (Some(root_id), Some(relative_path)))
            .unwrap_or((None, None));
        let session = DocumentSession {
            id: session_id.clone(),
            document,
            file_name: ensure_markdown_file_name(&file_name),
            file_path: file_path.map(PathBuf::from),
            root_id: root_id.clone(),
            relative_path,
            externally_visible: root_id.is_some(),
            attached_window_label: Some(window_label),
            persisted_fingerprint,
            pending_proposal_id: None,
            staged_file_operation: None,
        };
        let snapshot = session.snapshot(&self.instance_id);
        state.active_session_id = Some(session_id.clone());
        state.sessions.insert(session_id, session);
        Ok(snapshot)
    }

    pub fn sync_frontend_session(
        &self,
        session_id: &str,
        expected_revision: u64,
        file_name: String,
        file_path: Option<String>,
        content: String,
        is_dirty: bool,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let roots = self.roots();
        let resolved_location = file_path.as_deref().and_then(|path| {
            self.file_repository
                .resolve_registered_path(&roots, PathBuf::from(path).as_path())
        });
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        if matches!(
            session
                .staged_file_operation
                .as_ref()
                .map(|operation| &operation.kind),
            Some(StagedFileOperationKind::Delete)
        ) {
            return Err(ApplicationError::new(
                ApplicationErrorCode::DeleteStaged,
                "document editing is disabled while delete is staged",
            ));
        }

        let next_file_name = ensure_markdown_file_name(&file_name);
        let next_file_path = file_path.map(PathBuf::from);
        let (next_root_id, next_relative_path) = resolved_location
            .map(|(root_id, relative_path)| (Some(root_id), Some(relative_path)))
            .unwrap_or((None, None));
        let normalized = normalize_editor_text(&content);
        if session.file_name == next_file_name
            && session.file_path == next_file_path
            && session.document.canonical_text() == normalized.text
            && session.document.is_dirty() == is_dirty
        {
            return Ok(session.snapshot(&self.instance_id));
        }

        session.file_name = next_file_name;
        session.file_path = next_file_path;
        session.root_id = next_root_id.clone();
        session.relative_path = next_relative_path;
        session.externally_visible = next_root_id.is_some() || session.externally_visible;
        session
            .document
            .reload_markdown(normalized.text, is_dirty)
            .map_err(map_editor_document_error)?;
        if content.contains('\r') {
            session.document.set_line_ending(normalized.line_ending);
        }
        let snapshot = session.snapshot(&self.instance_id);
        self.event_sink.publish(&ApplicationEvent::SessionChanged {
            session_id: session_id.to_owned(),
            revision: snapshot.revision,
        });
        Ok(snapshot)
    }

    pub fn apply_editor_mutation_batch(
        &self,
        session_id: &str,
        batch: &EditorMutationBatch,
    ) -> Result<EditorMutationAck, ApplicationError> {
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        if matches!(
            session
                .staged_file_operation
                .as_ref()
                .map(|operation| &operation.kind),
            Some(StagedFileOperationKind::Delete)
        ) {
            return Err(ApplicationError::new(
                ApplicationErrorCode::DeleteStaged,
                "document editing is disabled while delete is staged",
            ));
        }

        let impact = session.document.single_change_impact(batch);
        let ack = session
            .document
            .apply_mutation_batch(batch)
            .map_err(map_editor_document_error)?;
        if !ack.replayed {
            state
                .preview_impacts
                .insert(session_id.to_owned(), (ack.revision, impact));
        }
        drop(state);
        if !ack.replayed {
            self.event_sink.publish(&ApplicationEvent::SessionChanged {
                session_id: session_id.to_owned(),
                revision: ack.revision,
            });
        }
        Ok(ack)
    }

    /// Take one canonical revision for export. Rendering and I/O run after the lock is released.
    pub fn portable_document_text(
        &self,
        window_label: &str,
        session_id: &str,
        expected_revision: u64,
    ) -> Result<String, ApplicationError> {
        let state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .filter(|session| session.attached_window_label.as_deref() == Some(window_label))
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        Ok(session.document.canonical_text())
    }

    /// Resolve the exact document bound to this caller even if another window
    /// or an older session is active. Read its source and base path together.
    pub fn template_document_snapshot(
        &self,
        window_label: &str,
        session_id: &str,
        expected_revision: u64,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .filter(|s| s.attached_window_label.as_deref() == Some(window_label))
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        Ok(session.snapshot(&self.instance_id))
    }

    pub fn editor_document_persistence_snapshot(
        &self,
        session_id: &str,
        expected_revision: u64,
    ) -> Result<EditorDocumentPersistenceSnapshot, ApplicationError> {
        let state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        Ok(session.document.persistence_snapshot())
    }

    pub fn mark_frontend_session_saved(
        &self,
        session_id: &str,
        file_name: String,
        file_path: Option<String>,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        self.mark_frontend_session_saved_inner(
            session_id,
            FrontendSaveRevision::Current,
            file_name,
            file_path,
            |session| session.snapshot(&self.instance_id),
        )
    }

    pub fn mark_frontend_session_saved_at_revision(
        &self,
        session_id: &str,
        expected_revision: u64,
        file_name: String,
        file_path: Option<String>,
    ) -> Result<(), ApplicationError> {
        self.mark_frontend_session_saved_inner(
            session_id,
            FrontendSaveRevision::Expected(expected_revision),
            file_name,
            file_path,
            |_| (),
        )
    }

    pub fn frontend_file_persistence_snapshot(
        &self,
        session_id: &str,
        expected_revision: u64,
    ) -> Result<(PathBuf, EditorDocumentPersistenceSnapshot), ApplicationError> {
        let state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        let path = session.file_path.clone().ok_or_else(|| {
            ApplicationError::new(
                ApplicationErrorCode::InvalidState,
                "document has no file path",
            )
        })?;
        Ok((path, session.document.persistence_snapshot()))
    }

    pub fn mark_frontend_file_snapshot_persisted(
        &self,
        session_id: &str,
        previous_path: &Path,
        snapshot: &EditorDocumentPersistenceSnapshot,
        file_name: String,
        file_path: String,
    ) -> Result<(), ApplicationError> {
        self.mark_frontend_session_saved_inner(
            session_id,
            FrontendSaveRevision::PersistedSnapshot {
                previous_path,
                snapshot,
            },
            file_name,
            Some(file_path),
            |_| (),
        )
    }

    fn mark_frontend_session_saved_inner<T, F>(
        &self,
        session_id: &str,
        save_revision: FrontendSaveRevision<'_>,
        file_name: String,
        file_path: Option<String>,
        project: F,
    ) -> Result<T, ApplicationError>
    where
        F: FnOnce(&DocumentSession) -> T,
    {
        let roots = self.roots();
        let resolved_location = file_path.as_deref().and_then(|path| {
            self.file_repository
                .resolve_registered_path(&roots, PathBuf::from(path).as_path())
        });
        let persisted_fingerprint =
            resolved_location
                .as_ref()
                .and_then(|(root_id, relative_path)| {
                    roots
                        .iter()
                        .find(|root| root.id == *root_id)
                        .and_then(|root| self.file_repository.fingerprint(root, relative_path).ok())
                });
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        match save_revision {
            FrontendSaveRevision::Current => session.document.mark_saved(),
            FrontendSaveRevision::Expected(expected_revision) => {
                ensure_revision(session.document.revision(), expected_revision)?;
                session.document.mark_saved();
            }
            FrontendSaveRevision::PersistedSnapshot {
                previous_path,
                snapshot,
            } => {
                if session.file_path.as_deref() != Some(previous_path) {
                    return Err(ApplicationError::new(
                        ApplicationErrorCode::InvalidState,
                        "document path changed during saving",
                    ));
                }
                session.document.mark_persistence_snapshot_saved(snapshot);
            }
        }
        let (root_id, relative_path) = resolved_location
            .map(|(root_id, relative_path)| (Some(root_id), Some(relative_path)))
            .unwrap_or((None, None));
        session.file_name = ensure_markdown_file_name(&file_name);
        session.file_path = file_path.map(PathBuf::from);
        session.root_id = root_id.clone();
        session.relative_path = relative_path;
        session.externally_visible = root_id.is_some() || session.externally_visible;
        session.persisted_fingerprint = persisted_fingerprint;
        Ok(project(session))
    }

    pub fn detach_window(&self, window_label: &str) {
        let mut state = self.lock_state();
        for session in state.sessions.values_mut() {
            if session.attached_window_label.as_deref() == Some(window_label) {
                session.attached_window_label = None;
            }
        }
    }

    pub fn attach_session(
        &self,
        session_id: &str,
        window_label: String,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        session.attached_window_label = Some(window_label);
        let snapshot = session.snapshot(&self.instance_id);
        state.active_session_id = Some(session_id.to_owned());
        Ok(snapshot)
    }

    pub fn activate_window(&self, window_label: &str) {
        let mut state = self.lock_state();
        state.active_session_id = state
            .sessions
            .values()
            .find(|session| session.attached_window_label.as_deref() == Some(window_label))
            .map(|session| session.id.clone());
    }

    pub fn sessions(&self) -> Vec<DocumentSnapshot> {
        let state = self.lock_state();
        let mut sessions = state
            .sessions
            .values()
            .filter(|session| session.externally_visible)
            .map(|session| session.snapshot(&self.instance_id))
            .collect::<Vec<_>>();
        sessions.sort_by(|left, right| left.session_id.cmp(&right.session_id));
        sessions
    }

    pub fn current_session(&self) -> Option<DocumentSnapshot> {
        let state = self.lock_state();
        state
            .active_session_id
            .as_ref()
            .and_then(|session_id| state.sessions.get(session_id))
            .filter(|session| session.externally_visible)
            .map(|session| session.snapshot(&self.instance_id))
    }

    /// Check one document binding without copying the document or relying on keyboard focus.
    pub fn is_attached_to_window(&self, window_label: &str, session_id: &str) -> bool {
        self.lock_state()
            .sessions
            .get(session_id)
            .is_some_and(|session| session.attached_window_label.as_deref() == Some(window_label))
    }

    /// Returns the session attached to a window, including an unsaved startup document.
    /// The active session wins when multiple sessions remain attached to the same window;
    /// without an active match, an ambiguous window has no single diagnostic snapshot.
    pub fn session_for_window(&self, window_label: &str) -> Option<DocumentSnapshot> {
        let state = self.lock_state();
        if let Some(session) = state
            .active_session_id
            .as_ref()
            .and_then(|session_id| state.sessions.get(session_id))
            .filter(|session| session.attached_window_label.as_deref() == Some(window_label))
        {
            return Some(session.snapshot(&self.instance_id));
        }

        let mut attached = state
            .sessions
            .values()
            .filter(|session| session.attached_window_label.as_deref() == Some(window_label));
        let session = attached.next()?;
        attached
            .next()
            .is_none()
            .then(|| session.snapshot(&self.instance_id))
    }

    pub fn session(&self, session_id: &str) -> Result<DocumentSnapshot, ApplicationError> {
        self.lock_state()
            .sessions
            .get(session_id)
            .filter(|session| session.externally_visible)
            .map(|session| session.snapshot(&self.instance_id))
            .ok_or_else(session_not_found)
    }

    pub fn session_for_ui(&self, session_id: &str) -> Result<DocumentSnapshot, ApplicationError> {
        self.lock_state()
            .sessions
            .get(session_id)
            .map(|session| session.snapshot(&self.instance_id))
            .ok_or_else(session_not_found)
    }

    /// The latest preview revision committed to this session's render cache.
    /// None means no preview has been committed or rendering currently owns the cache.
    pub fn preview_revision(&self, session_id: &str) -> Option<u64> {
        self.lock_state()
            .preview_caches
            .get(session_id)
            .map(PreviewRenderCache::revision)
    }

    /// Returns (client ID, batch ID, applied revision) from the canonical document.
    pub fn last_applied_batch(&self, session_id: &str) -> Option<(String, u64, u64)> {
        self.lock_state()
            .sessions
            .get(session_id)
            .and_then(|session| session.document.last_applied_batch())
            .map(|(client_id, batch_id, revision)| (client_id.to_owned(), batch_id, revision))
    }

    /// Builds a revision-consistent preview without holding the application lock during
    /// Markdown rendering or infrastructure asset resolution.
    pub fn render_session_preview<F>(
        &self,
        session_id: &str,
        expected_revision: u64,
        base_revision: Option<u64>,
        resolve_assets: F,
    ) -> Result<PreviewRenderChange, ApplicationError>
    where
        F: Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
    {
        self.render_session_preview_with_syntax(
            session_id,
            expected_revision,
            base_revision,
            resolve_assets,
            Default::default(),
        )
    }

    pub fn render_session_preview_with_syntax<F>(
        &self,
        session_id: &str,
        expected_revision: u64,
        base_revision: Option<u64>,
        resolve_assets: F,
        syntax: kmark_core::MarkdownSyntax,
    ) -> Result<PreviewRenderChange, ApplicationError>
    where
        F: Fn(Option<&str>, &KmarkModelReference) -> Option<KmarkModelAssetResolution>,
    {
        let (document, file_path, cache, impact) = {
            let mut state = self.lock_state();
            let session = state
                .sessions
                .get(session_id)
                .ok_or_else(session_not_found)?;
            ensure_revision(session.document.revision(), expected_revision)?;
            let document = session.document.clone();
            let file_path = session
                .file_path
                .as_ref()
                .map(|path| path.to_string_lossy().into_owned());
            let impact = state
                .preview_impacts
                .get(session_id)
                .filter(|(revision, _)| *revision == expected_revision)
                .and_then(|(_, impact)| impact.clone());
            let cache = state.preview_caches.remove(session_id);
            (document, file_path, cache, impact)
        };

        let mut patched = None;
        if let (Some(mut cache), Some(base_revision)) = (cache, base_revision) {
            if let Some(patch) = cache.patch_with_cached_assets_and_syntax(
                &document,
                impact.as_ref(),
                file_path.as_deref(),
                syntax,
            ) {
                if patch.base_revision == base_revision {
                    patched = Some((cache, PreviewRenderChange::Patch(patch)));
                }
            }
        }
        let (cache, change) = patched.unwrap_or_else(|| {
            let (cache, preview) = PreviewRenderCache::with_asset_resolver_and_syntax(
                &document,
                file_path.as_deref(),
                resolve_assets,
                syntax,
            );
            (
                cache,
                PreviewRenderChange::Full {
                    revision: expected_revision,
                    preview,
                },
            )
        });

        let mut state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .ok_or_else(session_not_found)?;
        ensure_revision(session.document.revision(), expected_revision)?;
        state.preview_caches.insert(session_id.to_owned(), cache);
        Ok(change)
    }

    pub fn session_has_attached_window(&self, session_id: &str) -> Result<bool, ApplicationError> {
        self.lock_state()
            .sessions
            .get(session_id)
            .map(|session| session.attached_window_label.is_some())
            .ok_or_else(session_not_found)
    }

    pub fn read_file(
        &self,
        root_id: &str,
        relative_path: &str,
    ) -> Result<ReadFileResult, ApplicationError> {
        let root = self.root(root_id)?;
        self.file_repository.read_utf8(&root, relative_path)
    }

    pub fn list_entries(
        &self,
        root_id: &str,
        relative_directory: &str,
        limit: usize,
    ) -> Result<Vec<FileEntry>, ApplicationError> {
        let root = self.root(root_id)?;
        self.file_repository
            .list_entries(&root, relative_directory, limit.min(1_000))
    }

    pub fn search_files(
        &self,
        root_id: &str,
        query: &str,
        limit: usize,
    ) -> Result<Vec<SearchMatch>, ApplicationError> {
        let root = self.root(root_id)?;
        self.file_repository
            .search_utf8(&root, query, limit.min(500))
    }

    pub fn open_session(
        &self,
        root_id: &str,
        relative_path: &str,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let root = self.root(root_id)?;
        let file = self.file_repository.read_utf8(&root, relative_path)?;
        let file_name = PathBuf::from(&file.relative_path)
            .file_name()
            .map(|value| value.to_string_lossy().into_owned())
            .unwrap_or_else(|| "untitled.md".to_owned());
        let document = EditorDocument::open_markdown(&file.content, 1, false);
        let mut state = self.lock_state();
        let session_id = next_id(&self.instance_id, &mut state, "session");
        let session = DocumentSession {
            id: session_id.clone(),
            document,
            file_name,
            file_path: Some(file.absolute_path),
            root_id: Some(root.id),
            relative_path: Some(file.relative_path),
            externally_visible: true,
            attached_window_label: None,
            persisted_fingerprint: Some(file.fingerprint),
            pending_proposal_id: None,
            staged_file_operation: None,
        };
        let snapshot = session.snapshot(&self.instance_id);
        state.sessions.insert(session_id, session);
        Ok(snapshot)
    }

    pub fn create_session_proposal(
        &self,
        session_id: &str,
        input: SessionProposalInput,
    ) -> Result<SessionProposal, ApplicationError> {
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get(session_id)
            .filter(|session| session.externally_visible)
            .ok_or_else(session_not_found)?;
        if session.pending_proposal_id.is_some() {
            return Err(ApplicationError::new(
                ApplicationErrorCode::ProposalPending,
                "document session already has a pending proposal",
            ));
        }
        let expected_revision = proposal_expected_revision(&input);
        ensure_revision(session.document.revision(), expected_revision)?;
        let base_content = session.document.canonical_text();
        let kind = build_proposal_kind(session, input)?;
        let proposed_content = match &kind {
            crate::model::SessionProposalKind::TextEdit { operations } => {
                apply_text_edits(&base_content, operations)?
            }
            _ => base_content.clone(),
        };
        let base_revision = session.document.revision();
        let base_content_hash = stable_content_hash(&base_content);
        let proposal_id = next_id(&self.instance_id, &mut state, "proposal");
        let proposal = SessionProposal {
            id: proposal_id.clone(),
            session_id: session_id.to_owned(),
            base_revision,
            base_content_hash,
            status: ProposalStatus::Pending,
            kind,
            unified_diff: unified_diff(&base_content, &proposed_content),
        };
        state
            .sessions
            .get_mut(session_id)
            .expect("session checked above")
            .pending_proposal_id = Some(proposal_id.clone());
        state
            .session_proposals
            .insert(proposal_id.clone(), proposal.clone());
        drop(state);
        self.event_sink
            .publish(&ApplicationEvent::SessionProposalCreated {
                session_id: session_id.to_owned(),
                proposal_id,
            });
        Ok(proposal)
    }

    pub fn session_proposal(&self, proposal_id: &str) -> Result<SessionProposal, ApplicationError> {
        self.lock_state()
            .session_proposals
            .get(proposal_id)
            .cloned()
            .ok_or_else(proposal_not_found)
    }

    pub fn accept_session_proposal(
        &self,
        proposal_id: &str,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let proposal = self.session_proposal(proposal_id)?;
        if proposal.status != ProposalStatus::Pending {
            return Err(ApplicationError::new(
                ApplicationErrorCode::InvalidState,
                "proposal is not pending",
            ));
        }

        let fingerprint_for_stage = match &proposal.kind {
            crate::model::SessionProposalKind::RenameDocument { .. }
            | crate::model::SessionProposalKind::DeleteDocument => {
                let state = self.lock_state();
                let session = state
                    .sessions
                    .get(&proposal.session_id)
                    .ok_or_else(session_not_found)?;
                if session.document.revision() != proposal.base_revision {
                    drop(state);
                    self.mark_proposal_stale(proposal_id, &proposal.session_id);
                    return Err(ApplicationError::new(
                        ApplicationErrorCode::StaleProposal,
                        "proposal base revision is stale",
                    ));
                }
                let root_id = session.root_id.clone().ok_or_else(|| {
                    ApplicationError::new(
                        ApplicationErrorCode::InvalidState,
                        "saved document root is required",
                    )
                })?;
                let relative_path = session.relative_path.clone().ok_or_else(|| {
                    ApplicationError::new(
                        ApplicationErrorCode::InvalidState,
                        "saved document path is required",
                    )
                })?;
                let expected = session.persisted_fingerprint.clone();
                drop(state);
                let current = self
                    .file_repository
                    .fingerprint(&self.root(&root_id)?, &relative_path)?;
                if expected
                    .as_ref()
                    .is_some_and(|expected| expected != &current)
                {
                    return Err(ApplicationError::new(
                        ApplicationErrorCode::DiskFileChanged,
                        "source file changed after the document was opened",
                    ));
                }
                Some((root_id, relative_path, current))
            }
            _ => None,
        };

        let mut state = self.lock_state();
        let current_revision = state
            .sessions
            .get(&proposal.session_id)
            .ok_or_else(session_not_found)?
            .document
            .revision();
        if current_revision != proposal.base_revision {
            drop(state);
            self.mark_proposal_stale(proposal_id, &proposal.session_id);
            return Err(ApplicationError::new(
                ApplicationErrorCode::StaleProposal,
                "proposal base revision is stale",
            ));
        }
        let session = state
            .sessions
            .get_mut(&proposal.session_id)
            .expect("session checked above");
        if stable_content_hash(&session.document.canonical_text()) != proposal.base_content_hash {
            drop(state);
            self.mark_proposal_stale(proposal_id, &proposal.session_id);
            return Err(ApplicationError::new(
                ApplicationErrorCode::StaleProposal,
                "proposal base content is stale",
            ));
        }

        match &proposal.kind {
            crate::model::SessionProposalKind::TextEdit { operations } => {
                let content = apply_text_edits(&session.document.canonical_text(), operations)?;
                session
                    .document
                    .replace_canonical_text(content, true)
                    .map_err(map_editor_document_error)?;
            }
            crate::model::SessionProposalKind::RenameDocument {
                target_relative_path,
            } => {
                let (root_id, relative_path, fingerprint) = fingerprint_for_stage
                    .clone()
                    .expect("rename fingerprint resolved above");
                session.staged_file_operation = Some(StagedFileOperation {
                    kind: StagedFileOperationKind::Rename {
                        target_relative_path: target_relative_path.clone(),
                    },
                    source_root_id: root_id,
                    source_relative_path: relative_path,
                    source_fingerprint: fingerprint,
                    staged_at_revision: next_revision(session.document.revision())?,
                });
                session
                    .document
                    .touch()
                    .map_err(map_editor_document_error)?;
            }
            crate::model::SessionProposalKind::DeleteDocument => {
                let (root_id, relative_path, fingerprint) = fingerprint_for_stage
                    .clone()
                    .expect("delete fingerprint resolved above");
                session.staged_file_operation = Some(StagedFileOperation {
                    kind: StagedFileOperationKind::Delete,
                    source_root_id: root_id,
                    source_relative_path: relative_path,
                    source_fingerprint: fingerprint,
                    staged_at_revision: next_revision(session.document.revision())?,
                });
                session
                    .document
                    .touch()
                    .map_err(map_editor_document_error)?;
            }
        }
        session.pending_proposal_id = None;
        let snapshot = session.snapshot(&self.instance_id);
        state
            .session_proposals
            .get_mut(proposal_id)
            .expect("proposal checked above")
            .status = ProposalStatus::Accepted;
        drop(state);
        self.event_sink.publish(&ApplicationEvent::SessionChanged {
            session_id: snapshot.session_id.clone(),
            revision: snapshot.revision,
        });
        Ok(snapshot)
    }

    pub fn reject_session_proposal(&self, proposal_id: &str) -> Result<(), ApplicationError> {
        let mut state = self.lock_state();
        let session_id = {
            let proposal = state
                .session_proposals
                .get_mut(proposal_id)
                .ok_or_else(proposal_not_found)?;
            if proposal.status != ProposalStatus::Pending {
                return Err(ApplicationError::new(
                    ApplicationErrorCode::InvalidState,
                    "proposal is not pending",
                ));
            }
            proposal.status = ProposalStatus::Rejected;
            proposal.session_id.clone()
        };
        if let Some(session) = state.sessions.get_mut(&session_id) {
            session.pending_proposal_id = None;
        }
        Ok(())
    }

    pub fn create_document_proposal(
        &self,
        input: CreateDocumentProposalInput,
    ) -> CreateDocumentProposal {
        let mut state = self.lock_state();
        let proposal_id = next_id(&self.instance_id, &mut state, "create-proposal");
        let proposal = CreateDocumentProposal {
            id: proposal_id.clone(),
            suggested_file_name: ensure_markdown_file_name(&input.suggested_file_name),
            content: input.content.clone(),
            status: InstanceProposalStatus::Pending,
            unified_diff: unified_diff("", &input.content),
        };
        state
            .create_proposals
            .insert(proposal_id.clone(), proposal.clone());
        drop(state);
        self.event_sink
            .publish(&ApplicationEvent::InstanceProposalCreated { proposal_id });
        proposal
    }

    pub fn create_document_proposal_by_id(
        &self,
        proposal_id: &str,
    ) -> Result<CreateDocumentProposal, ApplicationError> {
        self.lock_state()
            .create_proposals
            .get(proposal_id)
            .cloned()
            .ok_or_else(proposal_not_found)
    }

    pub fn accept_create_document_proposal(
        &self,
        proposal_id: &str,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let mut state = self.lock_state();
        let proposal = state
            .create_proposals
            .get(proposal_id)
            .cloned()
            .ok_or_else(proposal_not_found)?;
        if proposal.status != InstanceProposalStatus::Pending {
            return Err(ApplicationError::new(
                ApplicationErrorCode::InvalidState,
                "proposal is not pending",
            ));
        }
        let session_id = next_id(&self.instance_id, &mut state, "session");
        let session = DocumentSession {
            id: session_id.clone(),
            document: EditorDocument::open_markdown(&proposal.content, 1, true),
            file_name: proposal.suggested_file_name,
            file_path: None,
            root_id: None,
            relative_path: None,
            externally_visible: true,
            attached_window_label: None,
            persisted_fingerprint: None,
            pending_proposal_id: None,
            staged_file_operation: None,
        };
        let snapshot = session.snapshot(&self.instance_id);
        state.sessions.insert(session_id.clone(), session);
        state
            .create_proposals
            .get_mut(proposal_id)
            .expect("proposal checked above")
            .status = InstanceProposalStatus::Accepted { session_id };
        drop(state);
        self.event_sink.publish(&ApplicationEvent::SessionChanged {
            session_id: snapshot.session_id.clone(),
            revision: snapshot.revision,
        });
        Ok(snapshot)
    }

    pub fn reject_create_document_proposal(
        &self,
        proposal_id: &str,
    ) -> Result<(), ApplicationError> {
        let mut state = self.lock_state();
        let proposal = state
            .create_proposals
            .get_mut(proposal_id)
            .ok_or_else(proposal_not_found)?;
        if proposal.status != InstanceProposalStatus::Pending {
            return Err(ApplicationError::new(
                ApplicationErrorCode::InvalidState,
                "proposal is not pending",
            ));
        }
        proposal.status = InstanceProposalStatus::Rejected;
        Ok(())
    }

    pub fn pending_proposals(&self) -> (Vec<CreateDocumentProposal>, Vec<SessionProposal>) {
        let state = self.lock_state();
        let mut create = state
            .create_proposals
            .values()
            .filter(|proposal| proposal.status == InstanceProposalStatus::Pending)
            .cloned()
            .collect::<Vec<_>>();
        let mut session = state
            .session_proposals
            .values()
            .filter(|proposal| proposal.status == ProposalStatus::Pending)
            .cloned()
            .collect::<Vec<_>>();
        create.sort_by(|left, right| left.id.cmp(&right.id));
        session.sort_by(|left, right| left.id.cmp(&right.id));
        (create, session)
    }

    pub fn commit_staged_file_operation(
        &self,
        session_id: &str,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let (stage, content) = {
            let state = self.lock_state();
            let session = state
                .sessions
                .get(session_id)
                .ok_or_else(session_not_found)?;
            (
                session
                    .staged_file_operation
                    .clone()
                    .ok_or_else(staged_operation_not_found)?,
                session.document.canonical_text(),
            )
        };
        let root = self.root(&stage.source_root_id)?;
        let current = self
            .file_repository
            .fingerprint(&root, &stage.source_relative_path)?;
        if current != stage.source_fingerprint {
            return Err(ApplicationError::new(
                ApplicationErrorCode::DiskFileChanged,
                "source file changed after the operation was staged",
            ));
        }

        let renamed = match &stage.kind {
            StagedFileOperationKind::Rename {
                target_relative_path,
            } => Some(self.file_repository.rename(
                &root,
                &stage.source_relative_path,
                target_relative_path,
            )?),
            StagedFileOperationKind::Delete => {
                self.file_repository
                    .move_to_trash(&root, &stage.source_relative_path)?;
                None
            }
        };
        let was_rename = renamed.is_some();

        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        if session.staged_file_operation.as_ref() != Some(&stage) {
            return Err(ApplicationError::new(
                ApplicationErrorCode::InvalidState,
                "staged file operation changed while committing",
            ));
        }
        match renamed {
            Some(file) => {
                session.file_path = Some(file.absolute_path);
                session.relative_path = Some(file.relative_path.clone());
                session.file_name = PathBuf::from(file.relative_path)
                    .file_name()
                    .map(|value| value.to_string_lossy().into_owned())
                    .unwrap_or_else(|| session.file_name.clone());
                session.persisted_fingerprint = Some(file.fingerprint);
            }
            None => {
                session.file_path = None;
                session.root_id = None;
                session.relative_path = None;
                session.persisted_fingerprint = None;
                session
                    .document
                    .set_dirty_and_touch(!content.is_empty())
                    .map_err(map_editor_document_error)?;
            }
        }
        session.staged_file_operation = None;
        if was_rename {
            session
                .document
                .touch()
                .map_err(map_editor_document_error)?;
        }
        let snapshot = session.snapshot(&self.instance_id);
        drop(state);
        self.event_sink.publish(&ApplicationEvent::SessionChanged {
            session_id: snapshot.session_id.clone(),
            revision: snapshot.revision,
        });
        Ok(snapshot)
    }

    pub fn cancel_staged_file_operation(
        &self,
        session_id: &str,
    ) -> Result<DocumentSnapshot, ApplicationError> {
        let mut state = self.lock_state();
        let session = state
            .sessions
            .get_mut(session_id)
            .ok_or_else(session_not_found)?;
        if session.staged_file_operation.take().is_none() {
            return Err(staged_operation_not_found());
        }
        session
            .document
            .touch()
            .map_err(map_editor_document_error)?;
        let snapshot = session.snapshot(&self.instance_id);
        drop(state);
        self.event_sink.publish(&ApplicationEvent::SessionChanged {
            session_id: snapshot.session_id.clone(),
            revision: snapshot.revision,
        });
        Ok(snapshot)
    }

    fn root(&self, root_id: &str) -> Result<RegisteredRoot, ApplicationError> {
        self.lock_state()
            .roots
            .iter()
            .find(|root| root.id == root_id)
            .cloned()
            .ok_or_else(|| {
                ApplicationError::new(
                    ApplicationErrorCode::RootNotFound,
                    "registered root not found",
                )
            })
    }

    fn mark_proposal_stale(&self, proposal_id: &str, session_id: &str) {
        let mut state = self.lock_state();
        if let Some(proposal) = state.session_proposals.get_mut(proposal_id) {
            proposal.status = ProposalStatus::StaleProposal;
        }
        if let Some(session) = state.sessions.get_mut(session_id) {
            session.pending_proposal_id = None;
        }
    }

    fn lock_state(&self) -> MutexGuard<'_, ApplicationState> {
        self.state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

fn next_id(instance_id: &str, state: &mut ApplicationState, kind: &str) -> String {
    state.next_id = state.next_id.saturating_add(1);
    format!("{instance_id}-{kind}-{}", state.next_id)
}

fn next_revision(revision: u64) -> Result<u64, ApplicationError> {
    revision.checked_add(1).ok_or_else(|| {
        ApplicationError::new(
            ApplicationErrorCode::InvalidState,
            "document revision exhausted",
        )
    })
}

fn ensure_revision(current: u64, expected: u64) -> Result<(), ApplicationError> {
    if current == expected {
        Ok(())
    } else {
        Err(ApplicationError::revision_conflict(current))
    }
}

fn map_editor_document_error(error: EditorDocumentError) -> ApplicationError {
    match error {
        EditorDocumentError::StaleRevision { actual, .. } => {
            ApplicationError::revision_conflict(actual)
        }
        EditorDocumentError::InvalidChangeRange { .. }
        | EditorDocumentError::OverlappingChanges { .. }
        | EditorDocumentError::InvalidUtf16Boundary { .. }
        | EditorDocumentError::NonCanonicalLineEnding { .. }
        | EditorDocumentError::OffsetOverflow => {
            ApplicationError::new(ApplicationErrorCode::InvalidEditRange, error.to_string())
        }
        _ => ApplicationError::new(ApplicationErrorCode::InvalidState, error.to_string()),
    }
}

fn proposal_expected_revision(input: &SessionProposalInput) -> u64 {
    match input {
        SessionProposalInput::TextEdit {
            expected_revision, ..
        }
        | SessionProposalInput::RenameDocument {
            expected_revision, ..
        }
        | SessionProposalInput::DeleteDocument { expected_revision } => *expected_revision,
    }
}

fn build_proposal_kind(
    session: &DocumentSession,
    input: SessionProposalInput,
) -> Result<crate::model::SessionProposalKind, ApplicationError> {
    match input {
        SessionProposalInput::TextEdit { operations, .. } => {
            let _ = apply_text_edits(&session.document.canonical_text(), &operations)?;
            Ok(crate::model::SessionProposalKind::TextEdit { operations })
        }
        SessionProposalInput::RenameDocument {
            target_relative_path,
            ..
        } => {
            if session.root_id.is_none() || session.relative_path.is_none() {
                return Err(ApplicationError::new(
                    ApplicationErrorCode::InvalidState,
                    "saved document is required for rename",
                ));
            }
            Ok(crate::model::SessionProposalKind::RenameDocument {
                target_relative_path,
            })
        }
        SessionProposalInput::DeleteDocument { .. } => {
            if session.root_id.is_none() || session.relative_path.is_none() {
                return Err(ApplicationError::new(
                    ApplicationErrorCode::InvalidState,
                    "saved document is required for delete",
                ));
            }
            Ok(crate::model::SessionProposalKind::DeleteDocument)
        }
    }
}

fn apply_text_edits(content: &str, operations: &[TextEdit]) -> Result<String, ApplicationError> {
    let mut ordered = operations.to_vec();
    ordered.sort_by_key(|operation| (operation.start, operation.end));
    let mut previous_end = 0usize;
    for operation in &ordered {
        if operation.start > operation.end
            || operation.end > content.len()
            || !content.is_char_boundary(operation.start)
            || !content.is_char_boundary(operation.end)
            || operation.start < previous_end
        {
            return Err(ApplicationError::new(
                ApplicationErrorCode::InvalidEditRange,
                "text edit range is invalid or overlaps another range",
            ));
        }
        previous_end = operation.end;
    }
    let mut next = content.to_owned();
    for operation in ordered.iter().rev() {
        let replacement = normalize_editor_text(&operation.text).text;
        next.replace_range(operation.start..operation.end, &replacement);
    }
    Ok(next)
}

fn unified_diff(base: &str, proposed: &str) -> String {
    TextDiff::from_lines(base, proposed)
        .unified_diff()
        .context_radius(3)
        .header("current", "proposed")
        .to_string()
}

fn stable_content_hash(content: &str) -> String {
    // FNV-1a is used only as an in-memory stale-content guard. Disk identity uses SHA-256.
    let mut hash = 0xcbf29ce484222325u64;
    for byte in content.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn session_not_found() -> ApplicationError {
    ApplicationError::new(
        ApplicationErrorCode::SessionNotFound,
        "document session not found",
    )
}

fn proposal_not_found() -> ApplicationError {
    ApplicationError::new(ApplicationErrorCode::ProposalNotFound, "proposal not found")
}

fn staged_operation_not_found() -> ApplicationError {
    ApplicationError::new(
        ApplicationErrorCode::StagedOperationNotFound,
        "staged file operation not found",
    )
}

#[cfg(test)]
mod tests {
    use std::{cell::Cell, path::Path, sync::Arc};

    use kmark_core::{
        EditorMutationBatch, EditorTextChange, EditorTransaction, LineEnding, PreviewRenderChange,
    };

    use crate::{
        ApplicationError, ApplicationErrorCode, CreateDocumentProposalInput,
        DocumentFileRepository, FileEntry, FileFingerprint, ReadFileResult, RegisteredRoot,
        SearchMatch, SessionProposalInput, TextEdit,
    };

    use super::{ApplicationService, NoopApplicationEventSink};

    struct EmptyRepository;

    impl DocumentFileRepository for EmptyRepository {
        fn read_utf8(
            &self,
            _root: &RegisteredRoot,
            _relative_path: &str,
        ) -> Result<ReadFileResult, ApplicationError> {
            Err(ApplicationError::new(
                ApplicationErrorCode::FileNotFound,
                "not found",
            ))
        }

        fn list_entries(
            &self,
            _root: &RegisteredRoot,
            _relative_directory: &str,
            _limit: usize,
        ) -> Result<Vec<FileEntry>, ApplicationError> {
            Ok(Vec::new())
        }

        fn search_utf8(
            &self,
            _root: &RegisteredRoot,
            _query: &str,
            _limit: usize,
        ) -> Result<Vec<SearchMatch>, ApplicationError> {
            Ok(Vec::new())
        }

        fn fingerprint(
            &self,
            _root: &RegisteredRoot,
            _relative_path: &str,
        ) -> Result<FileFingerprint, ApplicationError> {
            Err(ApplicationError::new(
                ApplicationErrorCode::FileNotFound,
                "not found",
            ))
        }

        fn rename(
            &self,
            _root: &RegisteredRoot,
            _source_relative_path: &str,
            _target_relative_path: &str,
        ) -> Result<ReadFileResult, ApplicationError> {
            unreachable!()
        }

        fn move_to_trash(
            &self,
            _root: &RegisteredRoot,
            _relative_path: &str,
        ) -> Result<(), ApplicationError> {
            unreachable!()
        }

        fn resolve_registered_path(
            &self,
            _roots: &[RegisteredRoot],
            _absolute_path: &Path,
        ) -> Option<(String, String)> {
            None
        }
    }

    fn service() -> ApplicationService {
        ApplicationService::new(
            "instance",
            Arc::new(EmptyRepository),
            Arc::new(NoopApplicationEventSink),
        )
    }

    #[test]
    fn preview_session_patches_one_section_without_reresolving_assets() {
        let service = service();
        let source = "# Intro\nfirst\n![](asset.obj)\n<!-- --- -->\n# Section\nbefore\n<!-- --- -->\n# Tail\nlast";
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                source.to_owned(),
                false,
            )
            .unwrap();
        let resolver_calls = Cell::new(0);
        let resolve = |_: Option<&str>, _: &kmark_core::KmarkModelReference| {
            resolver_calls.set(resolver_calls.get() + 1);
            Default::default()
        };
        assert!(matches!(
            service
                .render_session_preview(&session.session_id, 1, None, resolve)
                .unwrap(),
            PreviewRenderChange::Full { .. }
        ));
        assert_eq!(resolver_calls.get(), 1);

        let start = source.find("before").unwrap() as u64;
        service
            .apply_editor_mutation_batch(
                &session.session_id,
                &EditorMutationBatch {
                    client_id: "view".to_owned(),
                    batch_id: 1,
                    expected_revision: 1,
                    transactions: vec![EditorTransaction {
                        before_length_utf16: source.len() as u64,
                        changes: vec![EditorTextChange {
                            from_utf16: start,
                            to_utf16: start + 6,
                            insert: "after".to_owned(),
                        }],
                    }],
                },
            )
            .unwrap();
        let change = service
            .render_session_preview(&session.session_id, 2, Some(1), resolve)
            .unwrap();
        assert!(matches!(
            change,
            PreviewRenderChange::Patch(ref patch) if patch.section_index == 1
        ));
        assert_eq!(resolver_calls.get(), 1);
    }

    #[test]
    fn preview_render_discards_result_when_document_changes_during_asset_resolution() {
        let service = service();
        let source = "# Intro\nfirst\n![](asset.obj)\n<!-- --- -->\n# Tail\nlast";
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                source.to_owned(),
                false,
            )
            .unwrap();
        let edit_at = source.find("first").unwrap() as u64;

        let error = service
            .render_session_preview(&session.session_id, 1, None, |_, _| {
                service
                    .apply_editor_mutation_batch(
                        &session.session_id,
                        &EditorMutationBatch {
                            client_id: "view".to_owned(),
                            batch_id: 1,
                            expected_revision: 1,
                            transactions: vec![EditorTransaction {
                                before_length_utf16: source.len() as u64,
                                changes: vec![EditorTextChange {
                                    from_utf16: edit_at,
                                    to_utf16: edit_at + 5,
                                    insert: "changed".to_owned(),
                                }],
                            }],
                        },
                    )
                    .unwrap();
                Default::default()
            })
            .expect_err("rendered revision must still be current when published");

        assert_eq!(error.code(), ApplicationErrorCode::RevisionConflict);
        assert_eq!(error.current_revision(), Some(2));
        let change = service
            .render_session_preview(&session.session_id, 2, None, |_, _| Default::default())
            .unwrap();
        assert!(matches!(
            change,
            PreviewRenderChange::Full { revision: 2, .. }
        ));
        assert_eq!(
            service.session_for_ui(&session.session_id).unwrap().content,
            source.replacen("first", "changed", 1)
        );
    }

    #[test]
    fn inverse_and_forward_mutations_track_undo_redo_preview_and_saved_state() {
        let service = service();
        let source = "# Intro\nfirst\n<!-- --- -->\n# Tail\nlast";
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                source.to_owned(),
                false,
            )
            .unwrap();
        assert!(matches!(
            service
                .render_session_preview(&session.session_id, 1, None, |_, _| Default::default())
                .unwrap(),
            PreviewRenderChange::Full { revision: 1, .. }
        ));
        assert_eq!(service.preview_revision(&session.session_id), Some(1));
        assert_eq!(service.last_applied_batch(&session.session_id), None);

        let offset = source.find("first").unwrap() as u64;
        for (base_revision, original, replacement, dirty) in [
            (1, "first", "after", true),
            (2, "after", "first", false),
            (3, "first", "after", true),
            (4, "after", "first", true),
            (5, "first", "after", false),
        ] {
            let ack = service
                .apply_editor_mutation_batch(
                    &session.session_id,
                    &EditorMutationBatch {
                        client_id: "view".to_owned(),
                        batch_id: base_revision,
                        expected_revision: base_revision,
                        transactions: vec![EditorTransaction {
                            before_length_utf16: source.len() as u64,
                            changes: vec![EditorTextChange {
                                from_utf16: offset,
                                to_utf16: offset + original.len() as u64,
                                insert: replacement.to_owned(),
                            }],
                        }],
                    },
                )
                .unwrap();
            let revision = base_revision + 1;
            assert_eq!(ack.revision, revision);
            assert_eq!(ack.is_dirty, dirty);
            assert_eq!(
                service.preview_revision(&session.session_id),
                Some(base_revision)
            );
            assert_eq!(
                service.last_applied_batch(&session.session_id),
                Some(("view".to_owned(), base_revision, revision))
            );
            let snapshot = service.session_for_ui(&session.session_id).unwrap();
            assert_eq!(snapshot.revision, revision);
            assert_eq!(snapshot.content, source.replacen("first", replacement, 1));
            assert_eq!(snapshot.is_dirty, dirty);

            let preview = service
                .render_session_preview(
                    &session.session_id,
                    revision,
                    Some(base_revision),
                    |_, _| Default::default(),
                )
                .unwrap();
            assert!(matches!(
                preview,
                PreviewRenderChange::Patch(ref patch)
                    if patch.base_revision == base_revision
                        && patch.revision == revision
                        && patch.section_index == 0
            ));
            assert_eq!(
                service.preview_revision(&session.session_id),
                Some(revision)
            );
            if revision == 4 {
                service
                    .mark_frontend_session_saved_at_revision(
                        &session.session_id,
                        revision,
                        "note.md".to_owned(),
                        None,
                    )
                    .unwrap();
                assert!(
                    !service
                        .session_for_ui(&session.session_id)
                        .unwrap()
                        .is_dirty
                );
            }
        }

        let saved = service.session_for_ui(&session.session_id).unwrap();
        assert_eq!(saved.revision, 6);
        assert_eq!(saved.content, source.replacen("first", "after", 1));
        assert!(!saved.is_dirty);
    }

    #[test]
    fn frontend_mutation_uses_canonical_lf_and_increments_once_per_batch() {
        let service = service();
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                "a🙂\r\n".to_owned(),
                false,
            )
            .expect("register session");
        assert_eq!(session.content, "a🙂\n");
        assert_eq!(session.line_ending, LineEnding::CrLf);

        let ack = service
            .apply_editor_mutation_batch(
                &session.session_id,
                &EditorMutationBatch {
                    client_id: "view".to_owned(),
                    batch_id: 1,
                    expected_revision: 1,
                    transactions: vec![
                        EditorTransaction {
                            before_length_utf16: 4,
                            changes: vec![EditorTextChange {
                                from_utf16: 1,
                                to_utf16: 3,
                                insert: "日本".to_owned(),
                            }],
                        },
                        EditorTransaction {
                            before_length_utf16: 4,
                            changes: vec![EditorTextChange {
                                from_utf16: 3,
                                to_utf16: 3,
                                insert: "!".to_owned(),
                            }],
                        },
                    ],
                },
            )
            .expect("apply mutation batch");

        assert_eq!(ack.revision, 2);
        assert_eq!(
            service
                .session_for_ui(&session.session_id)
                .expect("updated session")
                .content,
            "a日本!\n"
        );
    }

    #[test]
    fn failed_frontend_batch_and_save_marker_preserve_revision_rules() {
        let service = service();
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                "a🙂b".to_owned(),
                false,
            )
            .expect("register session");
        let error = service
            .apply_editor_mutation_batch(
                &session.session_id,
                &EditorMutationBatch {
                    client_id: "view".to_owned(),
                    batch_id: 1,
                    expected_revision: 1,
                    transactions: vec![EditorTransaction {
                        before_length_utf16: 4,
                        changes: vec![EditorTextChange {
                            from_utf16: 2,
                            to_utf16: 2,
                            insert: "x".to_owned(),
                        }],
                    }],
                },
            )
            .expect_err("surrogate midpoint must fail");
        assert_eq!(error.code(), ApplicationErrorCode::InvalidEditRange);
        let unchanged = service
            .session_for_ui(&session.session_id)
            .expect("session");
        assert_eq!(unchanged.revision, 1);
        assert_eq!(unchanged.content, "a🙂b");
        assert!(!unchanged.is_dirty);

        let saved = service
            .mark_frontend_session_saved(&session.session_id, "saved.md".to_owned(), None)
            .expect("mark saved");
        assert_eq!(saved.revision, 1);
        assert!(!saved.is_dirty);
        assert_eq!(saved.file_name, "saved.md");
    }

    #[test]
    fn persistence_snapshot_and_save_marker_reject_stale_revision() {
        let service = service();
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "note.md".to_owned(),
                None,
                "a\r\nb\r\n".to_owned(),
                false,
            )
            .expect("register session");
        let snapshot = service
            .editor_document_persistence_snapshot(&session.session_id, 1)
            .expect("persistence snapshot");
        let mut persisted = Vec::new();
        snapshot.write_to(&mut persisted).expect("stream snapshot");
        assert_eq!(String::from_utf8(persisted).unwrap(), "a\r\nb\r\n");

        service
            .apply_editor_mutation_batch(
                &session.session_id,
                &EditorMutationBatch {
                    client_id: "view".to_owned(),
                    batch_id: 1,
                    expected_revision: 1,
                    transactions: vec![EditorTransaction {
                        before_length_utf16: 4,
                        changes: vec![EditorTextChange {
                            from_utf16: 0,
                            to_utf16: 0,
                            insert: "x".to_owned(),
                        }],
                    }],
                },
            )
            .expect("apply concurrent mutation");

        service
            .mark_frontend_session_saved_at_revision(
                &session.session_id,
                1,
                "saved.md".to_owned(),
                None,
            )
            .expect_err("stale save marker must fail");
        let current = service
            .session_for_ui(&session.session_id)
            .expect("current session");
        assert_eq!(current.revision, 2);
        assert!(current.is_dirty);
        assert_eq!(current.file_name, "note.md");
    }

    #[test]
    fn memo_save_keeps_a_concurrent_edit_dirty_and_moves_the_session_to_the_saved_path() {
        let service = service();
        let session = service
            .register_frontend_session(
                "main".to_owned(),
                "memo.md".to_owned(),
                Some("memo.md".to_owned()),
                "# heading".to_owned(),
                true,
            )
            .unwrap();
        let (old_path, saved_snapshot) = service
            .frontend_file_persistence_snapshot(&session.session_id, 1)
            .unwrap();
        service
            .apply_editor_mutation_batch(
                &session.session_id,
                &EditorMutationBatch {
                    client_id: "view".to_owned(),
                    batch_id: 1,
                    expected_revision: 1,
                    transactions: vec![EditorTransaction {
                        before_length_utf16: 9,
                        changes: vec![EditorTextChange {
                            from_utf16: 9,
                            to_utf16: 9,
                            insert: "!".to_owned(),
                        }],
                    }],
                },
            )
            .unwrap();

        service
            .mark_frontend_file_snapshot_persisted(
                &session.session_id,
                &old_path,
                &saved_snapshot,
                "memo_heading.md".to_owned(),
                "memo_heading.md".to_owned(),
            )
            .unwrap();
        let current = service.session_for_ui(&session.session_id).unwrap();
        assert_eq!(current.file_path.as_deref(), Some("memo_heading.md"));
        assert_eq!(current.file_name, "memo_heading.md");
        assert_eq!(current.content, "# heading!");
        assert_eq!(current.revision, 2);
        assert!(current.is_dirty);
    }

    #[test]
    fn rejects_accept_when_session_revision_changed_after_proposal() {
        let service = service();
        let session = service
            .accept_create_document_proposal(
                &service
                    .create_document_proposal(CreateDocumentProposalInput {
                        suggested_file_name: "note.md".to_owned(),
                        content: "alpha".to_owned(),
                    })
                    .id,
            )
            .expect("create visible session");
        let proposal = service
            .create_session_proposal(
                &session.session_id,
                SessionProposalInput::TextEdit {
                    expected_revision: session.revision,
                    operations: vec![TextEdit {
                        start: 0,
                        end: 5,
                        text: "beta".to_owned(),
                    }],
                },
            )
            .expect("create proposal");
        service
            .sync_frontend_session(
                &session.session_id,
                session.revision,
                "note.md".to_owned(),
                None,
                "local edit".to_owned(),
                true,
            )
            .expect("edit session");

        let error = service
            .accept_session_proposal(&proposal.id)
            .expect_err("stale proposal must fail");

        assert_eq!(error.code(), ApplicationErrorCode::StaleProposal);
        assert_eq!(
            service
                .session_proposal(&proposal.id)
                .expect("proposal")
                .status
                .as_str(),
            "stale_proposal"
        );
        assert_eq!(
            service
                .session(&session.session_id)
                .expect("session")
                .content,
            "local edit"
        );
    }

    #[test]
    fn create_proposal_accepts_into_dirty_untitled_session_without_disk_path() {
        let service = service();
        let proposal = service.create_document_proposal(CreateDocumentProposalInput {
            suggested_file_name: "created".to_owned(),
            content: "# Created".to_owned(),
        });

        let session = service
            .accept_create_document_proposal(&proposal.id)
            .expect("accept create proposal");

        assert_eq!(session.file_name, "created.md");
        assert_eq!(session.file_path, None);
        assert!(session.is_dirty);
        assert_eq!(session.content, "# Created");
    }

    #[test]
    fn tracks_whether_a_session_has_an_attached_window() {
        let service = service();
        let session = service
            .accept_create_document_proposal(
                &service
                    .create_document_proposal(CreateDocumentProposalInput {
                        suggested_file_name: "note.md".to_owned(),
                        content: String::new(),
                    })
                    .id,
            )
            .expect("accept create proposal");

        assert!(!service
            .session_has_attached_window(&session.session_id)
            .expect("query unattached session"));

        service
            .attach_session(&session.session_id, "editor-window".to_owned())
            .expect("attach window");
        assert!(service
            .session_has_attached_window(&session.session_id)
            .expect("query attached session"));

        service.detach_window("editor-window");
        assert!(!service
            .session_has_attached_window(&session.session_id)
            .expect("query detached session"));
    }

    #[test]
    fn portable_export_uses_the_calling_windows_exact_unsaved_revision() {
        let service = service();
        let draft = service
            .register_frontend_session(
                "main".into(),
                "draft.md".into(),
                None,
                "未保存\r\n本文".into(),
                true,
            )
            .unwrap();
        let export =
            |window, revision| service.portable_document_text(window, &draft.session_id, revision);
        assert_eq!(export("main", draft.revision).unwrap(), "未保存\n本文");
        assert!(export("other", draft.revision).is_err());
        assert!(export("main", draft.revision - 1).is_err());
        assert!(service.session_for_window("main").unwrap().is_dirty);
    }

    #[test]
    fn template_capture_is_bound_to_window_session_and_revision() {
        let service = service();
        let opened = service
            .register_frontend_session("main".into(), "first.md".into(), None, "A".into(), true)
            .unwrap();
        service
            .register_frontend_session("main".into(), "second.md".into(), None, "B".into(), true)
            .unwrap();
        let snapshot =
            |label, rev| service.template_document_snapshot(label, &opened.session_id, rev);
        assert_eq!(snapshot("main", opened.revision).unwrap().content, "A");
        assert!(snapshot("main", opened.revision + 1).is_err());
        assert!(snapshot("other", opened.revision).is_err());
    }

    #[test]
    fn window_session_includes_unsaved_startup_document() {
        let service = service();
        let startup = service
            .register_frontend_session(
                "main".to_owned(),
                "untitled.md".to_owned(),
                None,
                "draft".to_owned(),
                true,
            )
            .unwrap();
        assert!(service.current_session().is_none());
        assert_eq!(
            service.session_for_window("main").unwrap().session_id,
            startup.session_id
        );
        assert!(service.session_for_window("other").is_none());

        let newer = service
            .register_frontend_session(
                "main".to_owned(),
                "second.md".to_owned(),
                None,
                "new draft".to_owned(),
                false,
            )
            .unwrap();
        assert_eq!(
            service.session_for_window("main").unwrap().session_id,
            newer.session_id
        );
        service.activate_window("other");
        assert!(service.session_for_window("main").is_none());
        assert!(service.is_attached_to_window("main", &newer.session_id));
        assert!(!service.is_attached_to_window("other", &newer.session_id));
        assert!(!service.is_attached_to_window("main", "unknown"));
        service
            .attach_session(&startup.session_id, "main".to_owned())
            .unwrap();
        assert_eq!(
            service.session_for_window("main").unwrap().session_id,
            startup.session_id
        );
        service.detach_window("main");
        assert!(service.session_for_window("main").is_none());
        assert!(!service.is_attached_to_window("main", &newer.session_id));
    }

    #[test]
    fn rejects_overlapping_and_non_utf8_boundary_edits() {
        let service = service();
        let session = service
            .accept_create_document_proposal(
                &service
                    .create_document_proposal(CreateDocumentProposalInput {
                        suggested_file_name: "note.md".to_owned(),
                        content: "あいう".to_owned(),
                    })
                    .id,
            )
            .expect("create visible session");

        let error = service
            .create_session_proposal(
                &session.session_id,
                SessionProposalInput::TextEdit {
                    expected_revision: session.revision,
                    operations: vec![TextEdit {
                        start: 1,
                        end: 3,
                        text: String::new(),
                    }],
                },
            )
            .expect_err("non-boundary edit must fail");

        assert_eq!(error.code(), ApplicationErrorCode::InvalidEditRange);
    }
}
