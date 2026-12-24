//! Validation used before a toolbar edit. Reuse the rendering parsers so the
//! toolbar cannot insert a field that the renderer will later discard.
use super::*;
use crate::kmark_param_schema::KmarkParamSpec;

/// Numeric CSS color functions. Accept either comma-separated components or
/// spaces with optional / alpha. Expressions and nested functions are excluded.
pub(crate) fn valid_color_function(value: &str) -> bool {
    fn numeric(token: &str) -> bool {
        !token.ends_with('.')
            && token.chars().all(|c| c.is_ascii_digit() || c == '.')
            && token.parse::<f64>().is_ok_and(f64::is_finite)
    }
    fn channel(token: &str) -> bool {
        numeric(token.strip_suffix('%').unwrap_or(token))
    }
    let Some((name, body)) = value.strip_suffix(')').and_then(|v| v.split_once('(')) else {
        return false;
    };
    if !matches!(name, "rgb" | "rgba") {
        return false;
    }
    let legacy = body.contains(',');
    let (a, b, c, alpha) = if legacy {
        let mut parts = body.split(',').map(str::trim);
        let (Some(a), Some(b), Some(c)) = (parts.next(), parts.next(), parts.next()) else {
            return false;
        };
        let alpha = parts.next();
        if parts.next().is_some() {
            return false;
        }
        (a, b, c, alpha)
    } else {
        let (channels, alpha) = body
            .split_once('/')
            .map_or((body, None), |(rgb, a)| (rgb, Some(a.trim())));
        let mut parts = channels.split_ascii_whitespace();
        let (Some(a), Some(b), Some(c)) = (parts.next(), parts.next(), parts.next()) else {
            return false;
        };
        if parts.next().is_some() {
            return false;
        }
        (a, b, c, alpha)
    };
    if alpha.is_some_and(|token| !channel(token)) {
        return false;
    }
    (!legacy || [b, c].iter().all(|v| v.ends_with('%') == a.ends_with('%')))
        && [a, b, c].iter().all(|v| channel(v))
}

pub(crate) fn accepts_kmark_value(spec: &KmarkParamSpec, raw: &str) -> bool {
    let value = raw.trim();
    if value.is_empty() {
        return spec.rule == "optionalText";
    }
    match spec.rule {
        "integer" | "number" | "numberOrAuto" => {
            if spec.rule == "numberOrAuto" && value == "auto" {
                return true;
            }
            if spec.rule == "integer" && value.parse::<u32>().is_err() {
                return false;
            }
            let Ok(number) = value.parse::<f64>() else {
                return false;
            };
            let (min, max, exclusive) = spec.numeric_range();
            number.is_finite()
                && min.is_none_or(|bound| number > bound || (!exclusive && number == bound))
                && max.is_none_or(|bound| number <= bound)
                && (spec.name != "3d_convert_scale" || number as f32 > 0.)
        }
        "enum" => spec.values.contains(&value),
        "enumIgnoreCase" => spec.values.iter().any(|v| v.eq_ignore_ascii_case(value)),
        "boolean" => parse_kmark_bool_value(value).is_some(),
        "vector3" => parse_kmark_model_vector_value(value).is_some(),
        "marginSide" => parse_css_length_value(value, true).is_some(),
        "angle" => parse_kmark_rotate_value(value).is_some(),
        "font" => parse_kmark_font_family_value(value).is_some(),
        "lineHeight" => parse_kmark_line_height_value(value).is_some(),
        "path" => parse_kmark_video_poster_value(value).is_some(),
        "time" => parse_kmark_video_poster_time_value(value).is_some(),
        "identifier" => normalize_kmark_preset_name(value).is_some(),
        "theme" => parse_kmark_mermaid_theme_value(value).is_some(),
        "ruby" => parse_kmark_ruby_value(value).is_some(),
        "color" if spec.name == "mermaid_background" => {
            parse_kmark_mermaid_background_value(value).is_some()
        }
        "color" => parse_kmark_color_value(value).is_some(),
        "physicalLength" => parse_css_physical_length_value(value).is_some(),
        "ratio" => crate::kmark_ratio::Ratio::parse(value).is_some(),
        "size" => parse_kmark_size_value(value).is_some(),
        "length" => parse_css_length_value(value, false).is_some(),
        "margin" => parse_kmark_margin_value(value).is_some(),
        "padding" => parse_kmark_padding_value(value).is_some(),
        "tablePadding" => parse_kmark_table_cell_padding_value(value).is_some(),
        "shadow" => parse_kmark_shadow_value(value).is_some(),
        "optionalText" | "string" => true,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use crate::kmark_param_schema::{is_valid_kmark_value, KMARK_PARAM_SPECS};
    use crate::render_markdown_preview::{
        parse_kmark_param_bundle_parts, split_kmark_param_pairs, trim_kmark_quotes,
        KmarkParamBundle,
    };

    #[test]
    fn every_public_example_has_an_effect_in_the_real_directive_parser() {
        for spec in KMARK_PARAM_SPECS {
            for example in spec.examples {
                let mut matched = false;
                for source in example.split("<!--").skip(1) {
                    let (comment, _) = source.split_once("-->").expect("valid example comment");
                    let comment = comment.trim();
                    let Some(body) = comment
                        .strip_prefix("kmark")
                        .or_else(|| comment.strip_prefix('k'))
                    else {
                        continue;
                    };
                    for (name, value) in
                        split_kmark_param_pairs(body.trim().trim_start_matches('{'))
                    {
                        if spec.name != name {
                            continue;
                        }
                        matched = true;
                        assert!(
                            is_valid_kmark_value(&name, trim_kmark_quotes(&value)),
                            "{name}:{value}"
                        );
                        let (definition, bundle) =
                            parse_kmark_param_bundle_parts(&format!("{name}:{value}"));
                        assert!(
                            definition.is_some() || bundle != KmarkParamBundle::default(),
                            "renderer ignores {name}:{value}"
                        );
                    }
                }
                assert!(matched, "missing {} in {example}", spec.name);
            }
        }
    }
}
