import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { connectPresenterPointers } from "../../../src/adapters/browser/presenterPointers";
import { createKmarkModelViewerScope, readPresenterModel } from "../../../src/adapters/browser/browserModelRenderer";
import { resolveSampleMedia } from "../../../src/adapters/browser/browserSampleMedia";
import type { PresenterMouseBindingsPayload } from "../../../src/contracts/generated";

type Options = Parameters<typeof connectPresenterPointers>[1];

const defaults: PresenterMouseBindingsPayload = { left: "interact", middle: "laser", right: "select" };
const highlight = { x: .25, y: .25, width: .25, height: .25, shape: "ellipse" as const };
const mappings: PresenterMouseBindingsPayload[] = [
  defaults,
  { left: "interact", middle: "select", right: "laser" },
  { left: "laser", middle: "interact", right: "select" },
  { left: "laser", middle: "select", right: "interact" },
  { left: "select", middle: "interact", right: "laser" },
  { left: "select", middle: "laser", right: "interact" },
];
let cleanup: () => void;
afterEach(() => cleanup?.());

function mount(overrides: Partial<Options> = {}) {
  const root = document.body.appendChild(document.createElement("div"));
  root.style.cssText = "width:500px;height:250px;padding:20px";
  root.innerHTML = '<div class="preview-section__page-scale" style="width:400px;height:200px">'
    + '<a href="#skip">Link</a><video style="width:200px;height:48px"></video></div>';
  const paper = root.firstElementChild!;
  const link = root.querySelector("a")!;
  const video = root.querySelector("video")!;
  const onMenu = vi.fn((event: MouseEvent) => event.preventDefault());
  const onClick = vi.fn((event: MouseEvent) => event.preventDefault());
  root.addEventListener("contextmenu", onMenu);
  link.addEventListener("click", onClick);
  const onSelect = vi.fn(), onDraft = vi.fn(), onLaser = vi.fn(), onPan = vi.fn();
  const options: Options = {
    bindings: defaults, shape: "rectangle", laserMode: "hold", highlight: null, ...overrides,
    onSelect, onDraft, onLaser, onPan,
  };
  const pointer = connectPresenterPointers(root, options);
  cleanup = () => { pointer.dispose(); root.remove(); };
  const send = (name: string, button: number, x: number, y: number, target = paper, shiftKey = false) => {
    const rect = paper.getBoundingClientRect();
    const event = new PointerEvent(name, {
      pointerId: 41, pointerType: "mouse", isPrimary: true, button, shiftKey, bubbles: true, cancelable: true,
      clientX: rect.left + x, clientY: rect.top + y,
    });
    target.dispatchEvent(event);
    return event;
  };
  return { ...pointer, send, paper, link, video, onMenu, onClick, onSelect, onDraft, onLaser, onPan };
}

test.each(mappings)("left $left, middle $middle, right $right remain distinct", async bindings => {
  const { link, onMenu, onClick, onLaser, onSelect, onDraft, send } = mount({ bindings });
  const keys = ["left", "middle", "right"] as const;
  const interact = keys.findIndex(key => bindings[key] === "interact");
  const laser = keys.findIndex(key => bindings[key] === "laser");
  const select = keys.findIndex(key => bindings[key] === "select");

  // Real trusted events include Chromium's native contextmenu, click and auxclick.
  await userEvent.click(link, { button: keys[interact] });
  await userEvent.click(link, { button: keys[laser] });
  expect(onLaser.mock.calls[0][0]).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
  expect(onLaser).toHaveBeenLastCalledWith(null);
  await userEvent.click(link, { button: keys[select] });
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onSelect).not.toHaveBeenCalled();
  expect(onMenu).toHaveBeenCalledTimes(select === 2 ? 1 : 0);
  if (select !== 2) {
    send("pointerdown", 2, 75, 30, link, true);
    send("pointerup", 2, 75, 30, link, true);
  }
  expect(onMenu).toHaveBeenCalledTimes(1);
  expect(onMenu.mock.calls[0][0].target).toBe(link);

  send("pointerdown", select, 300, 100, link);
  send("pointermove", -1, 100, 50);
  const region = { x: 0.25, y: 0.25, width: 0.5, height: 0.25, shape: "rectangle" };
  expect(onDraft).toHaveBeenCalledWith(region);
  send("pointerup", select, 100, 50);
  expect(onDraft).toHaveBeenLastCalledWith(null);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(region);
  expect(onMenu).toHaveBeenCalledTimes(1);
});

test("5px threshold, interrupted selection, menu ordering and ellipse clipping", () => {
  const { send, onSelect, onMenu, onDraft, cancel } = mount({ shape: "ellipse" });
  send("pointerdown", 2, 50, 50);
  expect(send("contextmenu", 2, 51, 51).defaultPrevented).toBe(true);
  send("pointerup", 2, 52, 52);
  send("contextmenu", 2, 52, 52);
  expect(onMenu).toHaveBeenCalledTimes(1);

  send("pointerdown", 2, 0, 0);
  send("pointermove", -1, 3, 4);
  expect(onDraft.mock.lastCall?.[0].shape).toBe("ellipse");
  expect(cancel()).toBe(true);
  send("pointerup", 2, 0, 0);
  expect(cancel()).toBe(false);
  for (const interruption of ["lostpointercapture", "pointercancel", "blur"]) {
    send("pointerdown", 2, 90, 90);
    send("pointermove", -1, 150, 200);
    if (interruption === "blur") window.dispatchEvent(new Event("blur"));
    else send(interruption, 2, 150, 200);
    expect(onDraft).toHaveBeenLastCalledWith(null);
    send("pointerup", 2, 90, 90);
  }
  expect(onSelect).not.toHaveBeenCalled();
  expect(onMenu).toHaveBeenCalledTimes(1);

  send("pointerdown", 2, 100, 50);
  send("pointerup", 2, 420, 210);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith({ x: 0.25, y: 0.25, width: 0.75, height: 0.75, shape: "ellipse" });
});

test("a real captured drag inscribes a circle on non-square paper", async () => {
  const { paper, onSelect, onMenu } = mount({ bindings: mappings[4], shape: "circle" });
  await userEvent.dragAndDrop(paper, paper, {
    sourcePosition: { x: 50, y: 75 }, targetPosition: { x: 250, y: 175 },
  });
  expect(onSelect).toHaveBeenCalledExactlyOnceWith({ x: 0.25, y: 0.375, width: 0.25, height: 0.5, shape: "circle" });
  expect(onMenu).not.toHaveBeenCalled();
});

test("toggle laser survives leaving the page, resets on blur, then detaches on dispose", () => {
  const { send, onLaser, dispose } = mount({ laserMode: "toggle" });
  const click = () => { send("pointerdown", 1, 100, 50); send("pointerup", 1, 100, 50); };
  click();
  expect(onLaser).toHaveBeenLastCalledWith({ x: 0.25, y: 0.25 });
  send("pointermove", -1, 410, 50);
  expect(onLaser).toHaveBeenLastCalledWith(null);
  send("pointermove", -1, 200, 50);
  expect(onLaser).toHaveBeenLastCalledWith({ x: 0.5, y: 0.25 });
  click();
  expect(onLaser).toHaveBeenLastCalledWith(null);
  click();
  window.dispatchEvent(new Event("blur"));
  send("pointermove", -1, 200, 50);
  expect(onLaser).toHaveBeenLastCalledWith(null);
  click();
  dispose();
  click();
  expect(onLaser).toHaveBeenLastCalledWith(null);
});

test.each(mappings)("pan follows the selection binding ($left / $middle / $right) and filters tremor", bindings => {
  const { send, onMenu, onSelect, onDraft, onPan, cancel } = mount({ bindings, highlight });
  const button = [bindings.left, bindings.middle, bindings.right].indexOf("select");
  send("pointerdown", button, 100, 80);
  send("pointermove", -1, 103, 81);
  expect(onPan).not.toHaveBeenCalled();
  send("pointermove", -1, 150, 81);
  expect(onPan).toHaveBeenCalledExactlyOnceWith(.125, .25);
  for (const offset of [1, -1, 1, 0, -1]) send("pointermove", -1, 150 + offset, 80 + offset);
  expect(onPan).toHaveBeenCalledTimes(1);
  send("pointerup", button, 125, 55);
  expect(onPan).toHaveBeenLastCalledWith(.1875, .375);
  expect(onSelect).not.toHaveBeenCalled();
  expect(onMenu).not.toHaveBeenCalled();
  expect(onDraft).not.toHaveBeenCalled();
  send("pointerdown", button, 125, 55);
  expect(cancel()).toBe(false);
  send("pointerup", button, 85, 55);
  expect(onPan).toHaveBeenCalledTimes(2);
  send("pointerdown", 2, 115, 55);
  send("pointerup", 2, 118, 56);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(null);
});

test("zoom consumes right click, while Shift+right operates the remapped tool", () => {
  const { send, paper, onMenu, onLaser, onSelect } = mount({ bindings: mappings[4], highlight });
  send("pointerdown", 0, 20, 20);
  send("pointerup", 0, 40, 40);
  send("pointerdown", 2, 200, 100, paper, true);
  expect(onLaser).toHaveBeenLastCalledWith({ x: 0.5, y: 0.5 });
  send("pointerup", 2, 200, 100, paper, true);
  expect(onLaser).toHaveBeenLastCalledWith(null);
  send("pointerdown", 2, 100, 100);
  send("pointerup", 2, 140, 140);
  expect(onSelect).not.toHaveBeenCalled();
  send("pointerdown", 2, 100, 100);
  send("pointerup", 2, 100, 100);
  send("contextmenu", 2, 100, 100);
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(null);
  expect(onMenu).not.toHaveBeenCalled();
});

test("remapped interaction plays and seeks video, leaving Shift+left for native controls", async () => {
  const { send, video } = mount({ bindings: mappings[2] });
  const play = vi.spyOn(video, "play").mockResolvedValue();
  Object.defineProperty(video, "duration", { value: 10 });
  await userEvent.click(video, { button: "middle" });
  expect(play).toHaveBeenCalledTimes(1);
  const pos = video.getBoundingClientRect().left - video.parentElement!.getBoundingClientRect().left;
  send("pointerdown", 1, pos + 5, 10, video);
  send("pointerup", 1, pos + 100, 10, video);
  expect(video.currentTime).toBeCloseTo(5, 1);
  expect(send("pointerdown", 0, 20, 10, video, true).defaultPrevented).toBe(false);
});

test.each(["middle", "right"] as const)("remapped %s drag orbits the model without panning", async button => {
  const { paper, onMenu } = mount({ bindings: button === "middle" ? mappings[2] : mappings[3] });
  paper.innerHTML = resolveSampleMedia('<div class="kmark-model-viewer" style="width:180px;height:150px" '
    + 'data-kmark-model-display-src="kmark-dummy:gears.glb"><span class="kmark-model-canvas"></span></div>');
  const model = paper.firstElementChild as HTMLElement;
  const scope = createKmarkModelViewerScope(model.parentElement!, {
    forceEagerLoading: true, persistCameraSnapshots: false, restoreCameraSnapshots: false,
  });
  try {
    scope.sync();
    await vi.waitFor(() => expect(model.dataset.kmarkModelState).toBe("ready"), { timeout: 10000 });
    const canvas = model.querySelector("canvas")!;
    const initial = readPresenterModel(model)!;
    // Use the actual captured pointer established by the trusted Chromium click.
    canvas.addEventListener("pointerdown", event => {
      canvas.dispatchEvent(new PointerEvent("pointermove", {
        bubbles: true, pointerId: event.pointerId, pointerType: "mouse", buttons: event.buttons,
        clientX: event.clientX + 25, clientY: event.clientY, button: -1,
      }));
    }, { once: true });
    await userEvent.click(canvas, { button });
    const updated = readPresenterModel(model)!;
    expect(updated.position).not.toEqual(initial.position);
    expect(updated.target).toEqual(initial.target);
    expect(onMenu).not.toHaveBeenCalled();
  } finally {
    scope.dispose();
  }
});
