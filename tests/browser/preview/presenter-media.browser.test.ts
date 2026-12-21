import { expect, test, vi } from "vitest";
import {
  createKmarkModelViewerScope,
  readPresenterModel,
  renderKmarkModelViewerNow,
  resetKmarkModelViewerCamera,
} from "../../../src/adapters/browser/browserModelRenderer";
import { resolveSampleMedia, sampleMovieUrl } from "../../../src/adapters/browser/browserSampleMedia";
import { prepareKmarkVideoPosterFrame } from "../../../src/adapters/browser/browserVideoPosterFrame";
import { connectPresenterMedia, presenterLaser } from "../../../src/adapters/browser/presenterMedia";
import type { PresenterMediaPayload } from "../../../src/contracts/generated";

const page = { index: 3, generation: 7 };
const options = { ...page, role: "audience" as const, send: () => {}, onError: vi.fn() };
const wait = { timeout: 10000 };

test("a release cancels queued laser motion and late frames cannot revive the dot", async () => {
  const display = vi.fn();
  const receive = connectPresenterMedia(document.createElement("div"), { ...options, onLaser: display });
  const frames: PresenterMediaPayload[] = [];
  const cursor = presenterLaser({ color: "#F06423", mode: "hold", size: 24 }, () => {}, (state, sequence) => {
    const frame = { ...page, state, sequence, occurrence: 0 };
    frames.push(frame);
    receive.receive(frame);
  });
  const clock = vi.spyOn(performance, "now").mockReturnValue(100);
  try {
    cursor.move({x: 0, y: 0.2});
    expect(display).toHaveBeenLastCalledWith({x: 0, y: 0.2, size: 24, color: "#F06423"});
    for (let i = 0; i < 100; i++) cursor.move({x: i / 100, y: 1});
    expect(frames).toHaveLength(1);
    clock.mockReturnValue(117);
    await vi.waitFor(() => expect(frames).toHaveLength(2));
    expect(display).toHaveBeenLastCalledWith({x: 0.99, y: 1, size: 24, color: "#F06423"});
    cursor.move({x: 0.5, y: 0.5});
    cursor.move(null);
    expect(display).toHaveBeenLastCalledWith(null);
    receive.receive(frames[0]);
    receive.receive({...frames[0], sequence: 100000, generation: page.generation - 1});
    receive.receive({...frames[0], sequence: 100001, index: page.index + 1});
    await new Promise(resolve => setTimeout(resolve, 30));
    expect(display).toHaveBeenCalledTimes(3);
    expect(display).toHaveBeenLastCalledWith(null);
  } finally {
    clock.mockRestore();
    cursor.dispose();
    receive.dispose();
  }
});

function mount(html: string) {
  const root = document.createElement("div");
  root.innerHTML = resolveSampleMedia(html);
  document.body.append(root);
  return root;
}

test("projected players follow independent controls, including a paused seek before metadata", async () => {
  const local = mount('<video controls muted></video><video controls muted></video>');
  const remote = mount('<video controls muted></video><video controls muted data-kmark-video-poster-time="0.2"></video>');
  const [first, second] = Array.from(local.querySelectorAll("video"));
  const [a, b] = Array.from(remote.querySelectorAll("video"));
  const cleanupPoster = prepareKmarkVideoPosterFrame(b);
  const audience = connectPresenterMedia(remote, options);
  const frames: PresenterMediaPayload[] = [];
  const presenter = connectPresenterMedia(local, {
    ...options, role: "presenter", send(media) {
      frames.push(media);
      audience.receive(media);
    },
  });
  try {
    expect(frames.map(frame => frame.occurrence)).toEqual([0, 1]);
    expect(a.controls).toBe(false);
    expect(b.inert).toBe(true);
    first.src = second.src = sampleMovieUrl;
    await vi.waitFor(() => expect(second.readyState).toBeGreaterThanOrEqual(2), wait);
    second.volume = 0.35;
    second.playbackRate = 0.75;
    second.currentTime = 0.4;
    presenter.resend();
    a.src = b.src = sampleMovieUrl;
    await vi.waitFor(() => expect(b.currentTime).toBeCloseTo(0.4, 1), wait);
    expect(b.volume).toBe(0.35);
    expect(b.playbackRate).toBe(0.75);
    expect(a.volume).toBe(1);
    await second.play();
    await vi.waitFor(() => expect(b.paused).toBe(false), wait);
    expect(a.paused).toBe(true);
    expect(b.dataset.kmarkVideoPosterPlaybackStarted).toBe("true");
    second.pause();
    second.currentTime = 0.3;
    second.muted = false;
    await vi.waitFor(() => {
      expect(b.paused).toBe(true);
      expect(b.currentTime).toBeCloseTo(0.3, 1);
      expect(b.muted).toBe(false);
    }, wait);
    const stale = frames[1];
    audience.receive(stale);
    audience.receive({ ...stale, sequence: 100000, generation: page.generation - 1 });
    audience.receive({ ...stale, sequence: 100001, index: page.index - 1 });
    if (stale.state.kind !== "video") throw new Error("Expected video");
    audience.receive({ ...stale, sequence: 100002, state: { ...stale.state, volume: Number.NaN } });
    expect(b.volume).toBe(0.35);
    second.volume = 0.75;
    presenter.resend();
    expect(b.volume).toBe(0.75);
    presenter.dispose();
    const count = frames.length;
    presenter.resend();
    expect(frames).toHaveLength(count);
    audience.dispose();
    audience.receive({ ...stale, sequence: 100002 });
    expect(b.volume).toBe(0.75);
    expect(b.controls).toBe(true);
    expect(b.inert).toBe(false);
    expect(options.onError).not.toHaveBeenCalled();
  } finally {
    cleanupPoster();
    presenter.dispose();
    audience.dispose();
    local.remove();
    remote.remove();
  }
});

test("an engine without Web Audio mutes local output only for the projection", () => {
  const root = mount("<video></video>");
  const video = root.querySelector("video")!;
  const frames: PresenterMediaPayload[] = [];
  const source = vi.spyOn(AudioContext.prototype, "createMediaElementSource").mockImplementation(() => {
    throw new DOMException("", "NotSupportedError");
  });
  const presenter = connectPresenterMedia(root, { ...options, role: "presenter", send: frame => frames.push(frame) });
  try {
    expect(video.muted).toBe(true);
    expect(frames[0].state).toMatchObject({ muted: false });
    presenter.dispose();
    expect(video.muted).toBe(false);
  } finally {
    presenter.dispose();
    source.mockRestore();
    root.remove();
  }
});

test("blocked playback waits for a gesture and retries only the latest frame", async () => {
  const root = mount('<video muted></video>');
  const video = root.querySelector("video")!;
  const onError = vi.fn();
  const audience = connectPresenterMedia(root, { ...options, onError });
  const play = vi.spyOn(video, "play").mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
  const state = { kind: "video" as const, paused: false, muted: true, played: true, time: 0, rate: 1, volume: 1 };
  try {
    video.src = sampleMovieUrl;
    await vi.waitFor(() => expect(video.readyState).toBeGreaterThanOrEqual(2), wait);
    audience.receive({ ...page, state, sequence: 2, occurrence: 0 });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    audience.receive({ ...page, state: { ...state, time: 0.4 }, sequence: 4, occurrence: 0 });
    expect(play).toHaveBeenCalledOnce();
    window.dispatchEvent(new PointerEvent("pointerdown"));
    expect(play).toHaveBeenCalledTimes(2);
    expect(video.paused).toBe(false);
    expect(video.currentTime).toBeCloseTo(0.4, 1);
  } finally {
    audience.dispose();
    play.mockRestore();
    root.remove();
  }
});

test("the newest camera and turntable pose survives lazy loading, holds until updated and follows reset", async () => {
  const model = '<div class="kmark-model-viewer" style="width:150px;height:140px" '
    + 'data-kmark-model-display-src="kmark-dummy:gears.glb" data-kmark-model-auto-rotate="true" '
    + 'data-kmark-model-turn-table="true"><span class="kmark-model-canvas"></span></div>';
  const local = mount(model);
  const remote = mount(model);
  const source = local.firstElementChild as HTMLElement;
  const target = remote.firstElementChild as HTMLElement;
  const settings = { forceEagerLoading: true, persistCameraSnapshots: false, restoreCameraSnapshots: false };
  const localScope = createKmarkModelViewerScope(local, settings);
  const remoteScope = createKmarkModelViewerScope(remote, settings);
  const audience = connectPresenterMedia(remote, options);
  const frames: PresenterMediaPayload[] = [];
  const presenter = connectPresenterMedia(local, {
    ...options, role: "presenter", send: media => frames.push(media),
  });
  try {
    localScope.sync();
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(1), wait);
    const first = frames[0];
    const last = frames[frames.length - 1];
    if (first.state.kind !== "model" || last.state.kind !== "model") throw new Error("Expected two camera frames");
    expect(last.state.rotation).not.toEqual(first.state.rotation);
    expect(last.state.position).not.toEqual(first.state.position);
    audience.receive(last);
    audience.receive(first);
    remoteScope.sync();
    await vi.waitFor(() => expect(target.dataset.kmarkModelState).toBe("ready"), wait);
    expect(readPresenterModel(target)).toEqual(last.state);
    renderKmarkModelViewerNow(target);
    expect(readPresenterModel(target)).toEqual(last.state);
    expect(resetKmarkModelViewerCamera(source)).toBe(true);
    presenter.resend();
    audience.receive(frames[frames.length - 1]);
    renderKmarkModelViewerNow(target);
    expect(readPresenterModel(target)).toEqual(readPresenterModel(source));
    expect(target.inert).toBe(true);
    const held = readPresenterModel(target);
    audience.dispose();
    expect(target.inert).toBe(false);
    await vi.waitFor(() => expect(readPresenterModel(target)).not.toEqual(held), wait);
  } finally {
    presenter.dispose();
    audience.dispose();
    localScope.dispose();
    remoteScope.dispose();
    local.remove();
    remote.remove();
  }
});
