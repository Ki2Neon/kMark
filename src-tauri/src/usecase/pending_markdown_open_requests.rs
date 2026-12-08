use std::path::PathBuf;

use crate::ports::OpenRequestQueue;
use kmark_core::MarkdownDocumentError;

pub fn take_pending_markdown_open_path<Q>(
    queue: &Q,
) -> Result<Option<PathBuf>, MarkdownDocumentError>
where
    Q: OpenRequestQueue,
{
    Ok(queue.drain()?.pop())
}

pub fn clear_pending_markdown_open_requests<Q>(queue: &Q) -> Result<(), MarkdownDocumentError>
where
    Q: OpenRequestQueue,
{
    queue.clear()
}

#[cfg(test)]
mod tests {
    use super::{take_pending_markdown_open_path, OpenRequestQueue, PathBuf};
    use crate::infra::InMemoryOpenRequestQueue;

    #[test]
    fn only_the_latest_pending_markdown_path_is_opened() {
        let queue = InMemoryOpenRequestQueue::default();
        let latest = PathBuf::from("latest.md");
        queue
            .enqueue(vec![PathBuf::from("first.md"), latest.clone()])
            .expect("queue launch files");

        assert_eq!(
            take_pending_markdown_open_path(&queue).expect("take latest path"),
            Some(latest)
        );
        assert!(take_pending_markdown_open_path(&queue)
            .expect("take from empty queue")
            .is_none());
    }
}
