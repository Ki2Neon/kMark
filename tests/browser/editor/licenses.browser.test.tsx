import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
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

function choose(select: HTMLSelectElement, value: string) {
  flushSync(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

test("the sidebar opens the real bundled notices in all UI languages and restores focus on Escape", async () => {
  const host = mount(true);
  await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10000 });
  await userEvent.click(host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
  const menuSearch = host.querySelector<HTMLInputElement>(".menu-section__search-input")!;
  for (const keyword of ["利用規約", "プライバシー", "terms of use", "privacy", "MIT"]) {
    await userEvent.fill(menuSearch, keyword);
    expect(host.querySelector(".menu-licenses"), keyword).not.toBeNull();
  }
  const open = host.querySelector<HTMLButtonElement>(".menu-licenses")!;
  await userEvent.click(open);
  const dialog = host.querySelector<HTMLDialogElement>("dialog.license-dialog[open]")!;
  const search = dialog.querySelector<HTMLInputElement>("input")!;
  expect(document.activeElement).toBe(search);
  await vi.waitFor(() => expect(dialog.querySelector("pre")?.textContent).toContain("MIT License"), { timeout: 10000 });
  const selector = dialog.querySelector<HTMLSelectElement>(".license-dialog__documents")!;
  expect(selector.value).toBe("kmark.txt");
  expect(selector.options.length).toBeGreaterThan(1);
  for (const option of [...selector.options]) {
    choose(selector, option.value);
    expect(dialog.querySelector("[role=alert]"), option.value).toBeNull();
    expect(dialog.querySelector("pre")?.textContent?.trim().length, option.value).toBeGreaterThan(0);
  }
  for (const language of ["en", "zh", "ko", "vi", "ja"] as const) {
    flushSync(() => setUiLanguage(language));
    expect(dialog.querySelector("h2")?.textContent).toBe(t("著作権とライセンス"));
    expect(open.textContent).toBe(t("著作権とライセンス"));
    expect(search.placeholder).toBe(t("文書名と全文を検索"));
    expect(dialog.querySelector('[data-kind="terms"]')?.textContent).toBe(t("利用規約と免責事項"));
    expect(dialog.querySelector('[data-kind="privacy"]')?.textContent).toBe(t("プライバシーポリシー"));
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

test("Vietnamese UI opens the bundled English policies without changing the display language", async () => {
  setUiLanguage("vi");
  const host = mount();
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toContain("MIT License"), { timeout: 10000 });
  for (const kind of ["terms", "privacy"]) {
    await userEvent.click(host.querySelector<HTMLButtonElement>('[data-kind="' + kind + '"]')!);
    expect(host.querySelector<HTMLSelectElement>(".license-dialog__documents")?.value).toBe(kind + "-en.txt");
    expect(getUiLanguage()).toBe("vi");
  }
});

test("the two shortcuts switch between all ten local translations without changing the app language", async () => {
  setUiLanguage("zh");
  const host = mount();
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toContain("MIT License"), { timeout: 10000 });
  const documents = host.querySelector<HTMLSelectElement>(".license-dialog__documents")!;
  const languages = host.querySelector<HTMLSelectElement>(".license-dialog__language")!;
  const locales = ["ja", "en", "zh-CN", "zh-TW", "ko", "es", "fr", "de", "pt-BR", "ru"];
  expect([...languages.options].map(option => option.value)).toEqual(locales);
  expect(languages.value).toBe("zh-CN");
  expect(languages.labels?.[0].querySelector("span")?.textContent).toBe(t("文書の言語"));
  const terms = host.querySelector<HTMLButtonElement>('[data-kind="terms"]')!;
  const privacy = host.querySelector<HTMLButtonElement>('[data-kind="privacy"]')!;
  await userEvent.click(terms);
  expect(documents.value).toBe("terms-zh-CN.txt");
  for (const lang of locales) {
    choose(languages, lang);
    expect(documents.value).toBe(`terms-${lang}.txt`);
    expect(host.querySelector("pre")?.lang).toBe(lang);
    flushSync(() => privacy.click());
    expect(documents.value).toBe(`privacy-${lang}.txt`);
    expect(privacy.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("pre")?.lang).toBe(lang);
    expect(host.querySelector("[role=alert]")).toBeNull();
    flushSync(() => terms.click());
  }
  choose(documents, "privacy-pt-BR.txt");
  expect(languages.value).toBe("pt-BR");
  choose(languages, "zh-TW");
  expect(documents.value).toBe("privacy-zh-TW.txt");
  expect(getUiLanguage()).toBe("zh");
  expect(document.documentElement.lang).toBe("zh-CN");
  const { innerWidth, innerHeight } = window;
  try {
    await page.viewport(320, 640);
    const dialog = host.querySelector("dialog")!;
    for (const lang of ["ja", "en", "zh", "ko", "vi"] as const) {
      flushSync(() => setUiLanguage(lang));
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
      expect(languages.value).toBe("zh-TW");
    }
  } finally {
    await page.viewport(innerWidth, innerHeight);
  }
});

test("search navigation synchronizes the policy language and shortcuts recover from an empty search", async () => {
  const files = [
    { file: "kmark.txt", title: "MIT" },
    { file: "terms-fr.txt", title: "Conditions", lang: "fr", kind: "terms" },
    { file: "privacy-de.txt", title: "Datenschutz", lang: "de", kind: "privacy" },
    { file: "terms-de.txt", title: "Bedingungen", lang: "de", kind: "terms" },
  ];
  const loads = vi.spyOn(window, "fetch").mockImplementation(async input => {
    const file = String(input).split("/").pop();
    if (file === "index.json") return Response.json({ files });
    return new Response(file === "terms-fr.txt" || file === "privacy-de.txt" ? "Cross-file match" : file);
  });
  const host = mount();
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toBe("kmark.txt"));
  const search = host.querySelector<HTMLInputElement>("input")!;
  const documents = host.querySelector<HTMLSelectElement>(".license-dialog__documents")!;
  const languages = host.querySelector<HTMLSelectElement>(".license-dialog__language")!;
  const terms = host.querySelector<HTMLButtonElement>('[data-kind="terms"]')!;
  await userEvent.fill(search, "cross-file");
  expect(languages.value).toBe("fr");
  await userEvent.keyboard("{Enter}");
  expect(languages.value).toBe("de");
  expect(documents.value).toBe("privacy-de.txt");
  expect(host.querySelector("pre")?.lang).toBe("de");
  await userEvent.click(terms);
  expect(documents.value).toBe("terms-de.txt");
  expect(search.value).toBe("");
  expect(documents.options).toHaveLength(files.length);
  await userEvent.fill(search, "no results");
  expect(documents.disabled).toBe(true);
  await userEvent.click(terms);
  expect(documents.value).toBe("terms-de.txt");
  expect(loads).toHaveBeenCalledTimes(1 + files.length);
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
  expect(host.querySelector("[role=status]")?.textContent).toBe(t("一致する文書なし"));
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

test("rejects mismatched policy metadata and retries the selected translation without falling back to MIT", async () => {
  const entry = { file: "privacy-ru.txt", title: "Русский", kind: "privacy", lang: "en" };
  const files = [{ file: "kmark.txt", title: "MIT" }, entry];
  let missing = true;
  const loads = vi.spyOn(window, "fetch").mockImplementation(async input => {
    const name = String(input).split("/").pop();
    if (name === "index.json") return Response.json({ files });
    if (name === "kmark.txt") return new Response("MIT");
    return missing ? new Response(null, { status: 404 }) : new Response("Конфиденциальность");
  });
  const host = mount();
  const retry = () => host.querySelector<HTMLButtonElement>("[role=alert] button")!;
  await vi.waitFor(() => expect(retry()).not.toBeNull());
  expect(loads).toHaveBeenCalledTimes(1);
  entry.lang = "ru";
  await userEvent.click(retry());
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toBe("MIT"));
  choose(host.querySelector<HTMLSelectElement>(".license-dialog__language")!, "ru");
  expect(host.querySelector("pre")?.textContent).toBe("MIT");
  await userEvent.click(host.querySelector<HTMLButtonElement>('[data-kind="privacy"]')!);
  expect(host.querySelector("[role=alert]")?.textContent).toContain("privacy-ru.txt");
  missing = false;
  await userEvent.click(retry());
  await vi.waitFor(() => expect(host.querySelector("pre")?.textContent).toBe("Конфиденциальность"));
  expect(host.querySelector("pre")?.lang).toBe("ru");
  expect(document.activeElement).toBe(host.querySelector("input"));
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
  expect(host.querySelectorAll(".license-dialog__documents option")).toHaveLength(2);
  expect(host.querySelector("img")).toBeNull();
  expect(loads).toHaveBeenCalledTimes(4);
});
