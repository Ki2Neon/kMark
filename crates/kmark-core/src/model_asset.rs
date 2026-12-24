//! Resolve a model only after the renderer has bound Markdown and kMark scopes.
//! The platform adapter receives the same effective parameters used by the viewer.
use super::{model_destination_extension, KmarkModelAssetResolution, KmarkModelParams};
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KmarkModelUpAxis {
    X,
    Y,
    Z,
    NegativeX,
    NegativeY,
    NegativeZ,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct KmarkModelConvertOptions {
    pub scale: f32,
    pub up: KmarkModelUpAxis,
    pub center: bool,
}

impl Default for KmarkModelConvertOptions {
    fn default() -> Self {
        Self {
            scale: 1.0,
            up: KmarkModelUpAxis::Z,
            center: true,
        }
    }
}

/// Only emitted for rendered, convertible models. GLB and disabled conversions
/// never reach the filesystem adapter. Non-mesh formats ignore mesh transforms.
#[derive(Debug, Clone, PartialEq)]
pub struct KmarkModelReference {
    pub destination: String,
    pub force: bool,
    pub options: KmarkModelConvertOptions,
}

impl KmarkModelReference {
    /// Portable HTML packages the original model using the viewer's resolved
    /// conversion attributes. Use the preview parser for those values as well.
    pub fn from_conversion_parameters(destination: &str, body: &str) -> Option<Self> {
        let model = super::parse_kmark_param_bundle(body).params.model;
        if model.convert.as_deref() == Some("never")
            && !super::is_glb_model_destination_url(destination)
        {
            return None;
        }
        Some(Self::new(destination, &model))
    }

    pub(super) fn new(destination: &str, params: &KmarkModelParams) -> Self {
        let mut options = KmarkModelConvertOptions::default();
        if matches!(
            model_destination_extension(destination),
            Some("obj" | "stl")
        ) {
            options.scale = params
                .convert_scale
                .as_deref()
                .and_then(|s| s.parse().ok())
                .unwrap_or(1.0);
            options.up = match params.convert_up.as_deref() {
                Some("x") => KmarkModelUpAxis::X,
                Some("y") => KmarkModelUpAxis::Y,
                Some("-x") => KmarkModelUpAxis::NegativeX,
                Some("-y") => KmarkModelUpAxis::NegativeY,
                Some("-z") => KmarkModelUpAxis::NegativeZ,
                _ => KmarkModelUpAxis::Z,
            };
            options.center = params.convert_center.unwrap_or(true);
        }
        Self {
            destination: destination.trim().to_owned(),
            force: params.convert.as_deref() == Some("force") || params.convert_force == Some(true),
            options,
        }
    }

    /// Preserve plain destination keys for callers supplying default assets.
    fn key(&self) -> String {
        if self.options == KmarkModelConvertOptions::default() && !self.force {
            return self.destination.clone();
        }
        format!(
            "{}\0{}:{:?}:{}:{}",
            self.destination,
            self.options.scale.to_bits(),
            self.options.up,
            self.options.center,
            self.force,
        )
    }
}

pub(super) trait ModelAssets {
    fn resolve(&self, reference: &KmarkModelReference) -> Option<KmarkModelAssetResolution>;
}

type Resolutions = HashMap<String, KmarkModelAssetResolution>;

impl ModelAssets for Resolutions {
    fn resolve(&self, reference: &KmarkModelReference) -> Option<KmarkModelAssetResolution> {
        self.get(&reference.key()).cloned()
    }
}

/// An edit can reveal a model on an unchanged line. Never publish a partial
/// page until all of its effective model references have a cached resolution.
pub(super) struct CachedModels<'a> {
    assets: &'a Resolutions,
    missed: Cell<bool>,
}

impl<'a> CachedModels<'a> {
    pub(super) fn new(assets: &'a Resolutions) -> Self {
        Self {
            assets,
            missed: Cell::new(false),
        }
    }

    pub(super) fn missed(&self) -> bool {
        self.missed.get()
    }
}

impl ModelAssets for CachedModels<'_> {
    fn resolve(&self, reference: &KmarkModelReference) -> Option<KmarkModelAssetResolution> {
        let asset = self.assets.resolve(reference);
        if asset.is_none() {
            self.missed.set(true);
        }
        asset
    }
}

/// Per-render memoization. External work never runs while the cache is borrowed.
pub(super) struct ModelResolver<F> {
    resolver: F,
    cache: RefCell<Resolutions>,
}

impl<F: Fn(&KmarkModelReference) -> Option<KmarkModelAssetResolution>> ModelResolver<F> {
    pub(super) fn new(resolver: F) -> Self {
        Self {
            resolver,
            cache: RefCell::new(HashMap::new()),
        }
    }

    pub(super) fn into_cache(self) -> Resolutions {
        self.cache.into_inner()
    }
}

impl<F: Fn(&KmarkModelReference) -> Option<KmarkModelAssetResolution>> ModelAssets
    for ModelResolver<F>
{
    fn resolve(&self, reference: &KmarkModelReference) -> Option<KmarkModelAssetResolution> {
        let key = reference.key();
        if let Some(resolution) = self.cache.borrow().get(&key) {
            return Some(resolution.clone());
        }
        let resolution = (self.resolver)(reference)?;
        self.cache.borrow_mut().insert(key, resolution.clone());
        Some(resolution)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::render_markdown_preview_with_model_resolver;

    #[test]
    fn portable_model_parameters_follow_effective_preview_rules() {
        let decode = KmarkModelReference::from_conversion_parameters;
        assert!(decode("part.stl", "3d_convert:never 3d_convert_force:true").is_none());
        assert!(decode("part.glb", "3d_convert:never").is_some());
        let reference = decode("part.obj", "3d(convert:force(up:y center:false scale:2))").unwrap();
        assert!(reference.force);
        assert_eq!(reference.options.scale, 2.0);
        assert_eq!(reference.options.up, KmarkModelUpAxis::Y);
        assert!(!reference.options.center);
    }

    #[test]
    fn newly_visible_model_requires_resolution_before_a_preview_patch() {
        use crate::{
            EditorDocument, EditorMutationBatch, EditorTextChange, EditorTransaction,
            PreviewRenderCache,
        };

        // A normal paragraph followed by four spaces turns an indented code
        // block into paragraph continuation, with no change to the model line.
        let source = "\n    ![](mesh.obj)\n<!-- --- -->\nTail";
        let mut doc = EditorDocument::from_external_text(source, 1, false);
        let (mut cache, _) = PreviewRenderCache::with_asset_resolver(&doc, None, |_, _| {
            panic!("code sample must not be resolved")
        });
        let mutation = EditorMutationBatch {
            client_id: "preview-revealed-model".into(),
            batch_id: 1,
            expected_revision: 1,
            transactions: vec![EditorTransaction {
                before_length_utf16: source.len() as u64,
                changes: vec![EditorTextChange {
                    from_utf16: 0,
                    to_utf16: 0,
                    insert: "body".into(),
                }],
            }],
        };
        let impact = doc.single_change_impact(&mutation);
        doc.apply_mutation_batch(&mutation).unwrap();
        assert!(crate::render_markdown_preview(&doc.canonical_text())
            .html
            .contains("kmark-model-viewer"));
        assert!(cache
            .patch_with_cached_assets(&doc, impact.as_ref(), None)
            .is_none());
    }

    #[test]
    fn single_media_directive_binds_only_the_target_not_its_neighbors() {
        for prefix in ["", "- ", "1. ", "> "] {
            let source = format!(
                "<!-- k {{ 3d_fov:48 -->\n<!-- k 3d_fov:31 3d_convert:never -->\n\
                 {prefix}![](first.obj)\n{prefix}![](second.obj)\n<!-- }} -->"
            );
            let refs = RefCell::new(Vec::new());
            let rendered = render_markdown_preview_with_model_resolver(&source, None, |_, r| {
                refs.borrow_mut().push(r.destination.clone());
                None
            });
            assert_eq!(refs.into_inner(), ["second.obj"], "{}", rendered.html);
            let rendered = crate::render_markdown_preview(&source.replace(".obj", ".glb"));
            for fov in [31, 48] {
                assert_eq!(
                    rendered
                        .html
                        .matches(&format!("data-kmark-model-fov=\"{fov}\""))
                        .count(),
                    1,
                    "{}",
                    rendered.html
                );
            }
            let source = format!(
                "<!-- k 3d_fov:31 -->\n{prefix}![](first.glb)\n\
                 <!-- k 3d_fov:48 -->\n{prefix}![](second.glb)\n{prefix}![](third.glb)"
            );
            let html = crate::render_markdown_preview(&source).html;
            if matches!(prefix, "- " | "1. ") {
                assert!(
                    !html.contains("<p "),
                    "direct media edits must keep lists tight: {html}"
                );
            }
            assert_eq!(
                html.matches("data-kmark-model-fov=\"48\"").count(),
                1,
                "{html}"
            );
            assert_eq!(
                html.matches("data-kmark-model-fov=\"31\"").count(),
                1,
                "{html}"
            );
        }
        let rendered = crate::render_markdown_preview(
            "<!-- k width:122 -->\n![](first.png)\n![](second.png)\n\n\
             <!-- k width:122 -->\nbody\n![](third.png)",
        );
        let widths: Vec<_> = rendered
            .html
            .split("<img ")
            .skip(1)
            .map(|image| image.split_once('>').unwrap().0.contains("width:122px"))
            .collect();
        assert_eq!(widths, [false, false, false], "{}", rendered.html);
        assert_eq!(
            rendered
                .html
                .matches("class=\"kmark-block\" style=\"width:122px;")
                .count(),
            2
        );
    }

    #[test]
    fn only_effective_conversions_reach_the_adapter() {
        let refs = RefCell::new(Vec::new());
        let rendered = render_markdown_preview_with_model_resolver(
            "```md\n![](code.stl)\n```\n\n![](direct.glb)\n\n\
             <!-- k { 3d_convert:never -->\n![](disabled.obj)\n<!-- } -->\n\n\
             <!-- k define:small 3d_convert_scale:0.5 -->\n\n\
             <!-- k use:small -->\n<!-- k 3d_convert_up:y -->\n![](a.obj)\n\n\
             <!-- k 3d_convert:never -->\n\n![](a.obj)\n\n![](a.obj)",
            None,
            |_, reference| {
                refs.borrow_mut().push(reference.clone());
                Some(KmarkModelAssetResolution {
                    display_destination_url: Some(format!("{}.glb", reference.options.scale)),
                    error: None,
                })
            },
        );
        let references = refs.into_inner();
        assert_eq!(references.len(), 2, "{references:?}");
        assert!(references.iter().all(|r| r.destination == "a.obj"));
        assert_eq!(references[0].options.scale, 0.5);
        assert_eq!(references[0].options.up, KmarkModelUpAxis::Y);
        assert_eq!(references[1].options, KmarkModelConvertOptions::default());
        assert!(rendered
            .html
            .contains("data-kmark-model-display-src=\"0.5.glb\""));
        assert_eq!(
            rendered
                .html
                .matches("data-kmark-model-display-src=\"1.glb\"")
                .count(),
            2
        );
    }
}
