import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { afterEach, test, vi } from "vitest";
import { watchProgress } from "../../tools/run-browser-tests.mjs";

afterEach(() => vi.useRealTimers());

test("a stalled browser run identifies unfinished files and the last running case", () => {
  vi.useFakeTimers();
  const child = new EventEmitter();
  const reports = [];
  const stop = watchProgress(child, report => reports.push(report));
  const event = (file, phase, test) => child.emit("message", { type: "kmark-browser", file, phase, test });
  event("other.ts", "start");
  event("catalog.ts", "queued");
  event("other.ts", "end");
  vi.advanceTimersByTime(290_000);
  event("catalog.ts", "start");
  event("catalog.ts", "running", "render examples");
  vi.advanceTimersByTime(299_999);
  child.emit("message", { type: "console" });
  assert.equal(reports.length, 0);
  vi.advanceTimersByTime(1);
  assert.equal(reports.length, 1);
  const { pending, lastEvent } = reports[0];
  assert.deepEqual(pending, [lastEvent]);
  assert.equal(lastEvent.file, "catalog.ts");
  assert.equal(lastEvent.test, "render examples");
  stop();
});

test("a startup hang times out before collection and a completed run releases its timer", () => {
  vi.useFakeTimers();
  const child = new EventEmitter();
  const reports = [];
  const stop = watchProgress(child, report => reports.push(report));
  vi.advanceTimersByTime(300_000);
  assert.equal(reports[0].lastEvent, null);
  stop();
  watchProgress(child, report => reports.push(report))();
  vi.advanceTimersByTime(300_000);
  assert.equal(reports.length, 1);
  assert.equal(child.listenerCount("message"), 0);
});
