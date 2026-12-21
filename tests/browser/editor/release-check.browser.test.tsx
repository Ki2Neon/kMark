import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import { getUiLanguage, setUiLanguage, t } from "../../../src/i18n";
import { checkForUpdates } from "../../../src/adapters/browser/releaseCheck";

const originalLanguage = getUiLanguage();
const endpoint = "https://api.github.com/repos/Ki2Neon/kMark/releases/latest";
const response = (tag: string, prerelease = false) => Response.json({
  tag_name: tag, prerelease, draft: false, html_url: "https://example.com/untrusted",
});

afterEach(() => {
  vi.restoreAllMocks();
  setUiLanguage(originalLanguage);
});

test("sidebar help and About stay offline until the user requests a release check", async () => {
  setUiLanguage("ja");
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  const fetchLocal = window.fetch.bind(window);
  const requests: RequestInit[] = [];
  let finish!: (value: Response) => void;
  vi.spyOn(window, "fetch").mockImplementation((input, init) => {
    if (String(input) !== endpoint) return fetchLocal(input, init);
    requests.push(init ?? {});
    return new Promise<Response>(resolve => { finish = resolve; });
  });
  try {
    flushSync(() => root.render(<App />));
    await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10000 });
    await userEvent.click(host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
    await userEvent.click(host.querySelector<HTMLButtonElement>('[data-menu-tab="help"]')!);
    const group = host.querySelector<HTMLElement>('.menu-quick[role="group"][aria-label="ヘルプ"]')!;
    expect([...group.querySelectorAll("button span")].map(node => node.textContent))
      .toEqual(["説明書", "キーボードショートカット", "更新の確認", "kMarkについて", "著作権とライセンス"]);
    const about = group.querySelector<HTMLButtonElement>(".menu-about")!;
    const check = group.querySelector<HTMLButtonElement>(".menu-check-updates")!;
    await userEvent.click(about);
    await vi.waitFor(() => expect(group.textContent).toContain("Web版 · "));
    expect(group.textContent).toContain("作者 · Ki2Neon");
    expect(group.textContent).toContain("著作権者 · © 2026 Ki2Neon");
    expect(group.textContent).not.toContain("1.0.0");
    expect(requests).toHaveLength(0);
    await userEvent.click(check);
    expect(check.disabled).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
    finish(response("v0.0.20"));
    const status = group.querySelector('[role="status"]')!;
    await vi.waitFor(() => expect(status.textContent).toContain("v0.0.20"));
    expect(check.disabled).toBe(false);
    expect(status.querySelector("a")?.href).toBe("https://github.com/Ki2Neon/kMark/releases/latest");
    for (const language of ["en", "zh", "ko", "ja"] as const) {
      flushSync(() => setUiLanguage(language));
      expect(about.textContent).toBe(t("kMarkについて"));
      expect(check.textContent).toBe(t("更新の確認"));
      expect(status.textContent).toContain(t("デスクトップ版の最新の正式版は {tag}").replace("{tag}", "v0.0.20"));
    }
    await userEvent.fill(host.querySelector<HTMLInputElement>(".menu-section__search-input")!, "Ki2Neon");
    expect(group.querySelector(".menu-about")).not.toBeNull();
    expect(group.querySelector(".menu-check-updates")).toBeNull();
    expect(requests).toHaveLength(1);
  } finally {
    flushSync(() => root.unmount());
    host.remove();
  }
});

test("browser adapter distinguishes unavailable, invalid and throttled releases", async () => {
  const request = vi.spyOn(window, "fetch");
  for (const [status, expected] of [[404, "noRelease"], [429, "rateLimited"], [500, "serviceError"]] as const) {
    request.mockResolvedValueOnce(new Response("", { status }));
    expect(await checkForUpdates()).toEqual({ status: expected });
  }
  for (const invalid of [response("v1.0.0", true), response("v1.0.bad"), new Response("{"), new Response("x".repeat(1024 * 1024 + 1))]) {
    request.mockResolvedValueOnce(invalid);
    expect(await checkForUpdates()).toEqual({ status: "invalidResponse" });
  }
  request.mockRejectedValueOnce(new TypeError("offline"));
  expect(await checkForUpdates()).toEqual({ status: "networkError" });
});
