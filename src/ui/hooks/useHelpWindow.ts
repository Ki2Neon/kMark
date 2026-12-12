import { t } from "../../i18n";
import { useCallback, useEffect, useRef } from "react";
import { createHelpWindow } from "../../adapters/browser/browserHelpWindow";

export function useHelpWindow(
  documentKey: string,
  insert: (documentKey: string, code: string) => boolean,
  report: (message: string) => void,
) {
  const link = useRef<ReturnType<typeof createHelpWindow> | null>(null);
  useEffect(() => {
    const close = () => {
      link.current?.dispose();
      link.current = null;
    };
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [documentKey]);

  const open = useCallback((topic: string) => {
    if (!link.current) {
      link.current = createHelpWindow(async id => {
        const { exampleText } = await import("../../features/help/catalog");
        const code = exampleText(id);
        if (!code || document.querySelector('dialog[open], [role="alertdialog"], [aria-modal=true]')) return false;
        return insert(documentKey, code);
      });
    }
    void link.current.open(topic).catch(error => report(error instanceof Error ? t(error.message) : t("説明書を開けませんでした。")));
  }, [documentKey, insert, report]);

  useEffect(() => {
    const onHelp = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string") open(event.detail);
    };
    window.addEventListener("kmark-context-help", onHelp);
    return () => window.removeEventListener("kmark-context-help", onHelp);
  }, [open]);
  return open;
}
