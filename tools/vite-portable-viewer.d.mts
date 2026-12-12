import type { PluginOption } from "vite";

export function buildPortableViewer(hasModels: boolean): Promise<string>;
export function portableViewerPlugin(): PluginOption;
