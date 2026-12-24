import { afterEach, expect, test, vi } from "vitest";
import "../../../src/App.css";
import { renderMarkdownPreview } from "../../../src/adapters/browser/browserMarkdownPreviewRenderer";
import { mountPreview } from "../support/mountPreview";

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

test.each(["col", "row"])("a 3 x 2 layout with outer %s centers every paragraph in its allocated box", async outer => {
  const columns = outer === "row";
  const groups = columns ? 3 : 2;
  await render([
    "<!-- k width:600px height:360px -->",
    `<!-- k { layout:${outer} ratio:${columns ? "1:1:1" : "1:1"} align:center valign:center -->`,
    ...Array.from({ length: groups }, (_, index) => [
      `<!-- k { layout:${columns ? "col" : "row"} ratio:${columns ? "1:1" : "1:1:1"} -->`,
      Array.from({ length: 6 / groups }, (_, item) => `${index}-${item}`).join("\n\n"),
      "<!-- } -->",
    ]).flat(),
    "<!-- } -->",
  ].join("\n"));
  const blocks = body.querySelectorAll("p");
  expect(blocks).toHaveLength(6);
  const grid = body.firstElementChild!.getBoundingClientRect();
  blocks.forEach((p, i) => {
    const rect = p.getBoundingClientRect();
    const left = grid.left + (columns ? Math.floor(i / 2) : i % 3) * 200;
    const top = grid.top + (columns ? i % 2 : Math.floor(i / 3)) * 180;
    expect(rect.width).toBeCloseTo(200, 1);
    expect(rect.height).toBeCloseTo(180, 1);
    const range = document.createRange();
    range.selectNodeContents(p);
    const text = range.getBoundingClientRect();
    expect(Math.abs(text.left + text.width / 2 - left - 100)).toBeLessThan(2);
    expect(Math.abs(text.top + text.height / 2 - top - 90)).toBeLessThan(4);
  });
});

test("image and video alignment applies to content inside the slot and keeps its aspect ratio", async () => {
  await render([
    "<!-- k width:400px height:120px -->",
    "<!-- k { layout:row ratio:1:1 align:right valign:top -->",
    "![](a.png)", "", "<!-- k valign:bottom -->", "![](a.mp4)", "<!-- } -->",
  ].join("\n"));
  const media = Array.from(body.querySelectorAll<HTMLElement>("img, video"));
  expect(media.map(el => getComputedStyle(el).objectPosition)).toEqual(["100% 0%", "100% 100%"]);
  for (const el of media) {
    expect(getComputedStyle(el).objectFit).toBe("contain");
    expect(el.getBoundingClientRect().width).toBe(200);
    expect(el.getBoundingClientRect().height).toBe(120);
  }
});

test("each layout and child edge can override shorthand without double counting", async () => {
  const boxes = await render([
    "<!-- k width:320px height:160px padding:5px(left:15px) -->",
    "<!-- k { layout:row ratio:1:2 gap:12px margin:4px margin_top:6px padding:5px padding_left:12px -->",
    "A", "", "<!-- k margin(right:8px) padding(bottom:9px) -->", "B", "<!-- } -->",
  ].join("\n"));
  expect(boxes.map(box => [box.width, box.height])).toEqual([[96, 150], [192, 150]]);
  const [a, b] = Array.from(body.querySelectorAll("p"));
  expect([a.offsetWidth, b.offsetWidth, b.offsetHeight]).toEqual([88, 180, 140]);
  expect(getComputedStyle(a).padding).toBe("5px 5px 5px 12px");
  expect(getComputedStyle(b).padding).toBe("5px 5px 9px 12px");
  expect(getComputedStyle(b).margin).toBe("6px 8px 4px 4px");
});

test("layout insets and gaps precede the split, then each margin and padding apply once", async () => {
  for (const preceding of [true, false]) {
    const slots = await render([
      "<!-- k width:320px height:140px border_size:2px padding:8px" + (preceding ? " ratio:1:2" : "") + " -->",
      "<!-- k { layout:row" + (preceding ? "" : " ratio:1:2") + " gap:12px margin:4px padding:6px -->",
      "A", "", "<!-- k padding:2px -->", "B", "<!-- } -->",
    ].join("\n"));
    expect(slots.map(slot => slot.width)).toEqual([96, 192]);
    expect(slots[1].left - slots[0].right).toBeCloseTo(12, 1);
    expect(slots[0].left - body.getBoundingClientRect().left).toBeCloseTo(10, 1);
    body.querySelectorAll("p").forEach((block, index) => {
      const box = block.getBoundingClientRect();
      expect(box.width).toBeCloseTo(slots[index].width - 8, 1);
      expect(box.height).toBeCloseTo(112, 1);
      expect(box.left - slots[index].left).toBeCloseTo(4, 1);
      expect(box.top - slots[index].top).toBeCloseTo(4, 1);
      expect(getComputedStyle(block).paddingLeft).toBe(index === 0 ? "6px" : "2px");
    });
  }
});

test.each(["row", "col"])("%s centers fixed tracks separately from a smaller child", async axis => {
  const horizontal = axis === "row";
  const slots = await render([
    "<!-- k width:300px height:300px " + (horizontal ? "align:center" : "valign:center") + " -->",
    "<!-- k { layout:" + axis + " ratio:100px:100px width:60px height:60px margin:auto -->",
    "A", "", "B", "<!-- } -->",
  ].join("\n"));
  const grid = body.firstElementChild!.getBoundingClientRect();
  const start = horizontal ? "left" : "top";
  expect(slots[0][start] - grid[start]).toBeCloseTo(50, 1);
  expect(slots[1][start] - grid[start]).toBeCloseTo(150, 1);
  body.querySelectorAll("p").forEach((p, index) => {
    const rect = p.getBoundingClientRect();
    expect(rect[start] - slots[index][start]).toBeCloseTo(20, 1);
    expect(rect.width).toBeCloseTo(60, 1);
    expect(rect.height).toBeCloseTo(60, 1);
  });
});

test.each(["col", "column", "row"])("%s fills both axes and respects fit and percentages", async axis => {
  const vertical = axis !== "row";
  const size = vertical ? "height" : "width";
  const start = vertical ? "top" : "left";
  const end = vertical ? "bottom" : "right";
  const placement = "margin:auto 0 0 auto align:center valign:center";
  const slots = await render([
    "<!-- k height:640px -->",
    `<!-- k { layout:${axis} ratio:1:1:1:1:1 gap:10px ${placement} -->`,
    "A", "",
    "<!-- k block_background:#ddd border_size:2px padding:6px -->", "B", "",
    `<!-- k ${size}:fit -->`, "C", "",
    `<!-- k ${size}:50% -->`, "D", "",
    `<!-- k ${size}:100% -->`, "E",
    "<!-- } -->",
  ].join("\n"));
  expect(slots).toHaveLength(5);
  const blocks = body.querySelectorAll("p");
  expect(blocks).toHaveLength(5);
  blocks.forEach((block, index) => {
    const slot = slots[index];
    const box = block.getBoundingClientRect();
    expect(slot[size]).toBeCloseTo(120, 1);
    expect(box[end]).toBeCloseTo(slot[end], 1);
    expect(box[vertical ? "width" : "height"]).toBeCloseTo(640, 1);
    if (index === 2) {
      expect(box[size]).toBeGreaterThan(0);
      expect(box[size]).toBeLessThan(slot[size] / 2);
    } else {
      expect(box[size]).toBeCloseTo(index === 3 ? 60 : 120, 1);
    }
    const range = document.createRange();
    range.selectNodeContents(block);
    const text = range.getBoundingClientRect();
    // Font ascenders and descenders need not be symmetric inside a line box.
    expect(Math.abs(text[start] + text[size] / 2 - box[start] - box[size] / 2)).toBeLessThan(4);
  });
});

test("a nested layout fills its outer track and sizes its own children on the inner axis", async () => {
  await render([
    "<!-- k height:310px -->", "<!-- k { layout:col ratio:1:2 gap:10px -->",
    "<!-- k { layout:row ratio:1:3 -->",
    "A", "", "B", "<!-- } -->", "",
    "C", "<!-- } -->",
  ].join("\n"));
  const inner = body.querySelector('[data-kmark-ratio="row"]')!;
  expect(inner.getBoundingClientRect().height).toBeCloseTo(100, 1);
  const [a, b, c] = Array.from(body.querySelectorAll("p"), block => block.getBoundingClientRect());
  expect(a.width).toBeCloseTo(160, 1);
  expect(b.width).toBeCloseTo(480, 1);
  expect(a.height).toBeCloseTo(100, 1);
  expect(b.height).toBeCloseTo(100, 1);
  expect(c.height).toBeCloseTo(200, 1);
});

test("each block uses its own vertical position in a row, with the scope default between overrides", async () => {
  const slots = await render([
    "<!-- k height:60mm -->", "<!-- k { layout:row ratio:1:1:1 gap:4mm height:fit margin:auto 0 -->",
    "<!-- k margin:0 -->", "A", "",
    "B", "",
    "<!-- k margin:auto 0 0 -->", "C",
    "<!-- } -->",
  ].join("\n"));
  expect(slots).toHaveLength(3);
  const blocks = body.querySelectorAll("p");
  expect(blocks).toHaveLength(3);
  slots.forEach((slot, index) => {
    const block = blocks[index].getBoundingClientRect();
    expect(slot.height).toBeCloseTo(60 * 96 / 25.4, 1);
    expect(block.height).toBeLessThan(slot.height / 2);
    expect(block.top - slot.top).toBeCloseTo((slot.height - block.height) * index / 2, 1);
  });
});

test("natural rows align vertically without consuming horizontal space and columns align horizontally", async () => {
  await render([
    "<!-- k { layout:row width:90px gap:12px margin:auto 0 0 -->",
    "<!-- k height:40px -->", "A", "",
    "<!-- k height:120px -->", "B", "",
    "<!-- k height:40px margin:auto 0 -->", "C",
    "<!-- } -->",
  ].join("\n"));
  const row = Array.from(body.querySelectorAll("p"), p => p.getBoundingClientRect());
  expect(row).toHaveLength(3);
  const left = body.getBoundingClientRect().left;
  row.forEach((box, index) => {
    expect(box.width).toBeCloseTo(90, 1);
    expect(box.left - left).toBeCloseTo(index * 102, 1);
  });
  expect(row[0].bottom).toBeCloseTo(row[1].bottom, 1);
  expect(row[2].top - row[1].top).toBeCloseTo(40, 1);

  await render([
    "<!-- k { layout:column width:90px height:40px gap:12px margin:0 0 0 auto -->",
    "A", "",
    "<!-- k margin:0 auto -->", "B",
    "<!-- } -->",
  ].join("\n"));
  const [first, second] = Array.from(body.querySelectorAll("p"), p => p.getBoundingClientRect());
  const bounds = body.getBoundingClientRect();
  expect(first.right).toBeCloseTo(bounds.right, 1);
  expect(second.left - bounds.left).toBeCloseTo((bounds.width - 90) / 2, 1);
  expect(second.top - first.bottom).toBeCloseTo(12, 1);
});

test("an inner layout occupies one outer slot and sets defaults only for its own children", async () => {
  await render([
    "<!-- k height:240px -->", "<!-- k { layout:row ratio:1:1 margin:auto 0 0 auto -->",
    "<!-- k width:180px height:120px -->", "<!-- k { layout:column ratio:1:1 -->",
    "<!-- k width:80px height:32px -->", "A", "",
    "<!-- k width:80px height:32px -->", "B",
    "<!-- } -->", "",
    "<!-- k width:80px height:32px -->", "C",
    "<!-- } -->",
  ].join("\n"));
  const outer = body.querySelector('[data-kmark-ratio="row"]')!;
  const slots = outer.querySelectorAll(":scope > .kmark-ratio-slot");
  expect(slots).toHaveLength(2);
  const inner = slots[0].querySelector('[data-kmark-ratio="column"]')!;
  const childSlots = inner.querySelectorAll(":scope > .kmark-ratio-slot");
  expect(childSlots).toHaveLength(2);
  for (const [i, item] of [inner, slots[1].querySelector("p")!].entries()) {
    const box = item.getBoundingClientRect();
    const slot = slots[i].getBoundingClientRect();
    expect(box.right).toBeCloseTo(slot.right, 1);
    expect(box.bottom).toBeCloseTo(slot.bottom, 1);
  }
  for (const slot of childSlots) {
    const p = slot.querySelector("p")!.getBoundingClientRect();
    const bounds = slot.getBoundingClientRect();
    expect(p.left).toBeCloseTo(bounds.left, 1);
    expect(p.top).toBeCloseTo(bounds.top, 1);
  }
});

test("fixed tracks pack at the start and internal alignment stays inside the placed block", async () => {
  for (const axis of ["row", "column"]) {
    const slots = await render([
      "<!-- k height:400px -->", `<!-- k { layout:${axis} ratio:180px:180px gap:10px margin:auto 0 0 auto -->`,
      "<!-- k width:140px height:100px align:left valign:top -->", "A", "",
      "<!-- k height:100px valign:bottom -->", "B",
      "<!-- } -->",
    ].join("\n"));
    const grid = body.querySelector(".kmark-scope")!.getBoundingClientRect();
    expect(slots[0].left).toBeCloseTo(grid.left, 1);
    expect(slots[0].top).toBeCloseTo(grid.top, 1);
    expect(axis === "row" ? slots[1].right - grid.left : slots[1].bottom - grid.top).toBeCloseTo(370, 1);
    body.querySelectorAll("p").forEach((p, index) => {
      const rect = p.getBoundingClientRect();
      expect(rect.bottom).toBeCloseTo(slots[index].bottom, 1);
      expect(rect.right).toBeCloseTo(slots[index].right, 1);
      const range = document.createRange();
      range.selectNodeContents(p);
      const text = range.getBoundingClientRect();
      if (index === 0) {
        expect(text.top - rect.top).toBeLessThan(20);
        expect(text.left).toBeCloseTo(rect.left, 1);
      } else {
        expect(rect.bottom - text.bottom).toBeLessThan(20);
      }
    });
  }
});

test("a poster frame keeps the video's physical position in a natural column", async () => {
  const preview = mountPreview();
  try {
    const rendered = await renderMarkdownPreview([
      "<!-- k { layout:column margin_left:auto align:right valign:bottom -->",
      "<!-- k width:120px height:60px padding_left:5px border_size:2px video_poster:poster.png -->",
      "![](demo.mp4)", "<!-- } -->",
    ].join("\n"), null, "standard");
    preview.render(rendered);
    await vi.waitFor(() => {
      const frame = preview.host.querySelector(".kmark-video-frame")!;
      const grid = frame.closest(".kmark-scope")!.getBoundingClientRect();
      expect((frame as HTMLElement).style.marginLeft).toBe("auto");
      const video = frame.querySelector("video")!;
      const poster = frame.querySelector(".kmark-video-poster-image")!;
      for (const el of [video, poster]) {
        expect(getComputedStyle(el).objectPosition).toBe("100% 100%");
        expect(getComputedStyle(el).paddingLeft).toBe("5px");
        expect(getComputedStyle(el).borderLeftWidth).toBe("2px");
      }
      expect(frame.getBoundingClientRect().right).toBeCloseTo(grid.right, 0);
      expect(frame.getBoundingClientRect().width).toBeLessThan(grid.width);
    });
  } finally {
    preview.dispose();
  }
});

test("video metadata keeps the track height and an explicit poster frame size", async () => {
  const preview = mountPreview();
  try {
    const rendered = await renderMarkdownPreview([
      "<!-- k height:200px -->", "<!-- k { layout:col ratio:1:1 -->",
      "![](first.mp4)", "",
      "<!-- k width:80px height:50% video_poster:poster.png -->", "![](second.mp4)", "<!-- } -->",
    ].join("\n"), null, "standard");
    preview.render(rendered);
    const videos = preview.host.querySelectorAll("video");
    expect(videos).toHaveLength(2);
    for (const video of videos) {
      Object.defineProperties(video, { videoWidth: { value: 640 }, videoHeight: { value: 360 } });
      video.dispatchEvent(new Event("loadedmetadata"));
    }
    expect(videos[0].getBoundingClientRect().height).toBeCloseTo(100, 1);
    for (const element of [videos[1], videos[1].closest(".kmark-video-frame")!]) {
      expect(element.getBoundingClientRect().width).toBeCloseTo(80, 1);
      expect(element.getBoundingClientRect().height).toBeCloseTo(50, 1);
    }
  } finally {
    preview.dispose();
  }
});

test("image-only paragraphs reserve fixed tracks and divide the remaining width after gaps", async () => {
  const image = "![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='900'%20height='450'/%3E)";
  const slots = await render("<!-- k { ratio:60pt:1:2 gap:10px -->\n" + [image, image, image].join("\n") + "\n<!-- } -->");
  expect(slots.map(slot => slot.width)).toEqual([80, 180, 360]);
  await Promise.all([...body.querySelectorAll("img")].map(element => element.decode()));
  const images = [...body.querySelectorAll("img")];
  expect(images.map(img => [img.width, img.height])).toEqual([[80,180],[180,180],[360,180]]);
  for (const img of images) expect(getComputedStyle(img).objectFit).toBe("contain");
});

test("the track includes margins and bounds intrinsic media on its own axis", async () => {
  const image = "![](data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='100'%20height='300'/%3E)";
  const slots = await render([
    "<!-- k height:300px -->", "<!-- k { layout:col ratio:1:1:1 -->",
    image, "", "![](scene.obj)", "",
    "<!-- k margin:5px border_size:1px padding:2px -->", "A", "<!-- } -->",
  ].join("\n"));
  const img = body.querySelector("img")!;
  await img.decode();
  expect(img.getBoundingClientRect().height).toBeCloseTo(slots[0].height, 1);
  expect(img.getBoundingClientRect().width).toBeCloseTo(slots[0].width, 1);
  expect(getComputedStyle(img).objectFit).toBe("contain");
  expect(body.querySelector(".kmark-model-viewer")!.getBoundingClientRect().height).toBeCloseTo(slots[1].height, 1);
  const p = body.querySelector("p")!.getBoundingClientRect();
  expect(p.top - slots[2].top).toBeCloseTo(5, 1);
  expect(slots[2].bottom - p.bottom).toBeCloseTo(5, 1);
});

test("vertical grids use authored height or natural height with fractional tracks", async () => {
  const fixed = await render("<!-- k height:400px -->\n<!-- k { layout:col ratio:1:2 gap:10px -->\nA\n\nB\n<!-- } -->");
  expect(fixed.map(slot => slot.height)).toEqual([130,260]);
  const natural = await render("<!-- k { layout:column ratio:1:2 -->\nA\n\nB\n<!-- } -->");
  expect(natural[0].height).toBeGreaterThan(0);
  expect(natural[1].height).toBeCloseTo(2 * natural[0].height, 1);
});

test("wrap repeats track sizes, leaves the last slot empty and count errors preserve all content", async () => {
  const source = "<!-- k { layout:row ratio:1:3 wrap:true -->\nA\n\nB\n\nC\n<!-- } -->";
  const slots = await render(source);
  expect(slots.map(slot => slot.width)).toEqual([160,480,160]);
  expect(slots[2].top).toBeGreaterThan(slots[1].top);
  expect(await render(source.replace("wrap:true", "wrap:false"))).toHaveLength(0);
  expect(body.textContent?.replace(/\s/gu, "")).toBe("ABC");
});
