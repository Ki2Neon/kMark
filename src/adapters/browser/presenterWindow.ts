import type {
  PresentationActionPayload, PresentationStatePayload, PresenterHighlightPayload, PresenterMessagePayload, PresenterPreferencesPayload,
} from "../../contracts/generated";
import type { PresenterPage } from "../../domain/presenter";
import { t } from "../../i18n";
import { PresenterLink, reducePresentation, type ProjectionMonitor } from "../../infra/presenterLink";
import { applySheets, encodeSheet, type DeckMessage } from "../../infra/presenterSheets";
import { loadPresenterPreferences, updatePresenterPreferences } from "../../infra/presenterPreferences";
import { isSupportedExternalLink } from "./browserExternalLinkOpener";

export { PresenterLink, presentationTarget } from "../../infra/presenterLink";
export { changedSheets, decodeSheet, type SlideMessage } from "../../infra/presenterSheets";

export type PresenterView = {
  state: PresentationStatePayload;
  pages: readonly PresenterPage[];
  comments: readonly string[];
  title: string;
  preferences: PresenterPreferencesPayload;
  fade: number;
  browserFade: number;
  url: string | null;
  monitors: ProjectionMonitor[] | null;
  monitor: number | null;
  busy: boolean;
  connected: boolean;
};

export const presentationKeys = new Set([
  "ArrowRight", "ArrowDown", "PageDown", "ArrowLeft", "ArrowUp", "PageUp", "Home", "End", "Escape", "F11", "F5",
]);

export function presentationError(reason: unknown) {
  if (typeof reason === "string") return reason;
  return reason instanceof Error ? reason.message : t("プレゼンの更新に失敗しました。");
}

/** Serializes the two event streams (editor patches and local input) at the
 * reducer boundary. A rendered deck and its selected index are published together. */
export class PresenterController {
  readonly link: PresenterLink;
  private view!: PresenterView;
  private revision = -1;
  private comments: readonly string[][] = [];
  private queue: Promise<void>;
  private pendingPan?: Extract<PresentationActionPayload, {type: "panHighlight"}>;
  private closed = false;
  private ticking = false;
  private refreshing = false;
  private monitorPoll?: number;
  resendMedia?: () => void;
  resendLaser?: () => void;
  cancelSelection?: () => boolean;

  constructor(id: string, private observe: (view: PresenterView) => void, private report: (error: string) => void) {
    this.link = new PresenterLink(id, "presenter", message => this.receive(message));
    this.queue = this.initialize().catch(this.fail);
  }

  fail = (reason: unknown) => {
    if (!this.closed) this.report(presentationError(reason));
  };

  private async initialize() {
    await this.link.ready;
    if (this.closed) return;
    const [initial, preferences] = await Promise.all([
      reducePresentation(this.link.id, null), loadPresenterPreferences(),
    ]);
    if (this.closed) return;
    const {mode, duration} = preferences;
    const state = await reducePresentation(this.link.id, initial, {type: "configure", mode, duration});
    if (this.closed) return;
    this.publish({
      state, preferences, title: "", pages: [], comments: [], fade: 0, browserFade: 0, url: null,
      monitor: null, monitors: null, busy: false, connected: false,
    });
    void this.refreshMonitors();
    await this.link.send("editor", {type: "presenterReady"});
  }

  private publish(patch: Partial<PresenterView>) {
    if (this.closed) return;
    this.view = {...this.view, ...patch};
    this.observe(this.view);
  }

  private enqueue(task: () => Promise<void> | void) {
    this.queue = this.queue.then(() => {
      if (!this.closed && this.view) return task();
    }).catch(this.fail);
    return this.queue;
  }

  private async refreshMonitors() {
    if (this.refreshing || this.closed) return;
    this.refreshing = true;
    try {
      const monitors = await this.link.monitors();
      if (!monitors || this.closed) return;
      const {monitor, monitors: last} = this.view;
      if (!this.monitorPoll) this.monitorPoll = window.setInterval(() => void this.refreshMonitors(), 2500);
      if (last?.length === monitors.length && monitors.every((m, i) =>
        last[i].index === m.index && last[i].name === m.name)) return;
      // The native monitor watcher already restored windowed mode. Don't
      // automatically send the content to an unrelated connected screen.
      this.publish({monitors, monitor: monitors.some(m => m.index === monitor) ? monitor : null});
    } catch (error) {
      this.fail(error);
    } finally {
      this.refreshing = false;
    }
  }

  onMonitor = (monitor: number | null) => {
    if (this.view.busy) return;
    if (!this.view.state.projecting) return this.publish({monitor});
    this.publish({busy: true});
    void this.link.project(monitor).then(() => this.publish({monitor})).catch(this.fail)
      .finally(() => this.publish({busy: false}));
  };

  onProject = () => {
    const {state, monitor, pages, busy} = this.view;
    if (busy || (!pages.length && !state.projecting)) return;
    this.publish({busy: true});
    // Browser popups require synchronous user activation. Only queue the result.
    const change = state.projecting ? this.link.stopProjection() : this.link.project(monitor);
    void change.then(() => this.enqueue(async () => {
      if (state.projecting) this.publish({connected: false, url: null});
      await this.reduce({type: "project", active: !state.projecting});
    })).catch(this.fail).finally(() => this.publish({busy: false}));
  };

  private sendSlide() {
    const {state, pages, fade, browserFade, url, connected} = this.view;
    const sheet = pages[state.index];
    if (!state.projecting || !connected || !sheet) return;
    void this.link.send("audience", {
      type: "slide", generation: state.generation, index: state.index, count: pages.length,
      sheet: encodeSheet(sheet), fade, browserFade, url,
      highlight: state.highlight, settings: this.view.preferences.highlight,
    }).catch(this.fail);
  }

  private syncHighlight() {
    const {state, connected, preferences} = this.view;
    if (!state.projecting || !connected) return;
    void this.link.send("audience", {
      type: "highlight", generation: state.generation, index: state.index,
      highlight: state.highlight, settings: preferences.highlight,
    }).catch(this.fail);
  }

  selectRegion = (region: PresenterHighlightPayload | null) => {
    const {index, generation} = this.view.state;
    this.dispatch({type: "highlight", region, index, generation});
  };

  // Keep only the newest absolute destination while a previous reduction or
  // document update is in flight. A release never needs to replay old moves.
  panRegion = (x: number, y: number) => {
    const {index, generation, highlight} = this.view.state;
    if (!highlight) return;
    const queued = !!this.pendingPan;
    this.pendingPan = {type: "panHighlight", x, y, generation, index};
    if (!queued) void this.enqueue(() => {
      const pan = this.pendingPan;
      this.pendingPan = undefined;
      if (pan) return this.reduce(pan);
    });
  };

  private async reduce(action: PresentationActionPayload) {
    const previous = this.view.state;
    const state = await reducePresentation(this.link.id, previous, action);
    if (this.closed) return;
    if (action.type === "panHighlight" && state.highlight?.x === previous.highlight?.x &&
        state.highlight?.y === previous.highlight?.y) return;
    this.publish({state, comments: this.comments[state.index] ?? []});
    if (previous.index !== state.index || previous.projecting !== state.projecting) this.sendSlide();
    else if (action.type === "highlight" || action.type === "panHighlight") this.syncHighlight();
  }

  dispatch = (action: PresentationActionPayload) => {
    void this.enqueue(() => this.reduce(action));
  };

  tick = () => {
    if (this.ticking || this.view.state.timer.startedAtMs === null) return;
    this.ticking = true;
    void this.enqueue(() => this.reduce({type: "tick"})).finally(() => { this.ticking = false; });
  };

  update = (patch: Partial<PresenterPreferencesPayload>) => {
    const preferences = {...this.view.preferences, ...patch};
    this.publish({preferences});
    if (patch.highlight) this.syncHighlight();
    if (patch.duration !== undefined || patch.mode !== undefined) {
      this.dispatch({type: "configure", mode: preferences.mode, duration: preferences.duration});
    }
    void updatePresenterPreferences(patch).catch(this.fail);
  };

  openLink = (url: string | null) => {
    if (url !== null && !isSupportedExternalLink(url)) return;
    this.publish({url});
    if (this.view.connected && this.view.state.projecting) {
      void this.link.send("audience", {type: "link", url}).catch(this.fail);
    }
  };

  closeLink = () => this.openLink(null);

  navigate = (key: string) => {
    if (!this.view || this.closed) return;
    const {url, state, pages} = this.view;
    if (url !== null) {
      if (key === "Escape") this.closeLink();
      return;
    }
    switch (key) {
      case "F5": if (!state.projecting) this.onProject(); break;
      case "Escape":
        if (this.cancelSelection?.()) return;
        if (state.highlight) this.selectRegion(null);
        else if (state.projecting) this.onProject();
        break;
      case "F11": if (state.projecting) void this.link.fullscreen().catch(this.fail); break;
      case "Home": this.dispatch({type: "select", index: 0}); break;
      case "End": if (pages.length) this.dispatch({type: "select", index: pages.length - 1}); break;
      case "ArrowRight": case "ArrowDown": case "PageDown": this.dispatch({type: "step", delta: 1}); break;
      case "ArrowLeft": case "ArrowUp": case "PageUp": this.dispatch({type: "step", delta: -1}); break;
    }
  };

  private async deck(message: DeckMessage) {
    const {state: previous, pages: old} = this.view;
    const {revision, generation, title, fade, browserFade} = message;
    if (generation <= previous.generation || revision < this.revision) return;
    const pages = applySheets(old, previous.generation, message);
    if (!pages) return this.link.send("editor", {type: "presenterReady"});
    const state = await reducePresentation(this.link.id, previous, {
      type: "pages", generation, anchors: pages.map(page => page.anchor),
    });
    if (this.closed || state.generation !== generation) return;
    this.revision = revision;
    this.comments = message.comments;
    this.publish({state, pages, comments: this.comments[state.index] ?? [], title, fade, browserFade});
    this.sendSlide();
  }

  private receive(message: PresenterMessagePayload) {
    void this.enqueue(async () => {
      switch (message.type) {
        case "deck": return this.deck(message);
        case "shifts":
          if (message.revision <= this.revision) return;
          this.revision = message.revision;
          return this.reduce({type: "shift", changes: message.changes});
        case "deckError": case "mediaError": return this.fail(message.message);
        case "audienceReady":
          this.publish({connected: true});
          return this.sendSlide();
        case "audienceClosed":
          this.publish({connected: false, url: null});
          return this.reduce({type: "project", active: false});
        case "slideReady":
          if (message.generation === this.view.state.generation && message.index === this.view.state.index) {
            this.resendMedia?.();
            this.resendLaser?.();
          }
          return;
        case "navigate": return this.navigate(message.key);
        case "closeLink": return this.closeLink();
      }
    });
  }

  dispose = () => {
    this.closed = true;
    window.clearInterval(this.monitorPoll);
    this.link.dispose();
  };
}
