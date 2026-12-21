import type { KeyboardEvent } from "react";
import { t } from "../../i18n";
import { MenuIcon } from "./MenuIcon";

const labels = { all: "すべて", actions: "操作", settings: "設定", help: "ヘルプ" } as const;
export type MenuTab = keyof typeof labels;

export function MenuNavigation({ panelId, active, search, choose, onSearch, onClose }: {
  panelId: string;
  active: MenuTab;
  search: string;
  choose: (tab: MenuTab) => void;
  onSearch: (value: string) => void;
  onClose: () => void;
}) {
  const tabs: MenuTab[] = ["actions", "settings", "help"];
  if (search.trim()) tabs.unshift("all");

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const index = tabs.indexOf(active);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
      : event.key === "ArrowRight" ? (index + 1) % tabs.length : null;
    if (next === null) return;
    event.preventDefault();
    choose(tabs[next]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next].focus();
  }

  return <header className="menu-navigation">
    <div className="menu-navigation__top">
      <div className="menu-section__search" role="search">
        <MenuIcon name="search" />
        <input type="search" value={search} onChange={event => onSearch(event.currentTarget.value)}
          className="menu-section__search-input" aria-label={t("メニュー項目を検索")}
          placeholder={t("メニュー項目を検索")} aria-controls={panelId}
          onKeyDown={event => {
            if (event.key === "Escape" && search && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSearch("");
            }
          }} />
      </div>
      <button type="button" className="menu-navigation__close" aria-label={t("閉じる")} title={t("閉じる")} onClick={onClose}>
        <MenuIcon name="close" />
      </button>
    </div>
    <div role="tablist" aria-label={t("メニュー")} onKeyDown={navigate}>
      {tabs.map(tab => <button key={tab} type="button" role="tab" id={panelId + "-" + tab}
        data-menu-tab={tab} aria-controls={panelId} aria-selected={tab === active}
        tabIndex={tab === active ? 0 : -1} onClick={() => choose(tab)}>
        {tabs.length === 3 && tab !== "all" && <MenuIcon name={tab} />}
        {t(labels[tab])}
      </button>)}
    </div>
  </header>;
}
