/** Shared 24-unit grid and stroke for the insertion and formatting panels. */
const paths = {
  text: "M4 8V4h16v4M12 4v16M8 20h8",
  paragraph: "M19 4h-9a5 5 0 0 0 0 10h2M12 4v16M16 4v16",
  layout: "M3 4h18v16H3zM3 10h18M11 10v10",
  heading: "M4 5v14M13 5v14M4 12h9M17 15l2-2v7M17 20h4",
  bullet: "M4 5h.4M4 12h.4M4 19h.4M9 5h12M9 12h12M9 19h12",
  ordered: "M2.5 4 4 3v6M2.5 9h3M2 15a2 2 0 0 1 4 0c0 2-4 3-4 5h4M10 6h11M10 17h11",
  task: "M3 4h7v7H3zM3 15h7v6H3zM5 7l1 1 2-2M14 7h7M14 18h7",
  quote: "M4 4v16M9 7h12M9 12h9M9 17h11",
  inlineCode: "m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  fence: "M2 4h20v16H2zM9 9l-3 3 3 3M15 9l3 3-3 3",
  link: "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  rule: "M3 12h18M12 4v3m-2-2 2 2 2-2M12 20v-3m-2 2 2-2 2 2",
  toc: "M4 5h.5M4 12h.5M4 19h.5M9 5h11M9 12h11M9 19h11",
  table: "M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11",
  image: "M3 4h18v16H3zM3 17l6-6 4 4 4-4 4 4M15 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0",
  video: "M3 5h13v14H3zM16 10l5-3v10l-5-3",
  model: "M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10",
  mermaid: "M8 3h8v5H8zM2 16h7v5H2zM15 16h7v5h-7zM12 8v4M5.5 16v-4h13v4",
  page: "M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6M9 17h6",
  style: "M4 5h12M10 5v14M7 19h5M16 12l1.3 3.7L21 17l-3.7 1.3L16 22l-1.3-3.7L11 17l3.7-1.3z",
  dummy: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h4",
  row: "M2 5h8v14H2zM14 5h8v14h-8z",
  column: "M4 2h16v8H4zM4 14h16v8H4z",
  vertical: "M5 2h14v20H5zM12 18V6m-3 3 3-3 3 3",
  horizontal: "M2 5h20v14H2zM6 12h12m-3-3 3 3-3 3",
  left: "M4 5h16M4 10h10M4 15h16M4 20h12",
  center: "M4 5h16M7 10h10M4 15h16M6 20h12",
  right: "M4 5h16M10 10h10M4 15h16M8 20h12",
  top: "M3 4h18M6 8h4v12H6zM14 8h4v7h-4z",
  middle: "M3 12h18M6 5h4v14H6zM14 8h4v8h-4z",
  bottom: "M3 20h18M6 4h4v12H6zM14 9h4v7h-4z",
  stretch: "M3 4h18M3 20h18M12 8v8m-3-5 3-3 3 3m-6 2 3 3 3-3",
  true: "M4 12l5 5L20 6",
  false: "M4 12h16",
  reset: "M4 5v6h6M4 11a8 8 0 1 1 2 7",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.1",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  close: "M6 6l12 12M6 18 18 6",
  back: "M4 12h16M11 5l-7 7 7 7",
};

export type FormatIconName = keyof typeof paths;

export function FormatIcon({ name, size = 18 }: { name: FormatIconName; size?: number }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
