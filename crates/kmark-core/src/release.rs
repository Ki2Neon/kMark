//! A distribution version has exactly three decimal components. Development
//! builds and Web deployments have no comparable installed release.

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct ReleaseVersion([u64; 3]);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReleaseStatus {
    Available,
    Current,
    Ahead,
    Latest,
}

pub fn compare_release(
    installed_tag: Option<&str>,
    tag: &str,
    draft: bool,
    prerelease: bool,
) -> Option<ReleaseStatus> {
    use std::cmp::Ordering;
    if draft || prerelease {
        return None;
    }
    let latest = ReleaseVersion::parse_tag(tag)?;
    Some(match installed_tag.and_then(ReleaseVersion::parse_tag) {
        Some(installed) => match latest.cmp(&installed) {
            Ordering::Greater => ReleaseStatus::Available,
            Ordering::Equal => ReleaseStatus::Current,
            Ordering::Less => ReleaseStatus::Ahead,
        },
        None => ReleaseStatus::Latest,
    })
}

impl ReleaseVersion {
    pub fn parse_tag(tag: &str) -> Option<Self> {
        let mut parts = tag.strip_prefix('v')?.split('.');
        let mut version = [0; 3];
        for value in &mut version {
            let part = parts.next()?;
            if (part.len() > 1 && part.starts_with('0'))
                || !part.bytes().all(|digit| digit.is_ascii_digit())
            {
                return None;
            }
            *value = part.parse().ok()?;
        }
        parts.next().is_none().then_some(Self(version))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignores_previews_and_does_not_compare_web_or_development_builds() {
        let compare = |installed| compare_release(installed, "v0.0.10", false, false);
        assert_eq!(compare(Some("v0.0.9")), Some(ReleaseStatus::Available));
        assert_eq!(compare(Some("v0.0.10")), Some(ReleaseStatus::Current));
        assert_eq!(compare(Some("v0.0.11")), Some(ReleaseStatus::Ahead));
        assert_eq!(compare(None), Some(ReleaseStatus::Latest));
        assert_eq!(compare_release(None, "v1.2.3", true, false), None);
        assert_eq!(compare_release(None, "v1.2.3", false, true), None);
    }

    #[test]
    fn compares_stable_tags_numerically_and_rejects_untrusted_text() {
        let version = |s| ReleaseVersion::parse_tag(s).unwrap();
        assert!(version("v0.0.10") > version("v0.0.9"));
        assert!(version("v1.0.0") > version("v0.99.99"));
        for tag in [
            "v1.0",
            "v1.0.0.0",
            "1.0.0",
            "v1.0.0-rc1",
            "v1.0.+4",
            "v1.0.02",
            "v1.0.18446744073709551616",
            "v1.0.0/other",
        ] {
            assert_eq!(ReleaseVersion::parse_tag(tag), None);
        }
    }
}
