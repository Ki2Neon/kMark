import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./App.css";
import { initializeKmarkWeb } from "./wasm/kmarkWeb";
import { listenForHelpRequests } from "./adapters/browser/browserHelpWindow";
import { useAppTheme } from "./ui/hooks/useAppTheme";
import { useAppShell } from "./ui/hooks/useAppShell";
import { useEditorPreferences } from "./ui/hooks/useEditorPreferences";
import { HelpScreen } from "./ui/screens/HelpScreen";
import { t } from "./i18n";
import { readHelpLanguage } from "./adapters/browser/browserHelpContent";
import { isHelpLanguage } from "./ui/screens/helpLabels";

const parameters = new URLSearchParams(location.search);
const requested = parameters.get("lang");
const language = isHelpLanguage(requested) ? requested : readHelpLanguage();

function Handbook() {
  const theme = useAppTheme();
  const preferences = useEditorPreferences({ syncWindowsStartupTrayResident: false });
  useAppShell({ ...preferences, ...theme });
  const [target, setTarget] = useState({ topic: parameters.get("topic") || "start", version: 0 });
  const [connected, setConnected] = useState(false);
  const link = useRef<ReturnType<typeof listenForHelpRequests> | null>(null);
  useEffect(() => {
    const connection = listenForHelpRequests(topic => {
      setConnected(true);
      setTarget(old => ({ topic, version: old.version + 1 }));
    }, () => setConnected(false));
    link.current = connection;
    return () => connection.close();
  }, []);
  return <HelpScreen initialTopic={target.topic} navigationVersion={target.version}
    initialLanguage={language}
    shortcutOverrides={preferences.shortcutOverrides ?? {}} connected={connected}
    onInsert={id => link.current?.insert(id) ?? Promise.resolve(false)} />;
}

const root = createRoot(document.getElementById("root")!);
async function bootstrap() {
  if (import.meta.env.VITE_KMARK_E2E === "1") await import("@wdio/tauri-plugin");
  await initializeKmarkWeb();
  root.render(<Handbook />);
}
void bootstrap().catch(() => root.render(<p role="alert" lang={language}>{t("説明書を読み込めませんでした。", language)}</p>));
