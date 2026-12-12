import { t } from "../../i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  discardPortableExport,
  preparePortableExport,
  savePortableExport,
  type PortableExportReview,
  type PortableExportSource,
} from "../../adapters/tauri/portableExport";

export type ExportDialogState =
  | { phase: "preparing" }
  | { phase: "failed"; error: string }
  | { phase: "review"; review: PortableExportReview; error?: string }
  | { phase: "saving"; review: PortableExportReview };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : t("HTMLの書き出しに失敗しました。");
}

export function usePortableExport() {
  const active = useRef<AbortController | null>(null);
  const [dialog, setDialog] = useState<ExportDialogState | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2400);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setDialog(null);
  }, []);

  const start = useCallback(async (snapshot: () => Promise<PortableExportSource>) => {
    if (active.current) return;
    const operation = new AbortController();
    active.current = operation;
    const { signal } = operation;
    setSaved(false);
    setDialog({ phase: "preparing" });
    try {
      const source = await snapshot();
      if (signal.aborted) return;
      const review = await preparePortableExport(source, signal);
      if (review === null) {
        if (!signal.aborted) cancel();
        return;
      }
      // A native preparation already in progress can finish after the dialog closes.
      const discard = () => void discardPortableExport(review.jobId).catch(console.error);
      if (signal.aborted) {
        discard();
        return;
      }
      signal.addEventListener("abort", discard, { once: true });
      setDialog({ phase: "review", review });
    } catch (error) {
      if (!signal.aborted) setDialog({ phase: "failed", error: errorMessage(error) });
    }
  }, [cancel]);

  const save = async () => {
    if (dialog?.phase !== "review" || active.current === null) return;
    const { review } = dialog;
    const { signal } = active.current;
    setDialog({ phase: "saving", review });
    try {
      const written = await savePortableExport(review);
      if (signal.aborted) return;
      if (!written) {
        setDialog({ phase: "review", review });
        return;
      }
      active.current = null;
      setDialog(null);
      setSaved(true);
    } catch (error) {
      if (!signal.aborted) setDialog({ phase: "review", review, error: errorMessage(error) });
    }
  };

  return { dialog, saved, start, save, cancel };
}
