import type { PresenterLaserSettingsPayload, PresenterMediaPayload, PresenterMediaStatePayload } from "../../contracts/generated";
import { t } from "../../i18n";
import { isTauri } from "../../runtime/runtime";
import { sampleMovieUrl } from "./browserSampleMedia";
import { followPresenterModel, MODEL_VIEWER_SELECTOR, readPresenterModel } from "./browserModelRenderer";

type VideoFrame = Extract<PresenterMediaStatePayload, { kind: "video" }>;

// WebView2 cannot seek in a packaged app:// response without byte ranges.
// Only materialize the built-in 125 KiB clip, once per window. User videos
// retain their streaming URLs and no object URL crosses the IPC boundary.
let sampleBlob: Promise<string> | undefined;
export function preparePresenterVideos(root: HTMLElement) {
  if (!isTauri()) return;
  for (const video of root.querySelectorAll("video")) {
    if (video.src !== sampleMovieUrl) continue;
    sampleBlob ??= fetch(sampleMovieUrl).then(async response => {
      if (!response.ok) throw new Error(response.statusText);
      return URL.createObjectURL(await response.blob());
    });
    void sampleBlob.then(url => {
      if (!video.isConnected || video.src !== sampleMovieUrl) return;
      const playing = !video.paused;
      video.src = url;
      if (playing) void video.play().catch(() => {});
    }).catch(() => { sampleBlob = undefined; });
  }
}

type MediaOptions = {
  role: "presenter" | "audience";
  generation: number;
  index: number;
  send: (media: PresenterMediaPayload) => void;
  onError: (message: string) => void;
  onLaser?: (laser: Laser | null) => void;
};

// Keep sequence numbers increasing when a dock is remounted on the same page.
let sequence = 0;

type Point = { x: number; y: number };
export type Laser = Point & { color: string; size: number };

/** Bound cursor traffic independently from video/camera sampling. A release
 * cancels queued movement synchronously, even in a background WebView. */
export function presenterLaser(
  settings: PresenterLaserSettingsPayload,
  paint: (laser: Laser | null) => void,
  send: (state: Extract<PresenterMediaStatePayload, {kind: "laser"}>, sequence: number) => void,
) {
  let last = -Infinity;
  let current: Point | null = null;
  let pending: number | undefined;
  const {color, size} = settings;
  const flush = () => {
    window.clearTimeout(pending);
    pending = undefined;
    last = current ? performance.now() : -Infinity;
    paint(current && {...current, color, size});
    send({kind: "laser", point: current ? [current.x, current.y] : null, color, size}, ++sequence);
  };
  return {
    move(point: Point | null) {
      current = point;
      const delay = 1000 / 60 - (performance.now() - last);
      if (!point || delay <= 0) flush();
      else pending ??= window.setTimeout(flush, Math.ceil(delay));
    },
    resend: flush,
    dispose() {
      if (current) {
        current = null;
        flush();
      }
    },
  };
}

/** Both windows render their own assets. Only transient player and camera
 * properties cross windows, in document order within each media kind. */
export function connectPresenterMedia(root: HTMLElement, options: MediaOptions) {
  const videos = Array.from(root.querySelectorAll("video"));
  const models = Array.from(root.querySelectorAll<HTMLElement>(MODEL_VIEWER_SELECTOR));
  if (options.role === "presenter") return transmitMedia(videos, models, options);

  const videoFollowers = videos.map(video => followVideo(video, options.onError));
  const modelFollowers = models.map(followPresenterModel);
  const lastVideo: number[] = [];
  const lastModel: number[] = [];
  let lastLaser = -1;
  let disposed = false;
  return {
    receive(media: PresenterMediaPayload) {
      if (disposed || !media || media.generation !== options.generation || media.index !== options.index) return;
      const { occurrence, sequence, state } = media;
      if (!Number.isSafeInteger(occurrence) || !Number.isSafeInteger(sequence) || !validState(state)) return;
      if (state.kind === "laser") {
        if (sequence <= lastLaser) return;
        lastLaser = sequence;
        const {point, color, size} = state;
        options.onLaser?.(point && {x: point[0], y: point[1], color, size});
        return;
      }
      // A late camera frame must not invalidate an independent video update.
      const last = state.kind === "video" ? lastVideo : lastModel;
      if (sequence <= (last[occurrence] ?? -1)) return;
      if (state.kind === "video") {
        if (!videoFollowers[occurrence]) return;
        videoFollowers[occurrence].receive(state);
      } else {
        if (!modelFollowers[occurrence]) return;
        modelFollowers[occurrence].receive(state);
      }
      last[occurrence] = sequence;
    },
    resend() {},
    dispose() {
      if (disposed) return;
      disposed = true;
      videoFollowers.forEach(follower => follower.dispose());
      modelFollowers.forEach(follower => follower.dispose());
    },
  };
}

function tuple(value: number[], length: number) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}

function validState(state: PresenterMediaStatePayload): boolean {
  if (!state) return false;
  if (state.kind === "laser") {
    return /^#[0-9a-f]{6}$/iu.test(state.color) && Number.isInteger(state.size) && state.size >= 4 && state.size <= 64
      && (state.point === null || (tuple(state.point, 2) && state.point.every(n => n >= 0 && n <= 1)));
  }
  if (typeof state.paused !== "boolean") return false;
  if (state.kind === "video") {
    return Number.isFinite(state.time) && state.time >= 0 && Number.isFinite(state.rate) && state.rate > 0
      && Number.isFinite(state.volume) && state.volume >= 0 && state.volume <= 1
      && typeof state.muted === "boolean" && typeof state.played === "boolean";
  }
  return state.kind === "model" && typeof state.orthographic === "boolean"
    && tuple(state.position, 3) && tuple(state.target, 3) && tuple(state.up, 3)
    && tuple(state.rotation, 4) && Number.isFinite(state.zoom) && state.zoom > 0
    && (state.fov === null || Number.isFinite(state.fov));
}

const playerEvents = [
  "loadedmetadata", "play", "playing", "waiting", "pause", "ended",
  "timeupdate", "seeking", "seeked", "ratechange", "volumechange",
];

function transmitMedia(videos: HTMLVideoElement[], models: HTMLElement[], options: MediaOptions) {
  const { generation, index, send } = options;
  let disposed = false;
  const emit = (state: PresenterMediaStatePayload, occurrence: number) => {
    if (!disposed) send({ generation, index, sequence: ++sequence, occurrence, state });
  };
  const players = videos.map((video, occurrence) => {
    const audio = projectAudio(video);
    let timer: number | undefined;
    const snapshot = () => {
      window.clearTimeout(timer);
      timer = undefined;
      emit({
        kind: "video", time: video.currentTime, rate: video.playbackRate,
        volume: video.volume, muted: audio.muted(),
        paused: video.paused || video.ended || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA,
        played: !video.paused || video.played.length > 0 || video.dataset.kmarkVideoPosterPlaybackStarted === "true"
          || video.dataset.kmarkVideoPosterImageState === "hidden",
      }, occurrence);
    };
    const schedule = () => { timer ??= window.setTimeout(snapshot, 16); };
    for (const event of playerEvents) video.addEventListener(event, schedule);
    return {
      snapshot,
      dispose() {
        window.clearTimeout(timer);
        for (const event of playerEvents) video.removeEventListener(event, schedule);
        audio.dispose();
      },
    };
  });
  const previous: string[] = [];
  const sample = (force: boolean) => {
    models.forEach((viewer, occurrence) => {
      const frame = readPresenterModel(viewer);
      if (!frame) return;
      const key = JSON.stringify(frame);
      if (!force && previous[occurrence] === key) return;
      previous[occurrence] = key;
      emit(frame, occurrence);
    });
  };
  const resend = () => {
    players.forEach(player => player.snapshot());
    sample(true);
  };
  let animation = 0;
  let lastSample = 0;
  const tick = (now: number) => {
    if (disposed) return;
    if (now - lastSample >= 32) {
      lastSample = now;
      sample(false);
    }
    animation = requestAnimationFrame(tick);
  };
  if (models.length) animation = requestAnimationFrame(tick);
  resend();
  return {
    receive(_media: PresenterMediaPayload) {},
    resend,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(animation);
      players.forEach(player => player.dispose());
    },
  };
}

let audioContext: AudioContext | undefined;
const sources = new WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>();

/** Disconnect local sound without changing native volume controls. Each
 * player can only be associated with one Web Audio source in its lifetime. */
function projectAudio(video: HTMLVideoElement) {
  try {
    // A cross-origin source without CORS would output permanent silence through
    // Web Audio, including after projection ends. Keep native playback in that case.
    const url = video.currentSrc || video.src || video.querySelector("source")?.src;
    if (url && !video.crossOrigin && !url.startsWith("data:") && new URL(url).origin !== location.origin) {
      return muteLocalPlayer(video);
    }
    audioContext ??= new AudioContext();
    const context = audioContext;
    const source = sources.get(video) ?? context.createMediaElementSource(video);
    sources.set(video, source);
    source.disconnect();
    const resume = () => { void context.resume().catch(() => {}); };
    if (context.state === "suspended") window.addEventListener("pointerdown", resume, { once: true });
    return {
      muted: () => video.muted,
      dispose() {
        window.removeEventListener("pointerdown", resume);
        source.connect(context.destination);
        if (context.state === "suspended") resume();
      },
    };
  } catch {
    // Embedded engines without Web Audio still need a single audio output.
    return muteLocalPlayer(video);
  }
}

function muteLocalPlayer(video: HTMLVideoElement) {
  let muted = video.muted;
  video.muted = true;
  const mute = () => {
    if (!video.muted) {
      muted = !muted;
      video.muted = true;
    }
  };
  video.addEventListener("volumechange", mute);
  return {
    muted: () => muted,
    dispose() {
      video.removeEventListener("volumechange", mute);
      video.muted = muted;
    },
  };
}

function followVideo(video: HTMLVideoElement, onError: MediaOptions["onError"]) {
  const { controls, autoplay, inert } = video;
  video.autoplay = false;
  video.controls = false;
  video.inert = true;
  video.pause();
  let latest: VideoFrame | null = null;
  let blocked = false;
  let pending = false;
  const apply = () => {
    const frame = latest;
    if (!frame || video.readyState < HTMLMediaElement.HAVE_METADATA) return;
    try {
      if (frame.played) {
        // A receiver joining mid-playback must not rewind to a poster frame.
        video.dataset.kmarkVideoPosterPlaybackStarted = "true";
        const poster = video.closest(".kmark-video-frame")?.querySelector<HTMLImageElement>(".kmark-video-poster-image");
        if (poster) poster.hidden = true;
      }
      if (video.volume !== frame.volume) video.volume = frame.volume;
      if (video.muted !== frame.muted) video.muted = frame.muted;
      if (video.playbackRate !== frame.rate) video.playbackRate = frame.rate;
      if (frame.paused && !video.paused) video.pause();
      // Correct accumulated drift without starting a new seek at each timeupdate.
      const tolerance = video.paused || frame.paused ? 0.01 : 0.2;
      if (Math.abs(video.currentTime - frame.time) > tolerance) video.currentTime = frame.time;
      if (frame.paused || !video.paused || pending || blocked) return;
      pending = true;
      void video.play().catch((error: DOMException) => {
        if (!latest || latest.paused || error.name === "AbortError") return;
        blocked = true;
        onError(error.name === "NotAllowedError"
          ? t("投影先をクリックして動画の再生を許可してください。")
          : t("動画を取得できませんでした"));
      }).finally(() => { pending = false; });
    } catch {
      onError(t("動画を取得できませんでした"));
    }
  };
  const retry = () => {
    if (!blocked) return;
    blocked = false;
    apply();
  };
  video.addEventListener("loadedmetadata", apply);
  window.addEventListener("pointerdown", retry, true);
  window.addEventListener("keydown", retry, true);
  return {
    receive(frame: VideoFrame) {
      if (frame.paused || (frame.muted && !latest?.muted)) blocked = false;
      latest = frame;
      apply();
    },
    dispose() {
      latest = null;
      video.removeEventListener("loadedmetadata", apply);
      window.removeEventListener("pointerdown", retry, true);
      window.removeEventListener("keydown", retry, true);
      video.pause();
      video.inert = inert;
      video.controls = controls;
      video.autoplay = autoplay;
    },
  };
}
