import { afterEach, expect, test } from "vitest";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";

const body = document.createElement("div");
body.className = "markdown-body";
body.style.cssText = "width:640px;padding:0";
afterEach(() => body.remove());

async function render(markdown: string) {
  const preview = await renderMarkdownPreview(markdown, null, "standard");
  if (preview.mode !== "standard") throw new Error("Unexpected page layout");
  body.innerHTML = preview.html;
  document.body.append(body);
  return Array.from(body.querySelectorAll<HTMLElement>(".kmark-ratio-slot"),
    slot => slot.getBoundingClientRect());
}

test("image-only paragraphs reserve fixed tracks and divide the remaining width after gaps", async () => {
  const image = "![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='900'%20height='450'/%3E)";
  const slots = await render("<!-- k { ratio:60pt,1,2 gap:10px -->\n" + [image, image, image].join("\n") + "\n<!-- } -->");
  expect(slots.map(slot => slot.width)).toEqual([80, 180, 360]);
  await Promise.all([...body.querySelectorAll("img")].map(element => element.decode()));
  expect([...body.querySelectorAll("img")].map(img => [img.width, img.height])).toEqual([[80,40],[180,90],[360,180]]);
});

test("vertical grids use authored height or natural height with fractional tracks", async () => {
  const fixed = await render("<!-- k { layout:col ratio:1,2 gap:10px height:400px -->\nA\n\nB\n<!-- } -->");
  expect(fixed.map(slot => slot.height)).toEqual([130,260]);
  const natural = await render("<!-- k { layout:column ratio:1,2 -->\nA\n\nB\n<!-- } -->");
  expect(natural[0].height).toBeGreaterThan(0);
  expect(natural[1].height).toBeCloseTo(2 * natural[0].height, 1);
});

test("wrap repeats track sizes, leaves the last slot empty and count errors preserve all content", async () => {
  const source = "<!-- k { layout:row ratio:1,3 wrap:true -->\nA\n\nB\n\nC\n<!-- } -->";
  const slots = await render(source);
  expect(slots.map(slot => slot.width)).toEqual([160,480,160]);
  expect(slots[2].top).toBeGreaterThan(slots[1].top);
  expect(await render(source.replace("wrap:true", "wrap:false"))).toHaveLength(0);
  expect(body.textContent?.replace(/\s/gu, "")).toBe("ABC");
});
