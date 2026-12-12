import { prepareKmarkVideoPosterFrame } from "../adapters/browser/browserVideoPosterFrame";
import { t } from "./viewerI18n";

/** Indexed metadata emitted by portable_export::writer, separate from the deduplicated payloads. */
type Resource = {
  id: string;
  blobId: string | null;
  mime: string;
  fileName: string;
  error: string | null;
};

const manifest = document.querySelector<HTMLScriptElement>("body > script#kmark-resources");
const resources: Resource[] = JSON.parse(manifest?.textContent ?? "[]");
const byId = new Map(resources.map((resource) => [resource.id, resource]));
const blocks = new Map(
  Array.from(document.querySelectorAll<HTMLScriptElement>('body > script[type="application/octet-stream"]'))
    .map((script) => [script.id, script]),
);
const blobs = new Map<string, Blob>();
const urls = new Map<string, string>();

// Decode in base64-aligned blocks. In particular, avoid an extra video-sized binary string.
function decodePayload(script: HTMLScriptElement): Blob {
  const encoded = script.textContent ?? "";
  const parts: BlobPart[] = [];
  const blockSize = 512 * 1024;
  for (let offset = 0; offset < encoded.length; offset += blockSize) {
    const bytes = atob(encoded.slice(offset, offset + blockSize));
    const part = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) part[i] = bytes.charCodeAt(i);
    parts.push(part);
  }
  script.remove();
  blocks.delete(script.id);
  return new Blob(parts);
}

function resourceUrl(resource: Resource | undefined, download = false): string | null {
  if (!resource?.blobId) return null;
  const { blobId } = resource;
  const mime = download ? "application/octet-stream" : resource.mime;
  const key = blobId + "/" + mime;
  const cached = urls.get(key);
  if (cached) return cached;
  let blob = blobs.get(blobId);
  if (!blob) {
    const block = blocks.get(blobId);
    if (!block) return null;
    blob = decodePayload(block);
    blobs.set(blobId, blob);
  }
  // A single physical file may have separate download and inline media references.
  const url = URL.createObjectURL(blob.slice(0, blob.size, mime));
  urls.set(key, url);
  return url;
}

function missing(resource?: Resource, reason?: string): HTMLElement {
  const label = document.createElement("span");
  label.className = "kmark-portable-missing";
  label.textContent = [resource?.fileName, t(reason ?? resource?.error ?? "素材を表示できません")]
    .filter(Boolean).join(" — ");
  return label;
}

function hydrateMedia(root: HTMLElement) {
  for (const element of root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("[data-kmark-asset-src]")) {
    const resource = byId.get(element.dataset.kmarkAssetSrc!);
    const url = resourceUrl(resource);
    if (!url) {
      element.replaceWith(missing(resource));
      continue;
    }
    if (element instanceof HTMLVideoElement) {
      const posterId = element.dataset.kmarkAssetPoster;
      if (posterId) {
        const poster = byId.get(posterId);
        const posterUrl = resourceUrl(poster);
        if (posterUrl) element.poster = posterUrl;
        else element.after(missing(poster));
      }
      prepareKmarkVideoPosterFrame(element);
      element.addEventListener("error", () => {
        const reason = element.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
          ? "このブラウザでは動画形式またはコーデックに対応していません"
          : "動画を再生できません";
        element.replaceWith(missing(resource, reason));
      }, { once: true });
    } else {
      element.addEventListener("error", () => element.replaceWith(missing(resource, "画像を表示できません")), { once: true });
    }
    element.src = url;
  }

  for (const viewer of root.querySelectorAll<HTMLElement>("[data-kmark-asset-model]")) {
    const resource = byId.get(viewer.dataset.kmarkAssetModel!);
    const url = resourceUrl(resource);
    if (!url) {
      viewer.replaceWith(missing(resource));
      continue;
    }
    viewer.dataset.kmarkModelDisplaySrc = url;
    const posterId = viewer.dataset.kmarkAssetModelPoster;
    if (posterId) {
      const poster = byId.get(posterId);
      const posterUrl = resourceUrl(poster);
      if (posterUrl) {
        const image = document.createElement("img");
        image.className = "kmark-model-poster";
        image.alt = "";
        image.src = posterUrl;
        viewer.prepend(image);
      } else {
        viewer.after(missing(poster));
      }
    }
  }
}

function hydrateDownloads(root: HTMLElement) {
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[data-kmark-asset-download]")) {
    const resource = byId.get(link.dataset.kmarkAssetDownload!);
    const url = resourceUrl(resource, true);
    if (resource && url) {
      link.href = url;
      link.download = resource.fileName;
    } else {
      link.replaceWith(...link.childNodes, " ", missing(resource));
    }
  }
}

function hydrateDiagrams(root: HTMLElement) {
  for (const svg of root.querySelectorAll<SVGSVGElement>("svg")) {
    const unresolved = new Set<string>();
    function resolveUrl(id: string) {
      const url = resourceUrl(byId.get(id));
      if (!url) unresolved.add(id);
      return url;
    }
    function resolveCss(value: string) {
      return value.replace(/url\(\s*["']?#kmark-asset:([\w-]+)["']?\s*\)/giu, (_, id: string) => {
        const url = resolveUrl(id);
        return url ? 'url("' + url + '")' : "none";
      });
    }
    for (const node of [svg, ...svg.querySelectorAll("*")]) {
      const id = node.getAttribute("data-kmark-asset-href") ?? node.getAttribute("data-kmark-asset-xlink-href");
      if (id) {
        const url = resolveUrl(id);
        if (url) node.setAttribute("href", url);
      }
      if (node.localName === "style" && node.textContent?.includes("kmark-asset:")) {
        node.textContent = resolveCss(node.textContent);
      }
      for (const attribute of node.attributes) {
        if (attribute.value.includes("kmark-asset:")) attribute.value = resolveCss(attribute.value);
      }
    }
    for (const id of unresolved) svg.after(missing(byId.get(id)));
  }
}

function setupTheme() {
  const toggle = document.querySelector<HTMLButtonElement>("body > header > #kmark-theme-toggle")!;
  const setDark = (dark: boolean) => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const label = t(dark ? "ライト表示" : "ダーク表示");
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
  };
  setDark(matchMedia("(prefers-color-scheme: dark)").matches);
  toggle.addEventListener("click", () => setDark(document.documentElement.dataset.theme !== "dark"));
}

const root = document.querySelector<HTMLElement>("main.markdown-body")!;
setupTheme();
hydrateMedia(root);
hydrateDownloads(root);
hydrateDiagrams(root);
