import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import App from "../../../src/App";
import { getUiLanguage, setUiLanguage, t } from "../../../src/i18n";
import { LicenseDialog } from "../../../src/ui/components/LicenseDialog";

const initialLanguage = getUiLanguage();
let cleanup = () => {};
afterEach(() => { cleanup(); vi.restoreAllMocks(); setUiLanguage(initialLanguage); });

function mount(app = false) {
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  cleanup = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(app ? <App /> : <LicenseDialog onClose={() => {}} />));
  return host;
}

test("the sidebar opens the real bundled notices in all UI languages and restores focus on Escape", async () => {
  const host = mount(true);
  await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10000 });
  await userEvent.click(host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
  const menuSearch = host.querySelector<HTMLInputElement>(".menu-section__search-input")!;
  await userEvent.fill(menuSearch, "MIT");
  const open = host.querySelector<HTMLButtonElement>(".menu-licenses")!;
  await userEvent.click(open);
  const dialog = host.querySelector<HTMLDialogElement>("dialog.license-dialog[open]")!;
  const search = dialog.querySelector<HTMLInputElement>("input")!;
  expect(document.activeElement).toBe(search);
  await vi.waitFor(() => expect(dialog.querySelector("pre")?.textContent).toContain("MIT License"), { timeout: 10000 });
  const selector = dialog.querySelector<HTMLSelectElement>("select")!;
  expect(selector.options.length).toBeGreaterThan(1);
  for (const option of [...selector.options]) {
    flushSync(() => {
      selector.value = option.value;
      selector.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(dialog.querySelector("[role=alert]"), option.value).toBeNull();
    expect(dialog.querySelector("pre")?.textContent?.trim().length, option.value).toBeGreaterThan(0);
  }
  for (const language of ["en", "zh", "ko", "ja"] as const) {
    flushSync(() => setUiLanguage(language));
    expect(dialog.querySelector("h2")?.textContent).toBe(t("著作権とライセンス"));
    expect(open.textContent).toBe(t("著作権とライセンス"));
    expect(search.placeholder).toBe(t("名前とライセンス全文を検索"));
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
  }
  selector.focus();
  await userEvent.keyboard("{Control>}f{/Control}");
  expect(document.activeElement).toBe(search);
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(host.querySelector(".license-dialog")).toBeNull());
  expect(document.activeElement).toBe(open);
  expect(menuSearch.value).toBe("MIT");
});

test("literal cross-file search moves to each hit and leaves license text intact", async () => {
  const first = "a+b. License\nFirst";
  const second = "Second\n<img src='not-a-link'>\nA+B.\nA+B.";
  const files = [{ file: "first.txt", title: "First title" }, { file: "second.txt", title: "Second title" }];
  const loads = vi.spyOn(window, "fetch").mockImplementation(async input => {
    const name = String(input).split("/").pop();
    return name === "index.json" ? Response.json({ files }) : new Response(name === "first.txt" ? first : second);
  });
  const host = mount();
  const search = host.querySelector<HTMLInputElement>("input")!;
  const text = () => host.querySelector("pre")?.textContent;
  await vi.waitFor(() => expect(text()).toBe(first));
  await userEvent.fill(search, "A+B.");
  expect(host.querySelector("mark")?.textContent).toBe("a+b.");
  expect(host.querySelector("output")?.textContent).toBe("1 / 3");
  await userEvent.keyboard("{Enter}");
  expect(text()).toBe(second);
  expect(host.querySelector("img")).toBeNull();
  expect(host.querySelector("output")?.textContent).toBe("2 / 3");
  await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
  expect(text()).toBe(first);
  await userEvent.fill(search, "second title");
  expect(text()).toBe(second);
  await userEvent.fill(search, "missing text");
  expect(host.querySelector("[role=status]")?.textContent).toBe(t("一致するライセンスなし"));
  expect(loads).toHaveBeenCalledTimes(3);
});

test("rejects untrusted paths, handles a missing file, and retries without closing", async () => {
  const files = [{ file: "../outside.txt", title: "Invalid" }];
  const loads = vi.spyOn(window, "fetch").mockImplementation(async input =>
    String(input).endsWith("/index.json") ? Response.json({ files })
      : new Response("<html>fallback</html>", { headers: { "content-type": "text/html" } }));
  const host = mount();
  const retry = () => host.querySelector<HTMLButtonElement>("[role=alert] button")!;
  await vi.waitFor(() => expect(retry()).not.toBeNull());
  expect(loads).toHaveBeenCalledTimes(1);
  files[0] = { file: "local.txt", title: "Local" };
  await userEvent.click(retry());
  await vi.waitFor(() => expect(host.querySelector("[role=alert]")?.textContent).toContain("local.txt"));
  expect(loads).toHaveBeenCalledTimes(3);
  expect(loads.mock.calls.every(([url, init]) => new URL(String(url)).origin === location.origin && init?.redirect === "error")).toBe(true);
  loads.mockImplementation(async input => String(input).endsWith("/index.json")
    ? Response.json({ files }) : new Response("Recovered"));
  await userEvent.click(retry());
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toBe("Recovered"));
});

test("the two bundled PlantUML sources are readable as text, without executing directives or allowing other paths", async () => {
  const files = [{ file: "plantuml-sources/other.puml.txt", title: "Invalid" }];
  const source = "!include https://example.invalid/test.puml\n<img src='not-a-link'>";
  const loads = vi.spyOn(window, "fetch").mockImplementation(async input =>
    String(input).endsWith("/index.json") ? Response.json({ files }) : new Response(source));
  const host = mount();
  const retry = () => host.querySelector<HTMLButtonElement>("[role=alert] button")!;
  await vi.waitFor(() => expect(retry()).not.toBeNull());
  expect(loads).toHaveBeenCalledTimes(1);
  files[0] = { file: "plantuml-sources/AdaML.puml.txt", title: "AdaML" };
  files.push({ file: "plantuml-sources/example.puml.txt", title: "Example" });
  await userEvent.click(retry());
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toBe(source));
  expect(host.querySelectorAll("option")).toHaveLength(2);
  expect(host.querySelector("img")).toBeNull();
  expect(loads).toHaveBeenCalledTimes(4);
});
