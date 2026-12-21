import { memo, type ReactNode } from "react";

export type MenuIconName =
  | "actions"
  | "close"
  | "help"
  | "keyboard"
  | "search"
  | "settings"
  | "arrow-left"
  | "check"
  | "copyright"
  | "document"
  | "fit-page"
  | "fit-width"
  | "folder"
  | "fullscreen"
  | "history"
  | "info"
  | "new-file"
  | "open-file"
  | "print"
  | "reload"
  | "reset"
  | "reset-all"
  | "save"
  | "save-as"
  | "source"
  | "subwindow"
  | "presenter"
  | "templates";

type MenuIconProps = {
  readonly className?: string;
  readonly name: MenuIconName;
};

function renderMenuIconPath(name: MenuIconName): ReactNode {
  switch (name) {
    case "actions":
      return <path d="m4 3 12.6 6-5.2 1.7 3.7 5-2.3 1.7-3.7-5-2.8 4.3z" />;
    case "close":
      return <path d="m5 5 10 10M15 5 5 15" />;
    case "help":
      return <><circle cx="10" cy="10" r="7.6" /><path d="M7.7 7.8a2.3 2.3 0 1 1 3.4 2C10.3 10.2 10 10.7 10 11.4M10 14h.01" /></>;
    case "keyboard":
      return <path d="M2 5h16v10H2zM5 8h.1M8.3 8h.1M11.6 8h.1M15 8h.1M5 10.5h.1M8.3 10.5h.1M11.6 10.5h.1M15 10.5h.1M7 13h6" />;
    case "search":
      return <><circle cx="8.5" cy="8.5" r="5.6" /><path d="m13 13 4.2 4.2" /></>;
    case "settings":
      return <path d="M3 6h3m4 0h7M3 14h7m4 0h3M6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m4 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0" />;
    case "arrow-left":
      return <path d="M10.5 4.5 5 10l5.5 5.5M5.75 10H16" />;
    case "check":
      return <path d="m5 10.5 3 3 7-7" />;
    case "copyright":
      return <><circle cx="10" cy="10" r="7.25" /><path d="M12 7.6a3.1 3.1 0 1 0 0 4.8" /></>;
    case "document":
      return <path d="M6 3.5h5l3 3V16.5H6zM11 3.5V7h3" />;
    case "fit-page":
      return (
        <>
          <path d="M5 3.5h10v13H5z" />
          <path d="M7.5 6h5M7.5 9h5M7.5 12h5" />
        </>
      );
    case "fit-width":
      return (
        <>
          <path d="M4 6.5h12v7H4z" />
          <path d="m7 10-2-2m0 0-2 2m2-2v4M13 10l2-2m0 0 2 2m-2-2v4" />
        </>
      );
    case "folder":
      return <path d="M3.5 6.5h5l1.4 2H16.5v7H3.5z" />;
    case "fullscreen":
      return <path d="M4.5 8V4.5H8M12 4.5h3.5V8M15.5 12v3.5H12M8 15.5H4.5V12" />;
    case "info":
      return <><circle cx="10" cy="10" r="7.25" /><path d="M10 9v5M10 6v.5" /></>;
    case "history":
      return (
        <>
          <path d="M5 7.5H2.5V5" />
          <path d="M4.3 7.2A6 6 0 1 1 5.8 14" />
          <path d="M10 6.5v4l2.5 1.5" />
        </>
      );
    case "new-file":
      return <path d="M6 3.5h6l2 2V16.5H6zM11 3.5V6h3M10 8.5v5M7.5 11h5" />;
    case "open-file":
      return <path d="M4.5 5.5h4l1.5 2h5.5v7H4.5zM10 10.5h6l-1.2 4H4.5" />;
    case "print":
      return <path d="M6.5 7V3.5h7V7M6.5 14.5H4V8h12v6.5h-2.5M6.5 12h7v4.5h-7z" />;
    case "reload":
      return (
        <>
          <path d="M5 7.5H2.5V5" />
          <path d="M4.3 7.2A6 6 0 1 1 5.8 14" />
        </>
      );
    case "reset":
      return (
        <>
          <path d="M5 7.5H2.5V5" />
          <path d="M4.3 7.2A6 6 0 1 1 5.8 14" />
        </>
      );
    case "reset-all":
      return (
        <>
          <path d="M4 6.5H2V4.5" />
          <path d="M3.5 6.2A4.5 4.5 0 0 1 11 4.5" />
          <path d="M16 13.5h2v2" />
          <path d="M16.5 13.8A4.5 4.5 0 0 1 9 15.5" />
        </>
      );
    case "save":
      return <path d="M4.5 4.5h9l2 2v9h-11zM7 4.5V8h6M7 15.5v-4h6v4" />;
    case "save-as":
      return (
        <>
          <path d="M4.5 4.5h8l2 2v4.5M7 4.5V8h5" />
          <path d="M6.5 15.5h4l5-5-4-4-5 5zM10.5 7.5l4 4" />
        </>
      );
    case "source":
      return <path d="m8 6-4 4 4 4M12 6l4 4-4 4" />;
    case "templates":
      return <path d="M3 3.5h14v13H3zM3 8h14M8 8v8.5M11 11h3M11 13.5h2" />;
    case "subwindow":
      return <path d="M3.5 5.5h9v7h-9zM7.5 9.5h9v7h-9z" />;
    case "presenter":
      return <path d="M2 3.5h16M3.5 3.5v9h13v-9M10 12.5v2m-4 2.5 4-2.5 4 2.5M8 6v4l4-2z" />;
    default:
      return null;
  }
}

function MenuIconComponent({ className, name }: MenuIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className === undefined ? "menu-icon" : `menu-icon ${className}`}
      fill="none"
      focusable="false"
      viewBox="0 0 20 20"
    >
      <g
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      >
        {renderMenuIconPath(name)}
      </g>
    </svg>
  );
}

export const MenuIcon = memo(MenuIconComponent);
