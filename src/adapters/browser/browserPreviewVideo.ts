type Player = {
  readonly video: HTMLVideoElement;
  readonly attributes: ReadonlyMap<string, string>;
};

function sourceKey(video: HTMLVideoElement, authoredSrc = video.getAttribute("src")): string {
  return JSON.stringify([
    authoredSrc, video.dataset.kmarkVideoSource,
    ...Array.from(video.querySelectorAll("source"), source => source.getAttribute("src")),
  ]);
}

function authoredAttributes(video: HTMLVideoElement): ReadonlyMap<string, string> {
  return new Map(Array.from(video.attributes, attribute => [attribute.name, attribute.value]));
}

function updatePlayer(previous: Player, next: HTMLVideoElement): Player {
  const { video, attributes } = previous;
  const updated = authoredAttributes(next);
  // Only diff authored attributes. Reassigning an unchanged src starts another
  // media load, and runtime size, mute and playback state belong to the player.
  for (const name of new Set([...attributes.keys(), ...updated.keys()])) {
    const value = updated.get(name);
    if (attributes.get(name) === value) continue;
    if (value === undefined) video.removeAttribute(name);
    else video.setAttribute(name, value);
    if (name === "muted") video.muted = value !== undefined;
    if (name === "poster") {
      delete video.dataset.kmarkVideoPoster;
      delete video.dataset.kmarkVideoPosterImageState;
    }
    if (name === "data-kmark-video-poster-time") {
      delete video.dataset.kmarkVideoPosterFrameReady;
      delete video.dataset.kmarkVideoPosterPlaybackStarted;
    }
  }
  return { video, attributes: updated };
}

function releasePlayer({ video }: Player): void {
  video.pause();
  video.removeAttribute("src");
  video.querySelectorAll("source").forEach(source => source.remove());
  video.load();
}

const SLOT = "data-kmark-video-slot";

/** Scoped to a single document preview. Resolve detached slots together after
 * all React page mounts/unmounts, so a move between sheets is one operation.
 * Pending media stays in the inert template document until a player is needed. */
export class PreviewVideoSession {
  private readonly pending = new WeakMap<Element, HTMLVideoElement>();
  private players: Player[] = [];

  prepare(fragment: DocumentFragment): void {
    for (const video of fragment.querySelectorAll("video")) {
      const marker = fragment.ownerDocument.createElement("span");
      marker.setAttribute(SLOT, "");
      this.pending.set(marker, video);
      video.replaceWith(marker);
    }
  }

  sync(viewport: HTMLElement): void {
    const retained = new Map(this.players.map(player => [player.video, player]));
    const detached = new Map<string, Player[]>();
    for (const player of this.players) {
      if (viewport.contains(player.video)) continue;
      // A WebView-local blob URL is a playback detail, not a change of source.
      const key = sourceKey(player.video, player.attributes.get("src"));
      const group = detached.get(key) ?? [];
      group.push(player);
      detached.set(key, group);
    }
    const slots = Array.from(viewport.querySelectorAll(`video,[${SLOT}]`));
    const matched = new Map<Element, Player>();
    // Reserve unchanged positions before filling other slots. If just the first
    // of two identical clips gets a new src, the second must keep its player.
    if (slots.length === this.players.length) {
      slots.forEach((slot, index) => {
        const next = this.pending.get(slot);
        const previous = this.players[index];
        if (!next || previous.video.dataset.kmarkVideoAlt !== next.dataset.kmarkVideoAlt) return;
        const group = detached.get(sourceKey(next));
        if (!group) return;
        const match = group.indexOf(previous);
        if (match < 0) return;
        group.splice(match, 1);
        matched.set(slot, previous);
      });
    }
    const players: Player[] = [];
    for (const slot of slots) {
      if (slot instanceof HTMLVideoElement) {
        const player = retained.get(slot);
        if (player) players.push(player);
        continue;
      }
      const next = this.pending.get(slot);
      if (!next) continue;
      // Descriptions distinguish repeated uses of a clip. Otherwise pair
      // occurrences in document order, independent of source lines and pages.
      let previous = matched.get(slot);
      if (!previous) {
        const group = detached.get(sourceKey(next));
        const index = group?.findIndex(item => item.video.dataset.kmarkVideoAlt === next.dataset.kmarkVideoAlt) ?? -1;
        [previous] = group?.splice(Math.max(index, 0), 1) ?? [];
      }
      const player = previous ? updatePlayer(previous, next) : { video: next, attributes: authoredAttributes(next) };
      // A reused player can carry the intrinsic dimensions of a previous
      // standalone layout, even when its authored attributes did not change.
      if (previous && slot.parentElement?.classList.contains("kmark-ratio-content")) {
        player.video.removeAttribute("width");
        player.video.removeAttribute("height");
        player.video.style.height = next.style.height;
      }
      slot.replaceWith(player.video);
      players.push(player);
    }
    for (const group of detached.values()) group.forEach(releasePlayer);
    this.players = players;
  }

  dispose(): void {
    this.players.forEach(releasePlayer);
    this.players = [];
  }
}

/** Live playback and paper measurement use the same sizing policy. Inside
 * a track the video supplies an aspect ratio, while the track owns size. */
export function applyVideoIntrinsicSize(
  box: HTMLVideoElement, source: HTMLVideoElement, root: HTMLElement = box,
): void {
  if (source.videoWidth <= 0 || source.videoHeight <= 0) return;
  const ratio = `${source.videoWidth} / ${source.videoHeight}`;
  box.style.aspectRatio = ratio;
  if (root.parentElement?.classList.contains("kmark-ratio-content")) {
    if (root !== box) root.style.aspectRatio = ratio;
    return;
  }
  // A fixed-height box can have its own aspect ratio and object-position.
  // Supply intrinsic dimensions only when the height follows the media.
  if (!box.style.height || box.style.height === "auto") {
    box.width = source.videoWidth;
    box.height = source.videoHeight;
    box.style.height = "auto";
  }
}

/** Use source-free video boxes with the same browser sizing rules as the
 * visible players. Cached metadata also works for multiple copies of a clip. */
export function prepareVideoMeasurements(template: HTMLTemplateElement, viewport?: HTMLElement | null): (html: string) => string {
  const clips = Array.from(template.content.querySelectorAll("video"));
  if (clips.length === 0) return html => html;
  const live = new Map(Array.from(viewport?.querySelectorAll("video") ?? [], video => [sourceKey(video), video]));
  for (const [index, clip] of clips.entries()) {
    const box = clip.cloneNode(false) as HTMLVideoElement;
    box.removeAttribute("src");
    box.removeAttribute("poster");
    box.removeAttribute("autoplay");
    box.dataset.kmarkMeasureVideo = String(index);
    const player = live.get(sourceKey(clip));
    clip.replaceWith(box);
    if (player) applyVideoIntrinsicSize(box, player);
  }
  return html => {
    if (!html.includes("data-kmark-measure-video")) return html;
    const result = document.createElement("template");
    result.innerHTML = html;
    for (const box of result.content.querySelectorAll("video[data-kmark-measure-video]")) {
      const original = clips[Number(box.getAttribute("data-kmark-measure-video"))];
      if (original) box.replaceWith(original.cloneNode(true));
    }
    return result.innerHTML;
  };
}
