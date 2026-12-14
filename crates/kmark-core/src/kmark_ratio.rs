//! The layout and table adapters share one grammar and one physical unit scale.

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Ratio(Vec<Track>);

#[derive(Clone, Debug, PartialEq)]
enum Track {
    Weight(u32),
    Length { css: String, px: f64 },
}

// Construction is private and rejects every non-finite length, including NaN.
impl Eq for Track {}

// CSS absolute lengths use 96 pixels per inch independently of display DPI.
const UNITS: [(&str, f64); 6] = [
    ("px", 1.),
    ("pt", 96. / 72.),
    ("pc", 16.),
    ("mm", 96. / 25.4),
    ("cm", 96. / 2.54),
    ("in", 96.),
];

impl Track {
    fn parse(raw: &str) -> Option<Self> {
        let raw = raw.trim();
        if raw.bytes().all(|b| b.is_ascii_digit()) {
            let weight = raw.parse::<u32>().ok()?;
            return (weight > 0).then_some(Self::Weight(weight));
        }
        let &(unit, factor) = UNITS.iter().find(|(unit, _)| raw.ends_with(unit))?;
        let number = raw.strip_suffix(unit)?;
        // Reject exponent notation, signs and whitespace even if f64 accepts them.
        if number.ends_with('.') || !number.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
            return None;
        }
        let value = number.parse::<f64>().ok()?;
        let px = value * factor;
        (px > 0. && px.is_finite()).then(|| Self::Length {
            css: format!("{value}{unit}"),
            px,
        })
    }

    fn canonical(&self) -> String {
        match self {
            Self::Weight(weight) => weight.to_string(),
            Self::Length { css, .. } => css.clone(),
        }
    }
}

impl Ratio {
    pub(crate) fn parse(raw: &str) -> Option<Self> {
        // Legacy documents use commas. One list must use a single separator.
        let separator = if raw.contains(':') { ':' } else { ',' };
        let tracks = raw
            .split(separator)
            .map(Track::parse)
            .collect::<Option<Vec<_>>>()?;
        let ratio = Self(tracks);
        ratio.static_px().is_finite().then_some(ratio)
    }

    pub(crate) fn len(&self) -> usize {
        self.0.len()
    }

    pub(crate) fn canonical(&self) -> String {
        self.0
            .iter()
            .map(Track::canonical)
            .collect::<Vec<_>>()
            .join(":")
    }

    pub(crate) fn grid_template(&self) -> String {
        self.0
            .iter()
            .map(|track| match track {
                Track::Weight(n) => format!("minmax(0,{n}fr)"),
                Track::Length { css, .. } => format!("calc({css} * var(--kmark-ratio-shrink,1))"),
            })
            .collect::<Vec<_>>()
            .join(" ")
    }

    pub(crate) fn static_px(&self) -> f64 {
        self.0
            .iter()
            .map(|track| match track {
                Track::Weight(_) => 0.,
                Track::Length { px, .. } => *px,
            })
            .sum()
    }

    pub(crate) fn fixed_sum(&self) -> Option<String> {
        self.0
            .iter()
            .all(|t| matches!(t, Track::Length { .. }))
            .then(|| format!("{}px", self.static_px()))
    }

    pub(crate) fn column_widths(&self) -> Vec<String> {
        let total: f64 = self
            .0
            .iter()
            .map(|t| match t {
                Track::Weight(n) => f64::from(*n),
                Track::Length { .. } => 0.,
            })
            .sum();
        self.0
            .iter()
            .map(|track| match track {
                Track::Weight(n) => format!("{}%", 100. * f64::from(*n) / total),
                Track::Length { css, .. } => css.clone(),
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::Ratio;

    #[test]
    fn fixed_and_weighted_tracks() {
        let ratio = Ratio::parse(" 080px: 01:3 ").unwrap();
        assert_eq!(ratio.len(), 3);
        assert_eq!(ratio.canonical(), "80px:1:3");
        assert_eq!(Ratio::parse("080px, 01,3"), Some(ratio.clone()));
        assert_eq!(ratio.static_px(), 80.);
        assert_eq!(ratio.fixed_sum(), None);
        assert_eq!(ratio.column_widths(), ["80px", "25%", "75%"]);
        assert_eq!(
            ratio.grid_template(),
            "calc(80px * var(--kmark-ratio-shrink,1)) minmax(0,1fr) minmax(0,3fr)"
        );
        let absolute = Ratio::parse(".5in,12.7mm,1.27cm,36pt,3pc,48px").unwrap();
        assert_eq!(absolute.fixed_sum().as_deref(), Some("288px"));
        assert_eq!(Ratio::parse("1,1").unwrap().column_widths(), ["50%", "50%"]);
    }

    #[test]
    fn invalid_tracks_reject_the_entire_ratio() {
        for raw in [
            "",
            "0",
            "1,0px",
            "-1",
            "+2",
            "1,1.5",
            "2 px",
            "1.pt",
            "1,,3",
            "1::3",
            "1:2,3",
            "1,2:3",
            ":2",
            "2:",
            ",1",
            "1,",
            "2mm 2mm",
            "1e2px",
            "2em",
            "25%",
            "4294967296",
            "NaN",
            "calc(20px)",
        ] {
            assert!(Ratio::parse(raw).is_none(), "{raw}");
        }
    }
}
