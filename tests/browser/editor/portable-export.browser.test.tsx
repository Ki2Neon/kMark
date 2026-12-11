import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import {
  discardPortableExport,
  preparePortableExport,
  savePortableExport,
  type PortableExportReview,
} from "../../../src/adapters/tauri/portableExport";
import { PortableExportDialog } from "../../../src/ui/components/PortableExportDialog";
import { usePortableExport } from "../../../src/ui/hooks/usePortableExport";

vi.mock("../../../src/adapters/tauri/portableExport", () => ({
  preparePortableExport: vi.fn(),
  discardPortableExport: vi.fn().mockResolvedValue(undefined),
  savePortableExport: vi.fn(),
}));

const review: PortableExportReview = {
  jobId: "job-1",
  entries: [
    { id: "a", kind: "video", name: "clip.mp4", origin: "example.org", size: 110_000_000, issue: null, location: "2行" },
    { id: "b", kind: "attachment", name: "別紙.pdf", origin: "../別紙.pdf", size: null, issue: "取得失敗", location: "4行" },
  ],
  totalBytes: 110_000_000,
  estimatedHtmlBytes: 147_000_000,
  large: true,
};

function ExportHost() {
  const { start, dialog, cancel, save, saved } = usePortableExport();
  const snapshot = async () => ({ title: "文書", content: "# 本文", filePath: null, plantumlHttpsHosts: [] });
  return (
    <>
      <button onClick={() => void start(snapshot)}>書き出す</button>
      {dialog && <PortableExportDialog state={dialog} onCancel={cancel} onSave={save} />}
      {saved && <p>完了</p>}
    </>
  );
}

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  root.render(<ExportHost />);
  await vi.waitFor(() => expect(host.querySelector("button")).toBeTruthy());
  const start = () => host.querySelector("button")!.click();
  const click = (label: string) => {
    const button = [...host.querySelectorAll("dialog button")].find((element) => element.textContent === label);
    expect(button).toBeInstanceOf(HTMLButtonElement);
    (button as HTMLButtonElement).click();
  };
  return { host, start, click, cleanup: () => { root.unmount(); host.remove(); } };
}

afterEach(() => vi.clearAllMocks());

test("a large partial export lists its omissions and retries a canceled or failed save against the same review", async () => {
  vi.mocked(preparePortableExport).mockResolvedValue(review);
  vi.mocked(savePortableExport).mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("保存失敗")).mockResolvedValueOnce(true);
  const { host, start, click, cleanup } = await mount();
  try {
    start();
    await vi.waitFor(() => expect(host.querySelector("dialog[open]")?.textContent).toContain("100 MB"));
    for (const text of ["110 MB", "147 MB", "example.org", "別紙.pdf", "4行", "取得失敗"]) {
      expect(host.textContent).toContain(text);
    }
    click("代替表示付きで保存");
    await vi.waitFor(() => expect(savePortableExport).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(host.textContent).toContain("代替表示付きで保存"));
    click("代替表示付きで保存");
    await vi.waitFor(() => expect(host.textContent).toContain("保存失敗"));
    click("代替表示付きで保存");
    await vi.waitFor(() => expect(host.textContent).toContain("完了"));
    expect(preparePortableExport).toHaveBeenCalledOnce();
    expect(savePortableExport).toHaveBeenCalledTimes(3);
    expect(savePortableExport).toHaveBeenLastCalledWith(review);
    expect(host.querySelector("dialog")).toBeNull();
  } finally {
    cleanup();
  }
  expect(discardPortableExport).not.toHaveBeenCalled();
});

test("canceling preparation discards the late result without replacing a new review", async () => {
  let finish!: (review: PortableExportReview) => void;
  const late = new Promise<PortableExportReview>((resolve) => { finish = resolve; });
  vi.mocked(preparePortableExport).mockReturnValueOnce(late).mockResolvedValueOnce({ ...review, jobId: "job-2" });
  const { host, start, click, cleanup } = await mount();
  try {
    start();
    await vi.waitFor(() => expect(host.textContent).toContain("準備中"));
    click("中止");
    await vi.waitFor(() => expect(host.querySelector("dialog")).toBeNull());
    start();
    await vi.waitFor(() => expect(host.textContent).toContain("代替表示付きで保存"));
    finish(review);
    await vi.waitFor(() => expect(discardPortableExport).toHaveBeenCalledWith("job-1"));
    click("中止");
    expect(discardPortableExport).toHaveBeenCalledWith("job-2");
    expect(savePortableExport).not.toHaveBeenCalled();
  } finally {
    cleanup();
  }
});
