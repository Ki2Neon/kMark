import { useState } from "react";
import {
  buildId, checkForUpdates, desktop, installedRelease, openProjectInBrowser, projectUrl, type UpdateResult,
} from "../../adapters/browser/releaseCheck";
import { t } from "../../i18n";
import { MenuIcon } from "./MenuIcon";

const messages = {
  available: "新しいバージョン {tag} を利用可能",
  current: "最新版 {tag} を使用中",
  ahead: "使用中のバージョンは最新の正式版 {tag} より新しい",
  latest: "デスクトップ版の最新の正式版は {tag}",
  noRelease: "正式版はまだ公開されていません。",
  rateLimited: "GitHub のアクセス制限中。時間をおいて再試行してください。",
  timeout: "更新の確認がタイムアウトしました。",
  networkError: "GitHub に接続できません。ネットワーク接続を確認してください。",
  serviceError: "更新を確認できませんでした。",
  invalidResponse: "GitHub からのリリース情報が不正です。",
} satisfies Record<UpdateResult["status"], string>;

function ProjectLink({ releases = false }: { readonly releases?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = releases ? projectUrl + "/releases/latest" : projectUrl;
  return <>
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={(event) => {
      if (!desktop) return;
      event.preventDefault();
      setFailed(false);
      void openProjectInBrowser(releases).catch(() => setFailed(true));
    }}>{releases ? t("配布ページを開く") : "GitHub · Ki2Neon/kMark"}</a>
    {failed && <span role="alert">{t("外部リンクを開けませんでした。")}</span>}
  </>;
}

export function ReleaseActions({ updates, about }: { readonly updates: boolean; readonly about: boolean }) {
  const [showAbout, setShowAbout] = useState(false);
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [result, setResult] = useState<UpdateResult | "pending" | null>(null);

  function toggleAbout() {
    if (!showAbout && version === undefined) {
      void installedRelease().then(setVersion, () => setVersion(""));
    }
    setShowAbout(!showAbout);
  }

  function check() {
    if (result === "pending") return;
    setResult("pending");
    void checkForUpdates().then(setResult, () => setResult({ status: "serviceError" }));
  }

  return <>
    {updates && <>
      <button type="button" onClick={check} disabled={result === "pending"}
        className="menu-check-updates" title={t("GitHub で正式版を確認。自動インストールなし")}>
        <MenuIcon name="reload" /><span>{t("更新の確認")}</span>
      </button>
      <div role="status" className="menu-release-details" aria-live="polite">
        {result === "pending" ? t("GitHub で確認中…") : result && <>
          <span>{t(messages[result.status]).replace("{tag}", "tag" in result ? result.tag : "")}</span>
          <ProjectLink releases />
        </>}
      </div>
    </>}
    {about && <>
      <button type="button" className="menu-about" onClick={toggleAbout} aria-expanded={showAbout}>
        <MenuIcon name="info" /><span>{t("kMarkについて")}</span>
      </button>
      {showAbout && <div className="menu-release-details">
        <strong>kMark</strong>
        <span>{t("バージョン")} {version === undefined ? "…" : version === "" ? t("バージョンを取得できませんでした。")
          : version ?? [t(desktop ? "開発版" : "Web版"), buildId].join(" · ")}</span>
        <span>{t("作者")} · Ki2Neon</span>
        <span>{t("著作権者")} · © 2026 Ki2Neon</span>
        <ProjectLink />
      </div>}
    </>}
  </>;
}
