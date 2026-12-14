function parseKmarkVideoPosterTime(video: HTMLVideoElement): number | null {
  const value = Number(video.dataset.kmarkVideoPosterTime);

  return Number.isFinite(value) && value >= 0 ? value : null;
}

function clampVideoTime(video: HTMLVideoElement, seconds: number): number {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return Math.min(seconds, video.duration);
  }

  return seconds;
}

export function prepareKmarkVideoPosterFrame(video: HTMLVideoElement): () => void {
  const posterTime = parseKmarkVideoPosterTime(video);

  if (posterTime === null) {
    return () => {};
  }

  const seekPosterFrame = () => {
    if (video.dataset.kmarkVideoPosterPlaybackStarted === "true" || video.dataset.kmarkVideoPosterFrameReady === "true") {
      return;
    }

    const posterFrameTime = clampVideoTime(video, posterTime);

    if (Math.abs(video.currentTime - posterFrameTime) > 0.05) {
      try {
        video.currentTime = posterFrameTime;
      } catch {
        return;
      }
    }

    video.dataset.kmarkVideoPosterFrameReady = "true";
  };
  const handlePlay = () => {
    if (video.dataset.kmarkVideoPosterPlaybackStarted === "true") {
      return;
    }

    video.dataset.kmarkVideoPosterPlaybackStarted = "true";

    if (video.dataset.kmarkVideoPosterFrameReady === "true" && posterTime > 0) {
      try {
        video.currentTime = 0;
      } catch {
        // Playback can continue from the browser-selected position if seeking is unavailable.
      }
    }
  };

  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
    seekPosterFrame();
  } else {
    video.addEventListener("loadedmetadata", seekPosterFrame);
  }

  video.addEventListener("play", handlePlay);

  return () => {
    video.removeEventListener("loadedmetadata", seekPosterFrame);
    video.removeEventListener("play", handlePlay);
  };
}

/** Serializing a preview for printing discards the playback position. Seek in
 * the print document and wait for a decoded frame without touching the editor.
 * Explicit poster images take precedence. Missing media must not block printing. */
export async function preparePrintVideoFrame(video: HTMLVideoElement, defaultSeconds: number | null): Promise<void> {
  const seconds = parseKmarkVideoPosterTime(video) ?? defaultSeconds;
  if (seconds === null || video.poster || video.dataset.kmarkVideoPoster || video.error) return;
  video.autoplay = false;
  video.pause();
  video.controls = false;
  await new Promise<void>(resolve => {
    const events = ["loadedmetadata", "loadeddata", "seeked", "error"];
    const finish = () => {
      clearTimeout(timer);
      for (const event of events) video.removeEventListener(event, update);
      resolve();
    };
    const timer = window.setTimeout(finish, 5000);
    function update() {
      if (video.error) return finish();
      if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return;
      const time = clampVideoTime(video, seconds!);
      if (Math.abs(video.currentTime - time) > 0.05) {
        try { video.currentTime = time; } catch { finish(); }
      } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) finish();
    }
    for (const event of events) video.addEventListener(event, update);
    video.preload = "auto";
    update();
  });
}
