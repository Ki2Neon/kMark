//! Scoped presentation messages. An editor sends only finished physical sheets.
//! The projection window receives a single sheet and no private presenter state.
use crate::{
    presentation::{PresentationLineChangePayload, PresenterHighlightPayload},
    presenter_preferences::PresenterHighlightSettingsPayload,
    RenderedPagePayload,
};
use serde::{Deserialize, Serialize};

pub use crate::presenter_media::PresenterMediaPayload;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub struct PresenterSheetPayload {
    pub page: RenderedPagePayload,
    pub page_number_text: Option<String>,
    pub toc_page_number_text: String,
    pub anchor: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(feature = "bindings", derive(ts_rs::TS), ts(export))]
pub enum PresenterMessagePayload {
    PresenterReady,
    PresenterClosed,
    Deck {
        title: String,
        revision: u64,
        generation: u64,
        base: u64,
        count: usize,
        changed: Vec<(usize, PresenterSheetPayload)>,
        // Private to the deck. Never part of the shared physical sheet.
        comments: Vec<Vec<String>>,
        fade: u32,
        browser_fade: u32,
    },
    Shifts {
        revision: u64,
        changes: Vec<PresentationLineChangePayload>,
    },
    DeckError {
        message: String,
    },
    AudienceReady,
    AudienceClosed,
    Slide {
        generation: u64,
        index: usize,
        count: usize,
        sheet: Box<PresenterSheetPayload>,
        fade: u32,
        browser_fade: u32,
        url: Option<String>,
        highlight: Option<PresenterHighlightPayload>,
        settings: PresenterHighlightSettingsPayload,
    },
    Highlight {
        generation: u64,
        index: usize,
        highlight: Option<PresenterHighlightPayload>,
        settings: PresenterHighlightSettingsPayload,
    },
    SlideReady {
        generation: u64,
        index: usize,
    },
    Navigate {
        key: String,
    },
    Link {
        url: Option<String>,
    },
    CloseLink,
    MediaError {
        message: String,
    },
}
