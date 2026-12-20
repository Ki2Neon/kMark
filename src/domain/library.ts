export type LibraryTab = "memos" | "recent" | "templates";

/** A direct entry takes precedence over the last tab. */
export function resolveLibraryTab(tab: string | null, localFiles: boolean): LibraryTab {
  if (!localFiles || tab === "templates") return "templates";
  return tab === "recent" ? "recent" : "memos";
}
