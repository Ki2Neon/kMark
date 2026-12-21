import { beforeEach, expect, test, vi } from "vitest";
import {
  defaultPresenterPreferences,
  loadPresenterPreferences,
  updatePresenterPreferences,
} from "../../../src/infra/presenterPreferences";
import { subscribeStateStorageIssues, type StateStorageIssue } from "../../../src/infra/stateRecovery";

let sandbox: FileSystemDirectoryHandle;
const issues: StateStorageIssue[] = [];

beforeEach(async () => {
  const storage = await navigator.storage.getDirectory();
  sandbox = await storage.getDirectoryHandle("presenter-test-" + crypto.randomUUID(), { create: true });
  const getDirectory = vi.spyOn(navigator.storage, "getDirectory").mockResolvedValue(sandbox);
  issues.length = 0;
  const unsubscribe = subscribeStateStorageIssues(issue => issues.push(issue));
  return async () => {
    unsubscribe();
    getDirectory.mockRestore();
    await storage.removeEntry(sandbox.name, { recursive: true });
  };
});

test("queued dock, list and timer edits preserve one another across opens", async () => {
  const { layout } = await loadPresenterPreferences();
  const changed = { ...layout, hidden: ["timer" as const] };
  const saved = Promise.all([
    updatePresenterPreferences({ layout: changed }),
    updatePresenterPreferences({ listLayout: "horizontal", size: "large" }),
    updatePresenterPreferences({ listLayout: "grid", mode: "down", duration: 75 }),
  ]);
  const nextWindow = await loadPresenterPreferences();
  expect(nextWindow).toEqual((await saved)[2]);
  expect(nextWindow).toMatchObject({
    layout: changed, mode: "down", duration: 75, size: "large", listLayout: "grid",
  });
  expect(await updatePresenterPreferences({ layout })).toEqual({ ...nextWindow, layout });
});

test("old dock settings survive migration, pointer customization and a pointer-only reset", async () => {
  const state = await sandbox.getDirectoryHandle("kmark-state", { create: true });
  const file = await state.getFileHandle("presenter-preferences.slot-0.json", { create: true });
  const writer = await file.createWritable();
  const payload = {
    layout: {
      root: {
        kind: "split", axis: "horizontal", weights: [6100, 3900],
        children: [
          { kind: "tabs", panels: ["current", "timer"], active: "current" },
          { kind: "tabs", panels: ["slides"], active: "slides" },
        ],
      },
      hidden: ["slides"],
    },
    listLayout: "grid", listMode: "numbers", size: "large", fit: "width", mode: "down", duration: 85,
  };
  await writer.write(JSON.stringify({ schemaVersion: 1, revision: 5, payload }));
  await writer.close();

  const first = await loadPresenterPreferences();
  const { highlight, laser, bindings } = defaultPresenterPreferences();
  expect(first).toMatchObject({
    ...payload, highlight, laser, bindings,
    layout: { hidden: ["slides", "comments"], root: { weights: payload.layout.root.weights } },
  });
  const changed = await updatePresenterPreferences({
    highlight: { ...highlight, durationMs: 0, respectReducedMotion: true, shape: "ellipse" },
    laser: { size: 64, color: "#88bbFF", mode: "toggle" },
    bindings: { left: "laser", middle: "select", right: "interact" },
  });
  expect(changed.highlight.shape).toBe("ellipse");
  expect(changed.highlight.respectReducedMotion).toBe(true);
  expect(changed.laser.color).toBe("#88bbFF");
  expect(changed.bindings.left).toBe("laser");
  await expect(updatePresenterPreferences({ bindings: { ...bindings, middle: bindings.left } })).rejects.toBeDefined();
  expect(await loadPresenterPreferences()).toEqual(changed);
  expect(await updatePresenterPreferences({ highlight, laser, bindings })).toEqual(first);
  expect(issues).toEqual([]);
});

test("a malformed dock layout recovers the previous generation, but a future schema blocks writes", async () => {
  const first = await updatePresenterPreferences({ listMode: "numbers" });
  const next = await updatePresenterPreferences({ fit: "width" });
  const state = await sandbox.getDirectoryHandle("kmark-state");
  const writeSlot = async (schemaVersion: number, payload: unknown) => {
    const file = await state.getFileHandle("presenter-preferences.slot-1.json", { create: true });
    const writer = await file.createWritable();
    await writer.write(JSON.stringify({ schemaVersion, revision: 2, payload }));
    await writer.close();
    return file;
  };
  await writeSlot(1, { ...next, layout: { ...next.layout, hidden: ["timer", "timer"] } });
  expect(await loadPresenterPreferences()).toEqual(first);
  expect(issues.some(issue => !issue.fatal)).toBe(true);
  const newer = await writeSlot(99, next);
  const before = await (await newer.getFile()).text();
  await expect(updatePresenterPreferences({ fit: "page" })).rejects.toThrow();
  expect(issues.some(issue => issue.fatal)).toBe(true);
  expect(await (await newer.getFile()).text()).toEqual(before);

  await writeSlot(1, next);
  expect(await updatePresenterPreferences({ mode: "down" })).toEqual({ ...next, mode: "down" });
});
