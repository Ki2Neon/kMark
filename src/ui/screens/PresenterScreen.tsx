import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PresenterHighlightPayload } from "../../contracts/generated";
import {
  decodeSheet, presentationError, presentationKeys, PresenterController, PresenterLink,
  type PresenterView, type SlideMessage,
} from "../../adapters/browser/presenterWindow";
import { connectPresenterMedia, presenterLaser, type Laser } from "../../adapters/browser/presenterMedia";
import { connectPresenterPointers } from "../../adapters/browser/presenterPointers";
import { isSupportedExternalLink } from "../../adapters/browser/browserExternalLinkOpener";
import { t, useUiLanguage } from "../../i18n";
import { isTauri, setRuntimeFullscreen } from "../../runtime/runtime";
import { useWindowTitle } from "../hooks/useWindowTitle";
import { PresenterContents } from "../components/PresenterContents";
import { PresenterEffects } from "../components/PresenterEffects";
import { PresenterPageView } from "../components/PresenterPages";
import { SubWindowBrowserOverlay, SubWindowScreen } from "./SubWindowScreen";
import "./presenterScreen.css";

function useNavigation(navigate: (key: string) => void, audience = false) {
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      // The shell's reload guard also consumes F5, before this lazy screen mounts.
      if (event.defaultPrevented && event.key !== "F5") return;
      if (document.querySelector(".presenter-popup, .presenter-duration[open], .presenter-settings[open], .subwindow-browser-overlay")) return;
      const key = event.key;
      if (!presentationKeys.has(key) && !(audience && key.toLowerCase() === "f")) return;
      if (event.target instanceof Element) {
        if (event.target.closest("input,textarea,[contenteditable=true]")) return;
        if (!["Escape", "F5", "F11"].includes(key) &&
          event.target.closest("select,video,[role=separator],[role=tab],.kmark-model-viewer")) return;
      }
      event.preventDefault();
      if (!event.repeat || !["F5", "F11", "Escape", "f", "F"].includes(key)) navigate(key);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [navigate, audience]);
}

function CurrentSlide({controller, view, onVisibility}: {
  controller: PresenterController; view: PresenterView; onVisibility: (visible: boolean) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<PresenterHighlightPayload | null>(null);
  const [laser, setLaser] = useState<Laser | null>(null);
  const {index, generation, projecting, highlight} = view.state;
  const {bindings, laser: laserSettings, highlight: settings} = view.preferences;
  const active = projecting && view.connected;
  const live = useRef({generation, active, highlight});
  useLayoutEffect(() => {
    live.current = {generation, active, highlight};
  }, [generation, active, highlight]);
  useLayoutEffect(() => {
    const root = surface.current;
    if (!root) return;
    const pointer = presenterLaser(laserSettings, frame => {
      setLaser(frame);
      onVisibility(frame !== null);
    }, (state, sequence) => {
      if (!live.current.active) return;
      void controller.link.sendMedia({
        generation: live.current.generation, index, occurrence: 0, sequence, state,
      }).catch(controller.fail);
    });
    const gestures = connectPresenterPointers(root, {
      bindings, shape: settings.shape, laserMode: laserSettings.mode,
      get highlight() { return live.current.highlight; },
      onSelect: controller.selectRegion,
      onPan: controller.panRegion,
      onDraft: setDraft,
      onLaser: pointer.move,
    });
    controller.cancelSelection = gestures.cancel;
    controller.resendLaser = pointer.resend;
    return () => {
      controller.cancelSelection = undefined;
      controller.resendLaser = undefined;
      gestures.dispose();
      pointer.dispose();
    };
  }, [controller, index, projecting, bindings, settings.shape, laserSettings, onVisibility]);
  useEffect(() => {
    if (!active || !surface.current) return;
    const media = connectPresenterMedia(surface.current, {
      role: "presenter", generation, index,
      send: frame => void controller.link.sendMedia(frame).catch(controller.fail),
      onError: controller.fail,
    });
    controller.resendMedia = media.resend;
    return () => {
      controller.resendMedia = undefined;
      media.dispose();
    };
  }, [controller, active, generation, index]);
  const page = view.pages[index];
  return <div className="presenter-surface" ref={surface}>
    {page && <PresenterEffects audience={false} highlight={highlight} draft={draft} settings={settings} laser={laser}>
      <PresenterPageView page={page} fit={view.preferences.fit} slideIndex={index}
        fadeMs={view.fade} onOpenExternalLink={controller.openLink} />
    </PresenterEffects>}
  </div>;
}

function Presenter({id}: {id: string}) {
  const [view, setView] = useState<PresenterView>();
  const [controller, setController] = useState<PresenterController>();
  const [laserVisible, setLaserVisible] = useState(false);
  const [error, setError] = useState("");
  useWindowTitle([view?.title, t("プレゼンター画面")].filter(Boolean).join(" — "));
  useEffect(() => {
    const owner = new PresenterController(id, setView, setError);
    setController(owner);
    window.addEventListener("pagehide", owner.dispose);
    return () => {
      window.removeEventListener("pagehide", owner.dispose);
      owner.dispose();
    };
  }, [id]);

  const running = view?.state.timer.startedAtMs != null;
  useEffect(() => {
    if (!controller || !running) return;
    const timer = window.setInterval(controller.tick, 250);
    return () => window.clearInterval(timer);
  }, [controller, running]);

  const navigate = useCallback((key: string) => controller?.navigate(key), [controller]);
  useNavigation(navigate);

  return <main className="presenter-screen" data-presenter-role="presenter"
    data-highlighted={!!view?.state.highlight} data-laser-visible={laserVisible}
    data-slide-index={view?.state.index} data-page-count={view?.pages.length}
    data-projecting={view?.state.projecting} data-timer-ms={view?.state.timer.elapsedMs}>
    {view && controller && <>
      <PresenterContents {...view} dispatch={controller.dispatch} update={controller.update}
        onMonitor={controller.onMonitor} onProject={controller.onProject}
        current={<CurrentSlide view={view} controller={controller} onVisibility={setLaserVisible} />} />
      {view.url && <SubWindowBrowserOverlay url={view.url} fadeMs={view.browserFade}
        onCloseComplete={controller.closeLink} />}
    </>}
    {error && <div role="alert" className="presenter-alert">{error}
      <button type="button" aria-label={t("閉じる")} onClick={() => setError("")}>×</button>
    </div>}
  </main>;
}

function Audience({id}: {id: string}) {
  const [slide, setSlide] = useState<SlideMessage>();
  const [laser, setLaser] = useState<Laser | null>(null);
  const sheet = slide?.sheet;
  const page = useMemo(() => sheet && decodeSheet(sheet), [sheet]);
  const [url, setUrl] = useState<string | null>(null);
  const [link, setLink] = useState<PresenterLink>();
  const surface = useRef<HTMLDivElement>(null);
  useWindowTitle(t("投影用サブウィンドウ"));

  useEffect(() => {
    const owner = new PresenterLink(id, "audience", message => {
      if (message.type === "slide") {
        setLaser(null);
        setSlide(message);
      }
      if (message.type === "highlight") {
        setSlide(current => current && current.generation === message.generation && current.index === message.index
          ? {...current, highlight: message.highlight, settings: message.settings}
          : current);
      }
      if (message.type === "slide" || message.type === "link") {
        setUrl(message.url && isSupportedExternalLink(message.url) ? message.url : null);
      }
    });
    setLink(owner);
    void owner.ready.then(() => owner.send("presenter", {type: "audienceReady"})).catch(console.error);
    return () => owner.dispose();
  }, [id]);

  const report = useCallback((error: unknown) => {
    void link?.send("presenter", {type: "mediaError", message: presentationError(error)}).catch(console.error);
  }, [link]);
  const navigate = useCallback((key: string) => {
    if (key === "F5") return;
    const fullscreen = key.toLowerCase() === "f" || key === "F11";
    if (fullscreen && !isTauri()) {
      void setRuntimeFullscreen(!document.fullscreenElement).catch(report);
    } else {
      void link?.send("presenter", {type: "navigate", key: fullscreen ? "F11" : key}).catch(console.error);
    }
  }, [link, report]);
  useNavigation(navigate, true);

  const index = slide?.index;
  const generation = slide?.generation;
  useEffect(() => {
    if (!link || index === undefined || generation === undefined || !surface.current) return;
    const media = connectPresenterMedia(surface.current, {
      role: "audience", generation, index, send: () => {}, onError: report, onLaser: setLaser,
    });
    link.listenMedia(media.receive);
    void link.send("presenter", {type: "slideReady", generation, index}).catch(console.error);
    return () => {
      link.listenMedia(undefined);
      media.dispose();
    };
  }, [generation, index, link, report]);

  const closeLink = useCallback(() => {
    setUrl(null);
    void link?.send("presenter", {type: "closeLink"}).catch(console.error);
  }, [link]);

  return <div className="presenter-surface" data-presenter-role="audience"
    data-highlighted={!!slide?.highlight} data-laser-visible={!!laser}
    data-slide-index={index} data-page-count={slide?.count} data-projecting="true">
    <div ref={surface} className="presenter-projection" inert>
      {slide && page && <PresenterEffects audience highlight={slide.highlight} draft={null} settings={slide.settings} laser={laser}>
        <PresenterPageView page={page} slideIndex={index} fit="page" fadeMs={slide.fade} />
      </PresenterEffects>}
    </div>
    {url && slide && <SubWindowBrowserOverlay url={url} fadeMs={slide.browserFade} onCloseComplete={closeLink} />}
  </div>;
}

export default function PresenterScreen({id, audience}: {id: string; audience: boolean}) {
  useUiLanguage();
  return audience
    ? <SubWindowScreen stateKey={id} projection={<Audience id={id} />} />
    : <Presenter id={id} />;
}
