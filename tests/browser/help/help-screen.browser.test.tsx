import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { renderHelpContent } from "../../../src/adapters/browser/browserHelpContent";
import { exampleText, HELP_TOPICS } from "../../../src/features/help/catalog";
import { HelpScreen, type HelpScreenProps } from "../../../src/ui/screens/HelpScreen";
import { HelpShortcuts } from "../../../src/ui/screens/HelpContent";
import { COMMANDS, commandLabel } from "../../../src/domain/shortcuts";

const helpLanguage = "kmark:help:language:v1";
const appLanguage = "kmark:ui:language:v1";
const initial = [helpLanguage, appLanguage].map(key => [key, localStorage.getItem(key)] as const);
const { lang, dataset: { appTheme } } = document.documentElement;
const initialTitle = document.title;
let dispose: () => void = () => {};
afterEach(() => {
  dispose();
  vi.restoreAllMocks();
  for (const [key, value] of initial) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
  document.title = initialTitle;
  document.documentElement.lang = lang;
  if (appTheme === undefined) delete document.documentElement.dataset.appTheme;
  else document.documentElement.dataset.appTheme = appTheme;
});

function mount(options: Partial<HelpScreenProps> = {}) {
  const host = document.createElement("div");
  host.style.cssText = "height:100%;width:100%";
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
  };
  let props: HelpScreenProps = {
    initialTopic: "start", initialLanguage: "ja", connected: true,
    shortcutOverrides: {}, onInsert: async () => true, ...options,
  };
  function update(patch: Partial<HelpScreenProps>) {
    props = { ...props, ...patch };
    flushSync(() => root.render(<HelpScreen {...props} />));
  }
  update({});
  function find(selector: string) {
    const element = host.querySelector<HTMLElement>(selector);
    if (!element) throw new Error("Missing " + selector);
    return element;
  }
  const click = (selector: string) => flushSync(() => find(selector).click());
  const topic = () => find("article").dataset.helpTopic;
  return { host, find, click, topic, update };
}

test("guide links, breadcrumbs, branches and requests navigate the same viewer history", async () => {
  document.documentElement.dataset.appTheme = "github-light";
  const { click, find, topic, update } = mount();
  await vi.waitFor(() => expect(find(".help-prose a").textContent).toBeTruthy());
  await vi.waitFor(() => expect(find(".help-demonstration").textContent).toContain("図版"));
  const toggle = ".help-tree__row[data-current=true] button[aria-expanded]";
  expect(find(toggle).getAttribute("aria-expanded")).toBe("true");
  click(toggle);
  expect(find(toggle).getAttribute("aria-expanded")).toBe("false");
  click(toggle);
  click(".help-prose a[href='#writing']");
  expect(topic()).toBe("writing");
  click("button[aria-label=戻る]");
  expect(topic()).toBe("start");
  click("button[aria-label=進む]");
  expect(topic()).toBe("writing");
  update({ initialTopic: "param.font_size", navigationVersion: 1 });
  await vi.waitFor(() => expect(topic()).toBe("param.font_size"));
  expect(find(".help-tree [aria-current=page]").textContent).toContain("font_size");
  click(".help-path button:last-child");
  expect(topic()).not.toBe("param.font_size");
  update({ navigationVersion: 2 });
  await vi.waitFor(() => expect(topic()).toBe("param.font_size"));
  click("[data-help-language=en]");
  expect(topic()).toBe("param.font_size");
  expect(document.documentElement.lang).toBe("en");
  await vi.waitFor(() => expect(find(".help-prose").textContent).toBeTruthy());
});

test("search finds a parameter and a phrase in the body, with keyboard access and a clear action", async () => {
  const { click, find, topic } = mount({ initialLanguage: "en" });
  const input = find("[data-help-search]");
  const enter = (text: string) => flushSync(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
  await vi.waitFor(() => expect(document.activeElement).toBe(input));
  enter("font_size");
  click(".help-results [data-help-link='param.font_size']");
  expect(topic()).toBe("param.font_size");
  enter("xzz-no-such-parameter-438");
  expect(find(".help-index__empty").textContent).toContain("Try");
  enter("checklist");
  expect(find(".help-results [data-help-link='start']")).toBeTruthy();
  click("[aria-label='Clear search']");
  expect(find(".help-tree")).toBeTruthy();
});

test("the sample is copied literally and only a connected window sends an example ID", async () => {
  const onInsert = vi.fn(async () => false);
  const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const { click, find, update } = mount({ connected: false, onInsert });
  const id = find("[data-help-insert]").dataset.helpInsert!;
  click("[data-help-copy]");
  await vi.waitFor(() => expect(copied).toHaveBeenCalledWith(exampleText(id)));
  expect(find("[data-help-insert]").hasAttribute("disabled")).toBe(true);
  expect(onInsert).not.toHaveBeenCalled();
  update({ connected: true });
  await vi.waitFor(() => expect(find("[data-help-insert]").hasAttribute("disabled")).toBe(false));
  click("[data-help-insert]");
  expect(onInsert).toHaveBeenCalledWith(id);
  await vi.waitFor(() => expect(find(".help-sample__notice").textContent).toContain("挿入できません"));
  onInsert.mockResolvedValue(true);
  click("[data-help-insert]");
  await vi.waitFor(() => expect(find("[data-help-insert]").textContent).toContain("挿入済み"));
});

test("help strips external navigation and active resource tags but retains formatted examples", async () => {
  const html = await renderHelpContent("**bold** [help](#start) [link](https://example.org) ![](external.png)\n\n- [x] done");
  expect(html).toContain("<strong>bold</strong>");
  expect(html).toContain('href="#start"');
  expect(html).toContain('data-checked="true"');
  expect(html).not.toMatch(/https:|<img|<script|<iframe|<video|external\.png/u);
});

test("narrow layouts keep the reader and contents accessible without horizontal page scrolling", async () => {
  const { find, click, host } = mount({ initialTopic: "param.font_size" });
  host.style.width = "360px";
  await vi.waitFor(() => expect(find(".help-prose")).toBeTruthy());
  expect(find(".help-reader").scrollWidth).toBeLessThanOrEqual(find(".help-reader").clientWidth + 1);
  expect(find(".help-screen").scrollWidth).toBeLessThanOrEqual(361);
  click(".help-header__menu");
  expect(getComputedStyle(find(".help-index")).display).not.toBe("none");
  click("[data-help-link=start]");
  expect(find("article").dataset.helpTopic).toBe("start");
  expect(getComputedStyle(find(".help-index")).display).toBe("none");
});

test("language selection keeps the current topic and saves only the help preference", async () => {
  localStorage.removeItem(helpLanguage);
  localStorage.setItem(appLanguage, "ko");
  const { click, find, topic } = mount({ initialLanguage: undefined });
  const current = HELP_TOPICS.find(item => item.id === "start")!;
  expect(document.documentElement.lang).toBe("ko");
  for (const lang of ["zh", "ko", "vi", "en", "ja"] as const) {
    click("[data-help-language=" + lang + "]");
    await vi.waitFor(() => expect(find(".help-prose")).toBeTruthy());
    expect(document.documentElement.lang).toBe(lang);
    expect(topic()).toBe(current.id);
    expect(find("article > h1").textContent).toBe(current.title[lang]);
    expect(localStorage.getItem(helpLanguage)).toBe(lang);
    expect(localStorage.getItem(appLanguage)).toBe("ko");
    expect(document.title).toContain(current.title[lang]);
    expect(find(".help-path [aria-current=page]").textContent).toBe(current.title[lang]);
    expect(find(".help-tree [aria-current=page]").textContent).toBe(current.title[lang]);
    expect(find(".help-sample__result > p").textContent).toBe(current.examples![0].result[lang]);
    expect(find(".help-prose h2").textContent).toBe(current.body[lang].match(/^## (.*)$/mu)?.[1]);
  }
});

test("the live shortcut list displays unassigned, changed and inherited keys in every language", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => {
    flushSync(() => root.unmount());
    host.remove();
  };
  for (const language of ["ja", "en", "zh", "ko", "vi"] as const) {
    const overrides = { "file.save": ["Ctrl+Shift+G", "F2 S"], "file.open": [] };
    flushSync(() => root.render(<HelpShortcuts language={language} overrides={overrides} />));
    expect(host.querySelectorAll("[data-help-command]")).toHaveLength(COMMANDS.length);
    const row = host.querySelector('[data-help-command="file.save"]')!;
    expect(row.querySelector("th")?.textContent).toBe(commandLabel(COMMANDS.find(c => c.id === "file.save")!, language));
    expect([...row.querySelectorAll("kbd")].map(k => k.textContent)).toEqual(["Ctrl+Shift+G", "F2 → S"]);
    expect(host.querySelector('[data-help-command="file.open"] kbd')).toBeNull();
    expect(host.querySelector('[data-help-command="file.new"] kbd')).not.toBeNull();
  }
});
