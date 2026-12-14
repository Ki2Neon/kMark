export type DesktopWorkspacePreferences = {
  readonly desktopSplitRatio: number;
  readonly desktopPreviewWidthPx: number | null;
};

export type DesktopWorkspaceSplitGateway = {
  load(): Promise<DesktopWorkspacePreferences>;
  persist(preferences: DesktopWorkspacePreferences): Promise<void>;
};
