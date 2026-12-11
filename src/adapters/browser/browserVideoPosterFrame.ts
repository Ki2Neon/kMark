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
    if (video.dataset.kmarkVideoPosterPlaybackStarted === "true") {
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
