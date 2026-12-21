import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { PresenterPage, PresenterSource, PresenterSourceEvent } from "../../domain/presenter";
import { changedSheets, PresenterLink } from "../../adapters/browser/presenterWindow";
import { createPresenterComments } from "../../adapters/browser/presenterComments";
import { t } from "../../i18n";

const Pagination = lazy(() => import("../components/PresenterPages").then(module => ({default: module.PresenterPagination})));

type Options = {
  source: PresenterSource | null;
  title: string;
  fade: number;
  browserFade: number;
  report: (error: string) => void;
};

type Paper = Extract<PresenterSourceEvent, {type:"paper"}>;
type EditorLink = {
  link: PresenterLink;
  source: PresenterSource;
  stop?: () => void;
  paper?: Paper;
  generation: number;
  previous: readonly PresenterPage[];
  comments: ReturnType<typeof createPresenterComments>;
};

/** Measure in the document owner, where fonts, assets and preview workers already live. */
export function usePresenterPublisher({source, title, fade, browserFade, report}: Options) {
  const active = useRef<EditorLink | null>(null);
  const [paper, setPaper] = useState<Paper | null>(null);
  const fail = useCallback((reason: unknown) => {
    report(reason instanceof Error ? reason.message : t("プレゼンの更新に失敗しました。"));
  }, [report]);
  const close = useCallback((closeChild: boolean) => {
    const owner = active.current;
    if (!owner) return;
    active.current = null;
    owner.stop?.();
    owner.link.dispose(closeChild);
    setPaper(null);
  }, []);
  useEffect(() => {
    const end = () => close(true);
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      end();
    };
  }, [source?.sessionId, close]);

  const open = useCallback(() => {
    if (!source) return report(t("プレゼンター画面を開けませんでした。"));
    let owner = active.current;
    if (!owner) {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
      const link = new PresenterLink(id, "editor", message => {
        const current = active.current;
        if (!current || current.link !== link) return;
        if (message.type === "presenterClosed") return close(false);
        if (message.type !== "presenterReady") return;
        current.previous = [];
        if (current.stop) {
          if (current.paper) {
            current.paper = {...current.paper};
            setPaper(current.paper);
          }
          return;
        }
        current.stop = current.source.subscribe(event => {
          if (current !== active.current) return;
          switch (event.type) {
            case "paper":
              current.paper = event;
              setPaper(event);
              break;
            case "shift":
              if (current.paper && event.revision > current.paper.revision) current.paper = undefined;
              void link.send("presenter", {...event, type:"shifts"}).catch(fail);
              break;
            case "error":
              void link.send("presenter", {type:"deckError", message:event.message}).catch(fail);
          }
        });
      });
      owner = {link, source, generation: 0, previous: [], comments: createPresenterComments()};
      active.current = owner;
    }
    void owner.link.openPresenter(source.sessionId).catch(error => {
      if (active.current === owner) {
        close(true);
        fail(error);
      }
    });
  }, [source, report, close, fail]);

  const ready = useCallback((pages: readonly PresenterPage[]) => {
    const owner = active.current;
    if (!owner || !paper || owner.paper !== paper) return;
    let comments: string[][];
    try {
      comments = owner.comments(paper.content, pages);
    } catch (error) {
      void owner.link.send("presenter", {
        type: "deckError", message: error instanceof Error ? error.message : t("プレゼンの更新に失敗しました。"),
      }).catch(fail);
      return;
    }
    const changed = changedSheets(owner.previous, pages);
    const base = owner.previous.length ? owner.generation : 0;
    owner.previous = pages;
    void owner.link.send("presenter", {
      type: "deck", revision: paper.revision, generation: ++owner.generation, base,
      title, fade, browserFade, count: pages.length, changed, comments,
    }).catch(error => {
      owner.previous = [];
      fail(error);
    });
  }, [paper, title, fade, browserFade, fail]);
  const onError = useCallback((message: string) => {
    void active.current?.link.send("presenter", {type: "deckError", message}).catch(fail);
  }, [fail]);

  return {
    open,
    measurement: paper && <Suspense fallback={null}>
      <Pagination pages={paper.pages} onReady={ready} onError={onError} />
    </Suspense>,
  };
}
