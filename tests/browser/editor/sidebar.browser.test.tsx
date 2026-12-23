import { type ComponentProps } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import App from "../../../src/App";
import { setRecentFileLimit } from "../../../src/adapters/tauri/tauriLibrary";
import { getUiLanguage, setUiLanguage, t } from "../../../src/i18n";

vi.mock("../../../src/adapters/tauri/tauriLibrary", async original => ({
  ...await original<typeof import("../../../src/adapters/tauri/tauriLibrary")>(),
  getRecentFileLimit: async () => ({ value: 100, min: 1, max: 1000 }),
  setRecentFileLimit: vi.fn(async (value: number) => ({ value, min: 1, max: 1000 })),
}));

// Include desktop-only rows without invoking the OS, filesystem or API server.
vi.mock("../../../src/ui/components/MenuSection", async original => {
  const { MenuSection } = await original<typeof import("../../../src/ui/components/MenuSection")>();
  return { MenuSection: (props: ComponentProps<typeof MenuSection>) =>
    <MenuSection {...props} canControlWindowsStartupTrayResident externalApiAvailable
      externalApiPreferences={{ enabled: false, roots: [] }} onPortableExport={vi.fn()}
      memoSettings={{
        startupDocumentMode: "untitled", defaultMemoDirectory: null, memoDirectory: null, errorMessage: null,
        isChoosingDirectory: false, onChooseMemoDirectory: vi.fn(), onResetMemoDirectory: vi.fn(),
        onStartupDocumentModeChange: vi.fn(),
      }} /> };
});

const language = getUiLanguage();
let dispose = () => {};
afterEach(async () => {
  dispose();
  setUiLanguage(language);
  await page.viewport(1280, 900);
});

async function mount() {
  setUiLanguage("ja");
  const host = document.body.appendChild(document.createElement("div"));
  host.id = "root";
  const root = createRoot(host);
  dispose = () => { flushSync(() => root.unmount()); host.remove(); };
  flushSync(() => root.render(<App />));
  await vi.waitFor(() => expect(host.querySelector(".kmark-tools__menu")).not.toBeNull(), { timeout: 10000 });
  await userEvent.click(host.querySelector<HTMLButtonElement>(".kmark-tools__menu")!);
  await vi.waitFor(() => expect(host.querySelector('.editor-shell__overlay[data-visible="true"]')).toBeTruthy());
  return host.querySelector<HTMLElement>(".menu-section")!;
}

function tab(menu: HTMLElement, name: string) {
  return menu.querySelector<HTMLButtonElement>(`[data-menu-tab="${name}"]`)!;
}

test("the main commands and library fit a short desktop sidebar, with keyboard access to every tab", async () => {
  await page.viewport(1280, 720);
  const menu = await mount();
  const panel = menu.querySelector<HTMLElement>('[role="tabpanel"]')!;
  const tabs = [...menu.querySelectorAll('[role="tab"]')];
  expect(tabs.map(node => node.textContent)).toEqual(["操作", "設定", "ヘルプ"]);
  expect(tab(menu, "actions").getAttribute("aria-selected")).toBe("true");
  expect([...panel.querySelectorAll(".menu-library .menu-section__actions span")].map(node => node.textContent))
    .toEqual(["履歴", "メモ", "テンプレート"]);
  expect(panel.querySelectorAll(".menu-section__actions:not(.menu-quick) button")).toHaveLength(13);
  expect(panel.querySelector('[data-testid="open-presenter"]')?.textContent).toBe("プレゼンター画面を開く");
  expect(panel.scrollHeight).toBe(panel.clientHeight);
  tab(menu, "actions").focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(tab(menu, "settings"));
  expect(panel.getAttribute("aria-labelledby")).toBe(tab(menu, "settings").id);
  expect(panel.querySelector(".menu-library")).toBeNull();
  expect(panel.querySelector('[aria-label="表示言語"]')).toBeTruthy();
  const nav = menu.querySelector("header")!;
  const bottom = nav.getBoundingClientRect().bottom;
  panel.scrollTop = panel.scrollHeight;
  expect(panel.scrollTop).toBeGreaterThan(0);
  expect(nav.getBoundingClientRect().bottom).toBe(bottom);
  await userEvent.keyboard("{End}");
  expect(document.activeElement).toBe(tab(menu, "help"));
  expect(panel.scrollTop).toBe(0);
  expect(panel.querySelector<HTMLElement>(".menu-about")!.checkVisibility()).toBe(true);
  await userEvent.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(tab(menu, "actions"));
  await userEvent.click(menu.querySelector<HTMLButtonElement>(".menu-navigation__close")!);
  await vi.waitFor(() => expect(menu.isConnected).toBe(false));
});

test("file history trims only after committing a valid complete count", async () => {
  const menu = await mount();
  await userEvent.click(tab(menu, "settings"));
  const input = menu.querySelector<HTMLInputElement>('input[aria-label="ファイル履歴の保存件数"]')!;
  await vi.waitFor(() => expect(input.value).toBe("100"));
  await userEvent.fill(input, "1");
  expect(setRecentFileLimit).not.toHaveBeenCalled();
  await userEvent.fill(input, "125");
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => expect(setRecentFileLimit).toHaveBeenCalledExactlyOnceWith(125));
  await userEvent.fill(input, "0");
  await userEvent.keyboard("{Tab}");
  expect(input.value).toBe("125");
  expect(setRecentFileLimit).toHaveBeenCalledOnce();
});

test("search spans all tabs, supports narrowing and returns to the previous tab when cleared", async () => {
  const menu = await mount();
  const search = menu.querySelector<HTMLInputElement>('[type="search"]')!;
  const panel = menu.querySelector<HTMLElement>('[role="tabpanel"]')!;
  await userEvent.click(tab(menu, "help"));
  await userEvent.fill(search, "メモ");
  expect(tab(menu, "all").getAttribute("aria-selected")).toBe("true");
  expect(panel.innerText).toContain("メモ保存先");
  expect(panel.innerText).not.toContain("テンプレート");
  expect(panel.querySelector(".menu-library .menu-section__actions span")?.textContent).toBe("メモ");
  await userEvent.click(tab(menu, "settings"));
  expect(panel.querySelector(".menu-library")).toBeNull();
  expect(search.value).toBe("メモ");
  await userEvent.click(tab(menu, "actions"));
  expect(panel.innerText).not.toContain("メモ保存先");
  await userEvent.click(tab(menu, "all"));
  expect(panel.innerText).toContain("メモ保存先");
  await userEvent.fill(search, "キーボード");
  expect(panel.innerText).toContain("キーボードショートカット");
  expect(panel.innerText).not.toContain("説明書");
  await userEvent.fill(search, "Ctrl+P");
  expect(panel.innerText).toContain("印刷");
  expect(panel.innerText).not.toContain("上書き保存");
  await userEvent.fill(search, "no-such-setting");
  expect(panel.innerText.trim()).toBe("一致する項目なし");
  await userEvent.keyboard("{Escape}");
  expect(search.value).toBe("");
  expect(tab(menu, "all")).toBeNull();
  expect(tab(menu, "help").getAttribute("aria-selected")).toBe("true");
  expect(panel.innerText).toContain("説明書");
});

test("the sidebar fits narrow screens and large text across all five languages", async () => {
  const menu = await mount();
  const panel = menu.querySelector<HTMLElement>('[role="tabpanel"]')!;
  const search = menu.querySelector<HTMLInputElement>('[type="search"]')!;
  await page.viewport(320, 600);
  menu.style.fontSize = "20px";
  for (const lang of ["ja", "en", "zh", "ko", "vi"] as const) {
    flushSync(() => setUiLanguage(lang));
    for (const name of ["actions", "settings", "help"]) {
      const button = tab(menu, name);
      flushSync(() => button.click());
      expect(button.offsetHeight).toBeGreaterThanOrEqual(44);
      expect(menu.scrollWidth, lang + name).toBe(menu.clientWidth);
      expect(panel.scrollWidth, lang + name).toBe(panel.clientWidth);
    }
    const openPresenter = t("プレゼンター画面を開く");
    await userEvent.fill(search, openPresenter);
    const action = panel.querySelector('[data-testid="open-presenter"]');
    expect(action?.textContent).toBe(openPresenter);
    expect(action?.parentElement?.getAttribute("aria-label")).toBe(t("プレビュー操作"));
    await userEvent.fill(search, "");
  }
});

test("mobile navigation returns from code settings to the search result and closes to Edit", async () => {
  const desktop = await mount();
  await page.viewport(390, 800);
  await userEvent.click(tab(desktop, "settings"));
  const layout = 'input[aria-label="PC モードとモバイルモードを切り替え"]';
  await userEvent.click(desktop.querySelector(layout)!.closest("label")!);
  const menu = () => document.querySelector<HTMLElement>(".editor-shell--mobile .menu-section--root")!;
  await vi.waitFor(() => expect(menu()).toBeTruthy());
  const nav = document.querySelector<HTMLElement>(".editor-shell__mobile-nav")!;
  await vi.waitFor(() => expect(nav.firstElementChild?.classList.contains("is-active")).toBe(true));
  await userEvent.fill(menu().querySelector<HTMLInputElement>("input[type=search]")!, "自動インデント");
  await userEvent.click(menu().querySelector<HTMLButtonElement>(".menu-section__actions button")!);
  await vi.waitFor(() => expect(document.querySelector(".code-settings")).toBeTruthy());
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(menu()).toBeTruthy());
  expect(menu().querySelector<HTMLInputElement>("input[type=search]")?.value).toBe("自動インデント");
  expect(document.activeElement?.textContent).toContain("コードブロック");
  await userEvent.click(menu().querySelector<HTMLButtonElement>(".menu-navigation__close")!);
  await vi.waitFor(() => expect(nav.children[1].classList.contains("is-active")).toBe(true));
  await userEvent.click(nav.querySelector<HTMLButtonElement>("button")!);
  await userEvent.clear(menu().querySelector<HTMLInputElement>("input[type=search]")!);
  await userEvent.click(tab(menu(), "settings"));
  await userEvent.click(menu().querySelector(layout)!.closest("label")!);
  await vi.waitFor(() => expect(document.querySelector(".kmark-tools__menu")).toBeTruthy());
});
