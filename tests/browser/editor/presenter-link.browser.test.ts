import { expect, test, vi } from "vitest";
import { PresenterLink } from "../../../src/infra/presenterLink";

test("concurrent presentation channels isolate control traffic and media by document and role", async () => {
  function session() {
    const id = crypto.randomUUID().replace(/-/gu, "");
    const owner: string[] = [];
    const screen: string[] = [];
    const editor = new PresenterLink(id, "editor", message => owner.push(message.type));
    const presenter = new PresenterLink(id, "presenter", () => {});
    const audience = new PresenterLink(id, "audience", message => {
      screen.push(message.type === "link" ? message.url ?? "closed" : message.type);
    });
    editor.listenMedia(media => owner.push(media.state.kind));
    audience.listenMedia(media => screen.push(media.state.kind));
    return {
      owner, screen, presenter,
      dispose() { editor.dispose(); presenter.dispose(); audience.dispose(); },
    };
  }

  const a = session();
  const b = session();
  try {
    await a.presenter.send("audience", { type: "link", url: "https://example.invalid/" });
    await a.presenter.sendMedia({
      generation: 1, index: 0, occurrence: 0, sequence: 1,
      state: { kind: "video", time: 1, rate: 1, muted: false, volume: 1, paused: false, played: true },
    });
    await a.presenter.send("editor", { type: "presenterReady" });
    await b.presenter.send("audience", { type: "link", url: null });
    await b.presenter.send("editor", { type: "presenterClosed" });
    await vi.waitFor(() => {
      expect(a.owner).toEqual(["presenterReady"]);
      expect(a.screen).toEqual(["https://example.invalid/", "video"]);
      expect(b.owner).toEqual(["presenterClosed"]);
      expect(b.screen).toEqual(["closed"]);
    });
  } finally {
    a.dispose();
    b.dispose();
  }
});
