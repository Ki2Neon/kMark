import type {
  PresentationActionPayload, PresentationStatePayload, PresenterMessagePayload, PresenterMediaPayload,
} from "../contracts/generated";
import { t } from "../i18n";
import { isTauri, invokeRuntimeCommand, listenRuntimeEvent } from "../runtime/runtime";
import { loadKmarkWebModuleSync, parseJsonPayload } from "../wasm/kmarkWeb";
import { invokeTauriCommand } from "./tauriCommand";

type Role = "editor" | "presenter" | "audience";
export type ProjectionMonitor = { index: number; name: string };
type Packet = { to: Role; message: PresenterMessagePayload } | { to: "audience"; media: PresenterMediaPayload };

export function presentationTarget(search: string) {
  const query = new URLSearchParams(search);
  const id = query.get("presentationId");
  const kind = query.get("kmarkWindow");
  if (!id || !/^[0-9a-f]{32}$/u.test(id) || (kind !== "presenter" && kind !== "subwindow")) return null;
  return { id, audience: kind === "subwindow" };
}

/** A link belongs to exactly one editor document and its two companion windows.
 * Browser messages never pass through the persistent preview source registry.
 */
export class PresenterLink {
  private channel?: BroadcastChannel;
  private editorChannel?: BroadcastChannel;
  private child: Window | null = null;
  private watch?: number;
  private unlisten?: () => void;
  private disposed = false;
  private pending = Promise.resolve();
  private receivingMedia?: (media: PresenterMediaPayload) => void;
  private sendingMedia = false;
  private readonly frames = new Map<string, PresenterMediaPayload>();
  readonly ready: Promise<void>;

  constructor(readonly id: string, private role: Role, private receive: (message: PresenterMessagePayload) => void) {
    if (isTauri()) {
      this.ready = this.listenDesktop();
    } else {
      // Separate the two hops. A broadcast addressed to the presenter would
      // otherwise still deliver the deck (and private comments) to the audience.
      const open = (name: string) => {
        const channel = new BroadcastChannel(name + id);
        channel.onmessage = ({data}: MessageEvent<Packet>) => {
          if (data.to !== role || this.disposed) return;
          if ("media" in data) this.receivingMedia?.(data.media);
          else receive(data.message);
        };
        return channel;
      };
      if (role !== "audience") this.editorChannel = open("kmark:presentation:editor:");
      if (role !== "editor") this.channel = open("kmark:presentation:");
      this.ready = Promise.resolve();
    }
  }

  private async listenDesktop() {
    const stop = await listenRuntimeEvent<PresenterMessagePayload>("presenter-message-" + this.id, message => {
      if (!this.disposed) this.receive(message);
    });
    if (this.disposed) return stop();
    this.unlisten = stop;
    if (this.role === "audience") {
      const { Channel } = await import("@tauri-apps/api/core");
      if (this.disposed) return;
      const channel = new Channel<PresenterMediaPayload>(media => this.receivingMedia?.(media));
      await invokeRuntimeCommand("subscribe_presentation_media", { id: this.id, channel });
    }
  }

  send(to: Role, message: PresenterMessagePayload): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.channel || this.editorChannel) {
      const channel = this.role === "editor" || to === "editor" ? this.editorChannel : this.channel;
      if (!channel || (message.type === "deck" && (this.role !== "editor" || to !== "presenter"))) {
        return Promise.reject(new Error("Invalid presenter message route"));
      }
      channel.postMessage({to, message} satisfies Packet);
      return Promise.resolve();
    }
    // Concurrent IPC can otherwise deliver a new patch ahead of its base.
    const task = this.pending.then(async () => {
      if (!this.disposed) await invokeRuntimeCommand("send_presenter_message", {id: this.id, to, message});
    });
    this.pending = task.catch(() => {});
    return task;
  }

  listenMedia(listener?: (media: PresenterMediaPayload) => void) {
    this.receivingMedia = listener;
  }

  async sendMedia(media: PresenterMediaPayload) {
    if (this.disposed) return;
    if (this.channel) {
      this.channel.postMessage({to: "audience", media} satisfies Packet);
      return;
    }
    // Bound the queue even when a native WebView pauses during a monitor change.
    this.frames.set(media.state.kind + media.occurrence, media);
    if (this.sendingMedia) return;
    this.sendingMedia = true;
    try {
      while (this.frames.size && !this.disposed) {
        const [key, frame] = this.frames.entries().next().value!;
        this.frames.delete(key);
        await invokeRuntimeCommand("dispatch_presentation_media", {id: this.id, media: frame});
      }
    } finally {
      this.sendingMedia = false;
    }
  }

  private popup(kind: "presenter" | "subwindow") {
    if (this.child && !this.child.closed) {
      this.child.focus();
      return;
    }
    const url = new URL(location.href);
    url.hash = "";
    url.search = new URLSearchParams({kmarkWindow: kind, presentationId: this.id, stateKey: this.id}).toString();
    // Must execute in the button's user activation, before any promise boundary.
    const child = window.open(url, "kmark-" + kind + "-" + this.id, "popup,width=1280,height=820");
    if (!child) throw new Error(t("ウィンドウを開くにはポップアップを許可してください。"));
    this.child = child;
    window.clearInterval(this.watch);
    this.watch = window.setInterval(() => {
      if (!child.closed || child !== this.child) return;
      this.child = null;
      window.clearInterval(this.watch);
      this.receive({type: kind === "presenter" ? "presenterClosed" : "audienceClosed"});
    }, 300);
  }

  async openPresenter(sessionId: string) {
    if (this.editorChannel) return this.popup("presenter");
    await this.ready;
    if (!this.disposed) await invokeTauriCommand("open_presenter_window", {id: this.id, sessionId},
      "プレゼンター画面を開けませんでした。");
  }

  async project(monitor: number | null) {
    if (this.channel) return this.popup("subwindow");
    await invokeTauriCommand("start_projection", {id: this.id, monitor}, "サブウィンドウを開けませんでした。");
  }

  async stopProjection() {
    if (this.channel) {
      this.closeChild();
    } else {
      await invokeRuntimeCommand("stop_projection", {id: this.id});
    }
  }

  monitors(): Promise<ProjectionMonitor[] | null> {
    return this.channel ? Promise.resolve(null) : invokeRuntimeCommand("list_projection_monitors", {id: this.id});
  }

  async fullscreen() {
    if (this.channel) {
      this.child?.focus();
      throw new Error(t("投影先で F キーを押して全画面を切り替えてください。"));
    }
    await invokeRuntimeCommand("toggle_projection_fullscreen", {id: this.id});
  }

  private closeChild() {
    window.clearInterval(this.watch);
    if (this.child && !this.child.closed) this.child.close();
    this.child = null;
  }

  dispose(close = true) {
    if (this.disposed) return;
    this.disposed = true;
    this.unlisten?.();
    this.receivingMedia = undefined;
    this.frames.clear();
    this.channel?.close();
    this.editorChannel?.close();
    this.closeChild();
    if (close && this.role === "editor" && !this.editorChannel) {
      void invokeRuntimeCommand("close_presenter_window", {id: this.id}).catch(() => {});
    }
  }
}

/** Only the presenter owns the browser WASM reducer. Desktop state lives in Rust. */
export async function reducePresentation(id: string, state: PresentationStatePayload | null, action?: PresentationActionPayload) {
  if (isTauri()) {
    return action
      ? invokeRuntimeCommand<PresentationStatePayload>("dispatch_presenter_action", {id, action})
      : invokeRuntimeCommand<PresentationStatePayload>("get_presenter_state", {id});
  }
  const result = loadKmarkWebModuleSync().reduce_presentation_json(
    JSON.stringify(state), JSON.stringify(action ?? {type: "tick"}), performance.now(),
  );
  return parseJsonPayload<PresentationStatePayload>(result);
}
