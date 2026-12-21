//! Presenter layout. Hidden panels stay in the tree and keep their preferred share.
//! The viewport may temporarily constrain sizes without modifying any weight.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Panel {
    Slides,
    Current,
    Timer,
    Comments,
}

impl Panel {
    const V1: [Self; 3] = [Self::Slides, Self::Current, Self::Timer];
    const ALL: [Self; 4] = [Self::Slides, Self::Current, Self::Timer, Self::Comments];
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Axis {
    Horizontal,
    Vertical,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Node {
    Tabs {
        panels: Vec<Panel>,
        active: Panel,
    },
    Split {
        axis: Axis,
        weights: Vec<u32>,
        children: Vec<Node>,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Layout {
    pub root: Node,
    pub hidden: Vec<Panel>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Zone {
    Left,
    Right,
    Top,
    Bottom,
    Center,
    Before,
    After,
}

pub enum Action {
    Select(Panel),
    Toggle(Panel),
    /// No target means the outer edge of the workspace.
    Place {
        panel: Panel,
        target: Option<Panel>,
        zone: Zone,
    },
    /// A divider is identified by a visible panel on each side, even if another
    /// child of the same split is temporarily hidden. Share in basis points.
    Resize {
        before: Panel,
        after: Panel,
        share: u32,
    },
}

const SCALE: u32 = 10_000;

impl Default for Layout {
    fn default() -> Self {
        Self {
            root: Node::Split {
                axis: Axis::Horizontal,
                weights: vec![1700, 6500, 1800],
                children: vec![
                    Node::single(Panel::Slides),
                    Node::single(Panel::Current).with_comments(),
                    Node::single(Panel::Timer),
                ],
            },
            hidden: Vec::new(),
        }
    }
}

impl Layout {
    pub fn valid(&self) -> bool {
        self.valid_for(&Panel::ALL)
    }

    fn valid_for(&self, expected: &[Panel]) -> bool {
        let mut seen = Vec::new();
        self.hidden.len() < expected.len()
            && self
                .hidden
                .iter()
                .enumerate()
                .all(|(i, p)| expected.contains(p) && !self.hidden[..i].contains(p))
            && self.root.validate(&self.hidden, &mut seen, 0)
            && seen.len() == expected.len()
            && expected.iter().all(|panel| seen.contains(panel))
    }

    /// Reject damaged v1 trees before adding the hidden pane. Leaving every
    /// existing tab group intact also preserves its active tab and split ratios.
    pub fn migrate_v1(self) -> Option<Self> {
        if !self.valid_for(&Panel::V1) {
            return None;
        }
        let mut hidden = self.hidden;
        hidden.push(Panel::Comments);
        Some(Self {
            root: self.root.with_comments(),
            hidden,
        })
    }

    pub fn reduce(mut self, action: Action) -> Self {
        if !self.valid() {
            return Self::default();
        }
        let visible = |p: &Panel| !self.hidden.contains(p);
        match action {
            Action::Select(panel) if visible(&panel) => self.root.select(panel),
            Action::Toggle(panel) => {
                if !visible(&panel) {
                    self.hidden.retain(|&p| p != panel);
                    self.root.select(panel);
                } else if self.hidden.len() + 1 < Panel::ALL.len() {
                    self.hidden.push(panel);
                    self.root.repair_active(&self.hidden);
                }
            }
            Action::Place {
                panel,
                target,
                zone,
            } if visible(&panel) && target.is_none_or(|p| visible(&p)) => {
                if target == Some(panel)
                    || (target.is_none()
                        && matches!(zone, Zone::Center | Zone::Before | Zone::After))
                    || self.hidden.len() + 1 == Panel::ALL.len()
                {
                    return self;
                }
                // Remove and collapse first so the destination is found by stable
                // panel identity, never by a path invalidated by the removal.
                self.root = self.root.remove(panel).expect("other panels remain");
                self.root.repair_active(&self.hidden);
                self.root.insert(panel, target, zone);
            }
            Action::Resize {
                before,
                after,
                share,
            } if before != after && visible(&before) && visible(&after) => {
                self.root
                    .resize(before, after, share.min(SCALE), &self.hidden);
            }
            _ => {}
        }
        debug_assert!(self.valid());
        self
    }
}

impl Node {
    fn single(panel: Panel) -> Self {
        Self::Tabs {
            panels: vec![panel],
            active: panel,
        }
    }

    fn with_comments(self) -> Self {
        match self {
            Self::Tabs { ref panels, .. } if panels.contains(&Panel::Current) => Self::Split {
                axis: Axis::Vertical,
                weights: vec![7500, 2500],
                children: vec![self, Self::single(Panel::Comments)],
            },
            Self::Split {
                axis,
                weights,
                children,
            } => Self::Split {
                axis,
                weights,
                children: children.into_iter().map(Self::with_comments).collect(),
            },
            _ => self,
        }
    }

    fn validate(&self, hidden: &[Panel], seen: &mut Vec<Panel>, depth: usize) -> bool {
        if depth >= Panel::ALL.len() {
            return false;
        }
        match self {
            Self::Tabs { panels, active } => {
                panels.len() <= Panel::ALL.len()
                    && panels.contains(active)
                    && (!hidden.contains(active) || panels.iter().all(|p| hidden.contains(p)))
                    && panels.iter().all(|p| {
                        if seen.contains(p) {
                            return false;
                        }
                        seen.push(*p);
                        true
                    })
            }
            Self::Split {
                children, weights, ..
            } => {
                (2..=Panel::ALL.len()).contains(&children.len())
                    && children.len() == weights.len()
                    && weights.iter().all(|n| (1..=SCALE).contains(n))
                    && weights.iter().sum::<u32>() <= SCALE
                    && children
                        .iter()
                        .all(|child| child.validate(hidden, seen, depth + 1))
            }
        }
    }

    fn contains(&self, panel: Panel) -> bool {
        match self {
            Self::Tabs { panels, .. } => panels.contains(&panel),
            Self::Split { children, .. } => children.iter().any(|child| child.contains(panel)),
        }
    }

    fn select(&mut self, panel: Panel) {
        match self {
            Self::Tabs { panels, active } if panels.contains(&panel) => *active = panel,
            Self::Split { children, .. } => {
                children.iter_mut().for_each(|child| child.select(panel))
            }
            _ => {}
        }
    }

    fn repair_active(&mut self, hidden: &[Panel]) {
        match self {
            Self::Tabs { panels, active }
                if !panels.contains(active) || hidden.contains(active) =>
            {
                *active = panels
                    .iter()
                    .find(|p| !hidden.contains(p))
                    .copied()
                    .unwrap_or(panels[0]);
            }
            Self::Split { children, .. } => children
                .iter_mut()
                .for_each(|child| child.repair_active(hidden)),
            _ => {}
        }
    }

    fn remove(mut self, panel: Panel) -> Option<Self> {
        match &mut self {
            Self::Tabs { panels, .. } => {
                panels.retain(|&p| p != panel);
                if panels.is_empty() {
                    return None;
                }
            }
            Self::Split {
                children, weights, ..
            } => {
                let i = children.iter().position(|child| child.contains(panel))?;
                if let Some(child) = children.remove(i).remove(panel) {
                    children.insert(i, child);
                } else {
                    weights.remove(i);
                    if children.len() == 1 {
                        return children.pop();
                    }
                }
            }
        }
        Some(self)
    }

    fn insert(&mut self, panel: Panel, target: Option<Panel>, zone: Zone) {
        if let (Some(target), Self::Split { children, .. }) = (target, &mut *self) {
            if let Some(child) = children.iter_mut().find(|node| node.contains(target)) {
                child.insert(panel, Some(target), zone);
            }
            return;
        }
        let axis = match zone {
            Zone::Left | Zone::Right => Axis::Horizontal,
            Zone::Top | Zone::Bottom => Axis::Vertical,
            Zone::Center | Zone::Before | Zone::After => {
                if let Self::Tabs { panels, active } = self {
                    let index = if zone == Zone::Center {
                        panels.len()
                    } else {
                        panels
                            .iter()
                            .position(|p| Some(*p) == target)
                            .expect("target tab")
                            + usize::from(zone == Zone::After)
                    };
                    panels.insert(index, panel);
                    *active = panel;
                }
                return;
            }
        };
        let first = matches!(zone, Zone::Left | Zone::Top);
        let share = if target.is_none() { 2500 } else { 5000 };
        let previous = std::mem::replace(
            self,
            Self::Tabs {
                panels: Vec::new(),
                active: panel,
            },
        );
        let new = Self::single(panel);
        *self = Self::Split {
            axis,
            weights: if first {
                vec![share, SCALE - share]
            } else {
                vec![SCALE - share, share]
            },
            children: if first {
                vec![new, previous]
            } else {
                vec![previous, new]
            },
        };
    }

    fn resize(&mut self, before: Panel, after: Panel, share: u32, hidden: &[Panel]) {
        let Self::Split {
            weights, children, ..
        } = self
        else {
            return;
        };
        let Some(i) = children.iter().position(|node| node.contains(before)) else {
            return;
        };
        let Some(j) = children.iter().position(|node| node.contains(after)) else {
            return;
        };
        if i == j {
            children[i].resize(before, after, share, hidden);
        } else if i < j
            && !children[i + 1..j].iter().any(|child| {
                Panel::ALL
                    .iter()
                    .any(|p| child.contains(*p) && !hidden.contains(p))
            })
        {
            let sum = weights[i] + weights[j];
            weights[i] = ((sum * share + SCALE / 2) / SCALE).clamp(1, sum - 1);
            weights[j] = sum - weights[i];
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Action::*;
    use Panel::*;
    use Zone::*;

    fn place(panel: Panel, target: Panel, zone: Zone) -> Action {
        Place {
            panel,
            target: Some(target),
            zone,
        }
    }

    #[test]
    fn tab_move_select_reorder_and_hide_keep_all_four_panels() {
        let layout = Layout::default()
            .reduce(place(Comments, Current, Center))
            .reduce(place(Timer, Current, Center))
            .reduce(place(Slides, Timer, Before))
            .reduce(Select(Timer))
            .reduce(place(Current, Timer, After));
        assert_eq!(
            layout.root,
            Node::Tabs {
                panels: vec![Comments, Slides, Timer, Current],
                active: Current
            }
        );
        let hidden = layout
            .reduce(Toggle(Current))
            .reduce(Toggle(Slides))
            .reduce(Toggle(Comments));
        assert_eq!(
            hidden.root,
            Node::Tabs {
                panels: vec![Comments, Slides, Timer, Current],
                active: Timer
            }
        );
        assert_eq!(hidden.clone().reduce(Toggle(Timer)), hidden);
        assert_eq!(hidden.clone().reduce(Select(Slides)), hidden);
        assert_eq!(
            hidden.reduce(Toggle(Current)).root,
            Node::Tabs {
                panels: vec![Comments, Slides, Timer, Current],
                active: Current
            }
        );
    }

    #[test]
    fn resize_saves_neighbors_proportions_and_preserves_hidden_sibling() {
        let resize = Resize {
            before: Slides,
            after: Timer,
            share: 2500,
        };
        assert_eq!(Layout::default().reduce(resize), Layout::default());
        let current_hidden = Layout::default().reduce(Toggle(Current));
        // The comments pane still occupies the center column.
        assert_eq!(
            current_hidden.clone().reduce(Resize {
                before: Slides,
                after: Timer,
                share: 2500
            }),
            current_hidden
        );
        let root = current_hidden
            .reduce(Toggle(Comments))
            .reduce(Resize {
                before: Slides,
                after: Timer,
                share: 2500,
            })
            .reduce(Toggle(Comments))
            .reduce(Toggle(Current))
            .root;
        let Node::Split { weights, .. } = root else {
            panic!()
        };
        assert_eq!(weights, vec![875, 6500, 2625]);
    }

    #[test]
    fn migration_preserves_custom_groups_weights_and_hidden_current_slide() {
        let old = Layout {
            root: Node::Split {
                axis: Axis::Horizontal,
                weights: vec![3456, 5432],
                children: vec![
                    Node::single(Timer),
                    Node::Tabs {
                        panels: vec![Current, Slides],
                        active: Slides,
                    },
                ],
            },
            hidden: vec![Current, Timer],
        };
        assert!(!old.valid());
        let migrated = old.clone().migrate_v1().unwrap();
        assert!(migrated.valid());
        assert_eq!(migrated.hidden, vec![Current, Timer, Comments]);
        assert_eq!(migrated.clone().root.remove(Comments).unwrap(), old.root);
        let revealed = migrated.reduce(Toggle(Comments));
        assert_eq!(revealed.hidden, old.hidden);
        let Node::Split { children, .. } = revealed.root else {
            panic!()
        };
        assert!(matches!(
            &children[1], Node::Split { axis: Axis::Vertical, weights, children }
            if *weights == [7500, 2500] && children[1] == Node::single(Comments)
        ));
    }

    #[test]
    fn migration_only_accepts_complete_valid_three_panel_layouts() {
        let legacy = |panels: Vec<Panel>, hidden: Vec<Panel>| Layout {
            root: Node::Tabs {
                panels,
                active: Current,
            },
            hidden,
        };
        assert!(legacy(Panel::V1.to_vec(), vec![]).migrate_v1().is_some());
        let malformed = [
            Layout::default(),
            legacy(vec![Slides, Current], vec![]),
            legacy(vec![Slides, Current, Comments], vec![]),
            legacy(vec![Slides, Current, Current], vec![]),
            legacy(Panel::V1.to_vec(), vec![Comments]),
            legacy(Panel::V1.to_vec(), vec![Timer, Timer]),
            legacy(Panel::V1.to_vec(), vec![Current]),
            legacy(Panel::V1.to_vec(), Panel::V1.to_vec()),
            Layout {
                root: Node::Split {
                    axis: Axis::Horizontal,
                    weights: vec![0, 5000, 5000],
                    children: Panel::V1.into_iter().map(Node::single).collect(),
                },
                hidden: vec![],
            },
        ];
        for layout in malformed {
            assert!(layout.migrate_v1().is_none());
        }
    }

    #[test]
    fn nested_split_then_outer_edge_move_collapses_the_empty_group() {
        let layout = Layout::default()
            .reduce(place(Timer, Slides, Top))
            .reduce(Resize {
                before: Timer,
                after: Slides,
                share: 6700,
            });
        let Node::Split {
            axis: Axis::Horizontal,
            children,
            ..
        } = &layout.root
        else {
            panic!()
        };
        assert!(
            matches!(&children[0], Node::Split { axis: Axis::Vertical, weights, .. }
            if *weights == [6700, 3300])
        );
        let layout = layout.reduce(Place {
            panel: Timer,
            target: None,
            zone: Bottom,
        });
        assert!(layout.valid());
        let Node::Split {
            axis: Axis::Vertical,
            children,
            ..
        } = layout.root
        else {
            panic!()
        };
        assert_eq!(children[1], Node::single(Timer));
        assert!(matches!(
            &children[0],
            Node::Split {
                axis: Axis::Horizontal,
                ..
            }
        ));
    }

    #[test]
    fn invalid_trees_and_untrusted_ratios_are_rejected() {
        let bad = |root| Layout {
            root,
            hidden: vec![],
        };
        assert!(!bad(Node::single(Current)).valid());
        assert!(!bad(Node::Tabs {
            panels: vec![Timer, Current, Timer],
            active: Timer
        })
        .valid());
        for weights in [
            vec![0, 1, 2, 3],
            vec![u32::MAX; 4],
            vec![1, 2],
            vec![5000; 4],
        ] {
            let invalid = bad(Node::Split {
                axis: Axis::Horizontal,
                weights,
                children: Panel::ALL.into_iter().map(Node::single).collect(),
            });
            assert!(!invalid.valid());
            assert_eq!(invalid.reduce(Select(Current)), Layout::default());
        }
        for hidden in [vec![Slides, Slides], Panel::ALL.to_vec()] {
            assert!(!Layout {
                hidden,
                ..Layout::default()
            }
            .valid());
        }
    }
}
