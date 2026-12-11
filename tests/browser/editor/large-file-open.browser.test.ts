import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import App from "../../../src/App";
import { createBrowserMarkdownDocumentGateway } from "../../../src/adapters/browser/browserMarkdownDocumentGateway";
import { initializeKmarkWeb } from "../../../src/wasm/kmarkWeb";

const WARNING_BYTES = 1024 * 1024;

function markdownFile(byteLength: number): File {
  return new File([new Uint8Array(byteLength).fill(65)], "boundaries.md");
}

function selectFile(input: HTMLInputElement, file: File): void {
  const selection = new DataTransfer();
  selection.items.add(file);
  input.files = selection.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test.each([WARNING_BYTES, WARNING_BYTES + 1])("file input checks %i bytes before reading", async (byteLength) => {
  await initializeKmarkWeb();
  const file = markdownFile(byteLength);
  const readText = vi.spyOn(file, "text");
  const confirmOpen = vi.spyOn(window, "confirm").mockImplementation((message) => {
    expect(message).toContain(file.name);
    expect(message).toContain("1 MiB");
    expect(message).toContain(byteLength.toLocaleString());
    expect(readText).not.toHaveBeenCalled();
    return false;
  });
  const gateway = createBrowserMarkdownDocumentGateway();

  const canceled = await gateway.openDocumentFromFile(file);
  expect(confirmOpen).toHaveBeenCalledOnce();
  expect(readText).not.toHaveBeenCalled();
  expect(canceled).toBeNull();
});

test("file input reads a file one byte below the threshold immediately", async () => {
  await initializeKmarkWeb();
  const file = markdownFile(WARNING_BYTES - 1);
  const confirmOpen = vi.spyOn(window, "confirm").mockReturnValue(false);
  const gateway = createBrowserMarkdownDocumentGateway();

  expect((await gateway.openDocumentFromFile(file))?.content.length).toBe(file.size);
  expect(confirmOpen).not.toHaveBeenCalled();
});

test("canceling a browser picker confirmation preserves the preceding save target", async () => {
  await initializeKmarkWeb();
  const file = markdownFile(WARNING_BYTES);
  const readText = vi.spyOn(file, "text");
  const firstHandle = {
    name: "existing.md",
    getFile: async () => new File(["Existing document"], "existing.md"),
    createWritable: async () => ({ write: vi.fn(), close: vi.fn() }),
  };
  const secondHandle = { ...firstHandle, name: file.name, getFile: async () => file };
  const showOpenFilePicker = vi.fn()
    .mockResolvedValueOnce([firstHandle])
    .mockResolvedValue([secondHandle]);
  vi.stubGlobal("showOpenFilePicker", showOpenFilePicker);
  const confirmOpen = vi.spyOn(window, "confirm").mockReturnValue(false);
  const gateway = createBrowserMarkdownDocumentGateway();

  expect((await gateway.openDocumentFromPicker())?.fileName).toBe(firstHandle.name);
  const canceled = await gateway.openDocumentFromPicker();
  expect(readText).not.toHaveBeenCalled();
  expect(canceled).toBeNull();
  const saved = await gateway.saveDocument(firstHandle.name, {
    sessionId: "test",
    revision: 1,
    lineEnding: "lf",
    readCanonicalContent: () => "Updated",
  });
  expect(saved?.fileName).toBe(firstHandle.name);

  confirmOpen.mockReturnValue(true);
  expect((await gateway.openDocumentFromPicker())?.content.length).toBe(file.size);
  expect(readText).toHaveBeenCalledOnce();
});

test("canceling a large fallback file selection keeps the full app document open", async () => {
  await initializeKmarkWeb();
  const originalTitle = document.title;
  const host = document.createElement("div");
  host.id = "root";
  document.body.append(host);
  const root = createRoot(host);
  const confirmOpen = vi.spyOn(window, "confirm").mockReturnValue(false);

  try {
    root.render(createElement(App));
    // The first full-app mount loads the desktop editor chunk and bootstraps a WASM session.
    await vi.waitFor(() => expect(host.querySelector(".cm-content")).not.toBeNull(), { timeout: 10_000 });
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    selectFile(input, new File(["# Retain this document"], "existing.md"));
    await vi.waitFor(() => expect(host.querySelector(".cm-content")?.textContent).toContain("Retain this document"));
    await vi.waitFor(() => expect(document.title).toBe("existing"));

    const largeFile = markdownFile(WARNING_BYTES);
    const readText = vi.spyOn(largeFile, "text");
    selectFile(input, largeFile);
    await vi.waitFor(() => expect(confirmOpen).toHaveBeenCalledOnce());

    expect(readText).not.toHaveBeenCalled();
    expect(host.querySelector(".cm-content")?.textContent).toContain("Retain this document");
    expect(document.title).toBe("existing");
  } finally {
    root.unmount();
    host.remove();
    document.title = originalTitle;
  }
});
