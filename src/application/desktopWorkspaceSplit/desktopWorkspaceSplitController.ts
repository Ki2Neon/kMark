import type { DesktopWorkspacePreferences, DesktopWorkspaceSplitGateway } from "./desktopWorkspaceSplitPorts";

const DIVIDER_WIDTH = 8;
const MIN_PANEL_WIDTH = 180;
const KEYBOARD_STEP = 0.05;

function availableWidth(workspaceWidth: number): number {
  return Math.max(2 * MIN_PANEL_WIDTH, workspaceWidth - DIVIDER_WIDTH);
}

function clampWidth(width: number, available: number): number {
  return Math.max(MIN_PANEL_WIDTH, Math.min(Math.round(width), Math.floor(available - MIN_PANEL_WIDTH)));
}

export class DesktopWorkspaceSplitController {
  readonly #gateway: DesktopWorkspaceSplitGateway;
  #pendingSave = Promise.resolve();

  constructor({ gateway }: { readonly gateway: DesktopWorkspaceSplitGateway }) {
    this.#gateway = gateway;
  }

  async load(): Promise<DesktopWorkspacePreferences> {
    return this.#gateway.load().catch(() => ({ desktopSplitRatio: 50, desktopPreviewWidthPx: null }));
  }

  // A legacy percentage is measured only on the first visible desktop split.
  initialWidth(preferences: DesktopWorkspacePreferences, workspaceWidth: number): number {
    const available = availableWidth(workspaceWidth);
    return preferences.desktopPreviewWidthPx
      ?? clampWidth(available * (100 - preferences.desktopSplitRatio) / 100, available);
  }

  // The separator exposes the current edit percentage even when preview is temporarily constrained.
  layout(workspaceWidth: number, preferredWidth: number | null) {
    const available = availableWidth(workspaceWidth);
    const previewWidth = clampWidth(preferredWidth ?? available / 2, available);
    return {
      previewWidth,
      minimumDesktopSplitRatio: Math.round(MIN_PANEL_WIDTH / available * 100),
      maximumDesktopSplitRatio: Math.round((available - MIN_PANEL_WIDTH) / available * 100),
      desktopSplitRatio: Math.round((available - previewWidth) / available * 100),
    };
  }

  resolveKeyboardWidth(key: string, currentWidth: number, workspaceWidth: number): number | null {
    const available = availableWidth(workspaceWidth);
    const step = Math.round(available * KEYBOARD_STEP);
    switch (key) {
      case "Home": return Math.floor(available - MIN_PANEL_WIDTH);
      case "End": return MIN_PANEL_WIDTH;
      case "ArrowLeft": return clampWidth(currentWidth + step, available);
      case "ArrowRight": return clampWidth(currentWidth - step, available);
      default: return null;
    }
  }

  persistWidth(previewWidth: number, workspaceWidth: number): void {
    const { desktopSplitRatio } = this.layout(workspaceWidth, previewWidth);
    const preferences = {
      desktopPreviewWidthPx: previewWidth,
      // Older versions support only this range for the edit percentage.
      desktopSplitRatio: Math.min(80, Math.max(20, desktopSplitRatio)),
    };
    // Keep rapid keyboard changes ordered. A failed save must not move this window's divider.
    this.#pendingSave = this.#pendingSave.then(() => this.#gateway.persist(preferences)).catch(() => {});
  }
}
