//! Margin and padding shorthand and physical sides. Missing sides stay
//! unspecified so a single override does not erase native element styles.
use crate::kmark_param_schema::BOX_SIDES;

/// Expand a validated CSS shorthand in top, right, bottom, left order.
pub(super) fn expand(value: &str) -> [&str; 4] {
    let mut parts = value.split_whitespace();
    let top = parts.next().unwrap_or_default();
    let right = parts.next().unwrap_or(top);
    let bottom = parts.next().unwrap_or(top);
    let left = parts.next().unwrap_or(right);
    [top, right, bottom, left]
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(super) struct BoxSpacing {
    pub(super) shorthand: Option<String>,
    // Most blocks have no overrides. Allocate the four strings only on demand.
    sides: Option<Box<[Option<String>; 4]>>,
}

impl BoxSpacing {
    pub(super) fn set(&mut self, index: usize, value: String) {
        self.sides.get_or_insert_with(Default::default)[index] = Some(value);
    }

    pub(super) fn is_set(&self) -> bool {
        self.shorthand.is_some() || self.sides.is_some()
    }

    /// A shorthand on a child replaces inherited sides. Adjacent directives
    /// at the same level combine before this rule is applied.
    pub(super) fn reset_inherited_sides(&mut self, child: &Self) {
        if child.shorthand.is_some() {
            self.sides = None;
        }
    }

    pub(super) fn merge(&mut self, other: &Self) {
        if other.shorthand.is_some() {
            self.shorthand.clone_from(&other.shorthand);
        }
        if let Some(sides) = &other.sides {
            for (index, side) in sides.iter().enumerate() {
                if let Some(value) = side {
                    self.set(index, value.clone());
                }
            }
        }
    }

    /// Page fitting historically suppresses numeric shorthand margins. Keep
    /// that default for existing documents, while honoring explicit edges.
    pub(super) fn use_page_fit_default(&self) -> bool {
        self.sides.is_none() && !self.has_auto()
    }

    pub(super) fn has_auto(&self) -> bool {
        let base = self.shorthand.as_deref().map(expand).unwrap_or_default();
        base.iter().enumerate().any(|(index, fallback)| {
            self.sides
                .as_ref()
                .and_then(|sides| sides[index].as_deref())
                .unwrap_or(fallback)
                == "auto"
        })
    }

    pub(super) fn push_rules(&self, property: &str, rules: &mut Vec<String>) {
        if let Some(value) = &self.shorthand {
            rules.push(format!("{property}:{value}"));
        }
        if let Some(sides) = &self.sides {
            for (name, side) in BOX_SIDES.iter().zip(sides.iter()) {
                if let Some(value) = side {
                    rules.push(format!("{property}-{name}:{value}"));
                }
            }
        }
    }
}
