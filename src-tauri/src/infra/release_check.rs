use kmark_contract::{GitHubRelease, UpdateCheckPayload};
use reqwest::{redirect::Policy, Client};
use std::time::Duration;

const LATEST: &str = "https://api.github.com/repos/Ki2Neon/kMark/releases/latest";
const MAX_BYTES: usize = 1024 * 1024;

fn network_error(error: reqwest::Error) -> UpdateCheckPayload {
    if error.is_timeout() {
        UpdateCheckPayload::Timeout
    } else {
        UpdateCheckPayload::NetworkError
    }
}

fn parse_release(status: u16, body: &[u8], installed: Option<&str>) -> UpdateCheckPayload {
    match status {
        200 if body.len() <= MAX_BYTES => serde_json::from_slice::<GitHubRelease>(body)
            .map(|release| release.compare(installed))
            .unwrap_or(UpdateCheckPayload::InvalidResponse),
        200 => UpdateCheckPayload::InvalidResponse,
        404 => UpdateCheckPayload::NoRelease,
        403 | 429 => UpdateCheckPayload::RateLimited,
        _ => UpdateCheckPayload::ServiceError,
    }
}

/// Only invoked by an explicit UI request. Do not attach document data,
/// installed version, cookies, authentication, or follow remote redirects.
pub async fn check(installed: Option<&str>) -> UpdateCheckPayload {
    let client = match Client::builder()
        .https_only(true)
        .redirect(Policy::none())
        .timeout(Duration::from_secs(12))
        .user_agent("kMark")
        .build()
    {
        Ok(client) => client,
        Err(error) => return network_error(error),
    };
    let mut response = match client
        .get(LATEST)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
    {
        Ok(response) => response,
        Err(error) => return network_error(error),
    };
    let status = response.status().as_u16();
    let mut body = Vec::new();
    if status == 200 {
        loop {
            match response.chunk().await {
                Ok(Some(chunk)) if body.len() + chunk.len() <= MAX_BYTES => {
                    body.extend_from_slice(&chunk)
                }
                Ok(Some(_)) => return UpdateCheckPayload::InvalidResponse,
                Ok(None) => break,
                Err(error) => return network_error(error),
            }
        }
    }
    parse_release(status, &body, installed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use UpdateCheckPayload::*;

    #[test]
    fn only_returns_the_validated_tag_and_distinguishes_http_failures() {
        let body = br#"{"tag_name":"v0.0.20","draft":false,"prerelease":false,"html_url":"https://example.com"}"#;
        let tag = "v0.0.20".to_owned();
        assert_eq!(
            parse_release(200, body, Some("v0.0.9")),
            Available { tag: tag.clone() }
        );
        assert_eq!(parse_release(200, body, None), Latest { tag });
        assert_eq!(parse_release(200, b"{}", None), InvalidResponse);
        assert_eq!(
            parse_release(200, &vec![0; MAX_BYTES + 1], None),
            InvalidResponse
        );
        assert_eq!(parse_release(404, b"", None), NoRelease);
        assert_eq!(parse_release(429, b"", None), RateLimited);
        assert_eq!(parse_release(503, b"", None), ServiceError);
        assert_eq!(parse_release(302, b"", None), ServiceError);
    }
}
