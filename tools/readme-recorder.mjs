// A frame is one 40 ms tick. Hold the last rendered image for reading pauses
// instead of encoding copies. All user interaction happens in the actual app.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export const viewport = { width: 1120, height: 630 };
const fps = 25;

export function ffmpeg(directory) {
  return (...args) => execFileSync(process.env.FFMPEG || "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd: directory, stdio: "inherit" });
}

async function encode(directory, frames, out, name) {
  const run = ffmpeg(directory);
  const duration = frames.reduce((sum, f) => sum + f.ticks, 0) / fps;
  if (duration < 5 || duration > 9) throw new Error(`${name}: ${duration}s outside 5–9s`);
  const timeline = frames.map(({ file, ticks }) => `file '${file}'\nduration ${ticks / fps}\n`).join("");
  await writeFile(resolve(directory, "frames.txt"), timeline);
  const input = ["-f", "concat", "-i", "frames.txt"];
  const file = name + ".gif";
  run(...input, "-vf", "palettegen", "palette.png");
  run(...input, "-i", "palette.png", "-filter_complex", "paletteuse=dither=none:diff_mode=rectangle",
    "-fps_mode", "vfr", "-loop", "0", "-final_delay", String(frames.at(-1).ticks * 100 / fps), file);
  run("-xerror", "-i", file, "-f", "null", "-");
  await copyFile(resolve(directory, file), resolve(out, file));
  const { size } = await stat(resolve(out, file));
  console.log(`${file}: ${frames.length} frames, ${duration}s, ${Math.ceil(size / 1024)} KiB`);
}

// Neither the mouse pointer nor keyboard shortcuts appear in Chromium screenshots.
// Attach annotations to the current top layer without intercepting input.
async function annotate({ pointer, label, pulse }) {
  const host = document.fullscreenElement ?? document.querySelector("dialog[open]") ?? document.body;
  let mark = document.getElementById("capture-overlay");
  if (!mark) {
    mark = document.createElement("div");
    mark.id = "capture-overlay";
    mark.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none";
    mark.innerHTML = `<svg width="64" height="64" style="position:absolute;overflow:visible">
      <circle cx="24" cy="24" stroke="#ff9f23" stroke-width="3" fill="#ffb13b" fill-opacity=".32"/>
      <path d="M24 24l4 26 6-7 6 11 5-3-6-11 9-1z" fill="#0a3048" stroke="white"
        stroke-width="2" stroke-linejoin="round" style="filter:drop-shadow(0 1px 2px #00162e88)"/>
      </svg><span style="position:absolute;bottom:20px;left:24px;font:600 21px/1.35 'Segoe UI',sans-serif;
        padding:6px 16px 8px;color:white;background:#0b4058;border:2px solid #5de3d6;border-radius:10px;
        box-shadow:0 2px 6px #00162e40"></span>`;
  }
  if (mark.parentNode !== host) host.append(mark);
  const [arrow, badge] = mark.children;
  arrow.style.display = pointer ? "block" : "none";
  if (pointer) {
    const rect = mark.getBoundingClientRect();
    arrow.style.left = pointer.x - rect.x - 24 + "px";
    arrow.style.top = pointer.y - rect.y - 24 + "px";
    arrow.firstElementChild.setAttribute("r", pulse || 0);
  }
  badge.hidden = !label;
  badge.textContent = label;
  await document.fonts.ready;
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
}

export async function record(name, app, scene) {
  const { out, page, editor } = app;
  const parent = resolve(import.meta.dirname, "../artifacts/readme-gif");
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(resolve(parent, name + "-"));
  console.log(directory);
  const frames = [];
  await page.addStyleTag({ content: `:root { --edit-font-size: 19px !important }
    .cm-cursorLayer { animation: none !important }
    .cm-content { font-family: Consolas, Meiryo, monospace !important }` });
  let pointer;
  async function frame(ticks = 1, label = "", source = page, pulse = 0) {
    const file = String(frames.length).padStart(3, "0") + ".png";
    await source.evaluate(annotate, { pointer: source === page ? pointer : null, label, pulse });
    await source.screenshot({ path: resolve(directory, file), caret: "hide" });
    frames.push({ file, ticks });
  }
  function hold(ticks) {
    frames.at(-1).ticks += ticks;
  }
  async function move(target, ticks = 10, arc = 0) {
    const box = target.boundingBox ? await target.boundingBox() : target;
    if (!box) throw new Error("Invisible pointer target " + target);
    const x = box.x + (box.width ?? 0) / 2, y = box.y + (box.height ?? 0) / 2;
    const start = pointer ?? { x: 270, y: 258 };
    for (let i = 1; i <= ticks; i++) {
      const t = (1 - Math.cos(Math.PI * i / ticks)) / 2;
      pointer = {
        x: start.x + (x - start.x) * t,
        y: start.y + (y - start.y) * t + arc * Math.sin(Math.PI * t),
      };
      await page.mouse.move(pointer.x, pointer.y);
      await frame();
    }
  }
  async function click(target, ticks, action = () => page.mouse.click(pointer.x, pointer.y)) {
    await move(target, ticks);
    await frame(1, "", page, 10);
    await frame(2, "", page, 19);
    await action();
  }
  const hide = () => { pointer = undefined; };
  const line = text => editor.locator(".cm-line").filter({ hasText: text }).first();
  const panel = name => page.locator(`.kmark-tools [data-panel="${name}"]`);
  await scene({ ...app, directory, frame, hold, move, click, hide, line, panel });
  await encode(directory, frames, out, name);
}
