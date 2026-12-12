import { isTauri } from "../../runtime/runtime";
import { invokeTauriCommand } from "../../infra/tauriCommand";

type Request = { type: "ready" } | { type: "insert"; id: string; request: number };
type Reply = { type: "navigate"; topic: string } | { type: "disconnected" }
  | { type: "result"; request: number; ok: boolean };

function connect(id: string) {
  return typeof BroadcastChannel === "function" && /^[a-f0-9]{32}$/u.test(id)
    ? new BroadcastChannel("kmark:help:" + id) : null;
}

// A new channel is allocated for every document binding, including new untitled files.
// Never send source text, file paths or selections across windows.
export function createHelpWindow(insert: (id: string) => Promise<boolean>) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  const channel = connect(id);
  let tab: Window | null = null;
  let topic = "start";
  let disposed = false;
  const navigate = () => channel?.postMessage({ type: "navigate", topic } satisfies Reply);
  if (channel) {
    channel.onmessage = async ({ data }: MessageEvent<Request>) => {
      if (data?.type === "ready") navigate();
      if (data?.type !== "insert" || typeof data.id !== "string" || disposed) return;
      const ok = await insert(data.id).catch(() => false);
      if (!disposed) channel.postMessage({ type: "result", request: data.request, ok } satisfies Reply);
    };
  }
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    channel?.postMessage({ type: "disconnected" } satisfies Reply);
    channel?.close();
  };
  return {
    dispose,
    async open(target: string) {
      topic = target;
      if (isTauri()) {
        await invokeTauriCommand<void>("open_help_window", { channel: id }, "説明書を開けませんでした。");
      } else {
        if (!tab || tab.closed) {
          const url = new URL("help.html", window.location.href);
          url.hash = id;
          url.searchParams.set("topic", topic);
          tab = window.open(url, "kmark-help-" + id);
          if (!tab) throw new Error("説明書を開くにはポップアップを許可してください。");
        }
        tab.focus();
      }
      if (!disposed) navigate();
    },
  };
}

export function listenForHelpRequests(navigate: (topic: string) => void, disconnect: () => void) {
  const id = (window as Window & { __KMARK_HELP_ID__?: string }).__KMARK_HELP_ID__ ?? location.hash.slice(1);
  const channel = connect(id);
  let next = 0;
  const pending = new Map<number, (ok: boolean) => void>();
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    channel?.close();
    pending.forEach(finish => finish(false));
    pending.clear();
  };
  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data?.type === "navigate") navigate(data.topic);
      if (data?.type === "result") pending.get(data.request)?.(data.ok);
      if (data?.type === "disconnected") { close(); disconnect(); }
    };
    channel.postMessage({ type: "ready" } satisfies Request);
  }
  return {
    close,
    insert(example: string): Promise<boolean> {
      if (!channel || closed) return Promise.resolve(false);
      const request = ++next;
      return new Promise(resolve => {
        const timeout = window.setTimeout(() => { close(); disconnect(); }, 5000);
        pending.set(request, ok => {
          window.clearTimeout(timeout);
          pending.delete(request);
          resolve(ok);
        });
        channel.postMessage({ type: "insert", id: example, request } satisfies Request);
      });
    },
  };
}
