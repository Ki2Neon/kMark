import { memo, useEffect, useState, type ReactNode, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { t, useUiLanguage } from "../../i18n";
import { useShortcuts } from "../shortcuts";

export type MobileEditorInsertAdapter = {
  readonly completeKmark: () => void;
  readonly insertKmark: () => void;
  readonly insertText: (text: string) => void;
  readonly focusEditor: () => void;
  readonly saveSelection?: () => void;
  readonly restoreSelection?: () => void;
};

type MobileInputHelperCommand = {
  readonly id: string;
  readonly label: string;
  readonly insert: string;
};

const MOBILE_INPUT_HELPER_COMMANDS: readonly MobileInputHelperCommand[] = [
  { id: "hyphen", label: "-", insert: "-" },
  { id: "sharp", label: "#", insert: "#" },
  { id: "colon", label: ":", insert: ":" },
  { id: "kmark", label: "kmark", insert: "" },
  { id: "completion", label: "補完", insert: "" },
  { id: "paren-open", label: "(", insert: "(" },
  { id: "paren-close", label: ")", insert: ")" },
  { id: "brace-open", label: "{", insert: "{" },
  { id: "brace-close", label: "}", insert: "}" },
];

function setupMobileHelperViewportOffset(setBottomOffset: (px: number) => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const viewport = window.visualViewport;

  if (viewport === undefined || viewport === null) {
    setBottomOffset(0);
    return () => {};
  }

  const update = () => {
    const bottomOffset = window.innerHeight - viewport.height - viewport.offsetTop;
    setBottomOffset(Math.max(0, Math.round(bottomOffset)));
  };

  update();

  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);

  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
  };
}

type MobileInputHelperBarProps = {
  readonly children: ReactNode;
  readonly insertAdapter: MobileEditorInsertAdapter;
};

function MobileInputHelperBarComponent({ insertAdapter, children }: MobileInputHelperBarProps) {
  useUiLanguage();
  const { label } = useShortcuts();
  const [bottomOffset, setBottomOffset] = useState(0);

  useEffect(() => setupMobileHelperViewportOffset(setBottomOffset), []);

  const handlePressStart = (
    event: ReactMouseEvent<HTMLButtonElement> | ReactPointerEvent<HTMLButtonElement>,
  ) => {
    insertAdapter.saveSelection?.();
    event.preventDefault();
  };

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="mobile-input-helper-bar"
      style={{ bottom: `calc(${bottomOffset}px + env(safe-area-inset-bottom))` }}
      role="group"
      aria-label={t("Markdown 入力補助")}
    >
      {children}
      {MOBILE_INPUT_HELPER_COMMANDS.map((command) => (
        <button
          key={command.id}
          type="button"
          title={command.id === "completion" ? [t("補完候補を表示"), label("kmark.complete")].filter(Boolean).join("  ") : undefined}
          onPointerDown={handlePressStart}
          onMouseDown={handlePressStart}
          onClick={() => {
            insertAdapter.restoreSelection?.();
            if (command.id === "kmark") insertAdapter.insertKmark();
            else if (command.id === "completion") insertAdapter.completeKmark();
            else insertAdapter.insertText(command.insert);
            insertAdapter.focusEditor();
          }}
        >
          {t(command.label)}
        </button>
      ))}
    </div>,
    document.body,
  );
}

export const MobileInputHelperBar = memo(MobileInputHelperBarComponent);
