import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createBrowserEditorLayoutGateway } from "../../adapters/browser/browserEditorLayoutGateway";
import { DesktopWorkspaceSplitController } from "../../application/desktopWorkspaceSplit/desktopWorkspaceSplitController";
import type { DesktopWorkspacePreferences } from "../../application/desktopWorkspaceSplit/desktopWorkspaceSplitPorts";

type UseDesktopWorkspaceSplitOptions = {
  readonly layoutMode: "desktop" | "mobile";
  readonly isPreviewVisible: boolean;
};

type DividerDrag = {
  readonly pointerId: number;
  readonly startX: number;
  readonly startWidth: number;
  width: number;
};

export function useDesktopWorkspaceSplit({ layoutMode, isPreviewVisible }: UseDesktopWorkspaceSplitOptions) {
  const [controller] = useState(() => new DesktopWorkspaceSplitController({
    gateway: createBrowserEditorLayoutGateway(),
  }));
  const desktopWorkspaceRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<DividerDrag | null>(null);
  const [preferences, setPreferences] = useState<DesktopWorkspacePreferences | null>(null);
  const [workspaceWidth, setWorkspaceWidth] = useState(0);
  const [preferredWidth, setPreferredWidth] = useState<number | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const activeWidth = dragWidth ?? preferredWidth;
  const splitVisible = layoutMode === "desktop" && isPreviewVisible;

  // New windows inherit the last saved width. Open windows remain independent.
  useEffect(() => {
    let active = true;
    void controller.load().then((value) => {
      if (active) setPreferences(value);
    });
    return () => { active = false; };
  }, [controller]);

  useLayoutEffect(() => {
    const workspace = desktopWorkspaceRef.current;
    if (!splitVisible || !workspace) {
      dragRef.current = null;
      setDragWidth(null);
      return;
    }

    const measure = () => {
      const width = workspace.getBoundingClientRect().width;
      if (width <= 0) return;
      setWorkspaceWidth(width);
      if (preferences) {
        setPreferredWidth((current) => current ?? controller.initialWidth(preferences, width));
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [controller, preferences, splitVisible]);

  const desktopLayoutStyle = useMemo(() => activeWidth === null ? undefined : ({
    "--desktop-preview-width": `${activeWidth}px`,
  } as CSSProperties), [activeWidth]);

  const commitWidth = useCallback((width: number, containerWidth: number) => {
    setPreferredWidth(width);
    controller.persistWidth(width, containerWidth);
  }, [controller]);

  const handleDividerPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const workspace = desktopWorkspaceRef.current;
    if (!workspace || !splitVisible || dragRef.current || event.button !== 0) return;
    const { previewWidth } = controller.layout(workspace.getBoundingClientRect().width, preferredWidth);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: previewWidth,
      width: previewWidth,
    };
    setDragWidth(previewWidth);
  }, [controller, preferredWidth, splitVisible]);

  const handleDividerPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const workspace = desktopWorkspaceRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !workspace) return;
    const requested = drag.startWidth + drag.startX - event.clientX;
    drag.width = controller.layout(workspace.getBoundingClientRect().width, requested).previewWidth;
    setDragWidth(drag.width);
  }, [controller]);

  const handleDividerPointerEnd = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragWidth(null);
    const workspace = desktopWorkspaceRef.current;
    if (event.type === "pointerup" && workspace && drag.width !== drag.startWidth) {
      commitWidth(drag.width, workspace.getBoundingClientRect().width);
    }
  }, [commitWidth]);

  const handleDividerKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const workspace = desktopWorkspaceRef.current;
    if (!workspace || dragRef.current) return;
    const width = workspace.getBoundingClientRect().width;
    const current = controller.layout(width, preferredWidth).previewWidth;
    const next = controller.resolveKeyboardWidth(event.key, current, width);
    if (next === null) return;
    event.preventDefault();
    if (next !== current) commitWidth(next, width);
  }, [commitWidth, controller, preferredWidth]);

  const handleDividerDoubleClick = useCallback(() => {
    const workspace = desktopWorkspaceRef.current;
    if (!workspace) return;
    const width = workspace.getBoundingClientRect().width;
    commitWidth(controller.layout(width, null).previewWidth, width);
  }, [commitWidth, controller]);

  const layout = controller.layout(workspaceWidth, activeWidth);
  return {
    desktopLayoutStyle,
    desktopSplitRatio: layout.desktopSplitRatio,
    desktopWorkspaceRef,
    handleDividerDoubleClick,
    handleDividerKeyDown,
    handleDividerPointerDown,
    handleDividerPointerEnd,
    handleDividerPointerMove,
    isDesktopResizing: dragWidth !== null,
    maximumDesktopSplitRatio: layout.maximumDesktopSplitRatio,
    minimumDesktopSplitRatio: layout.minimumDesktopSplitRatio,
  };
}
