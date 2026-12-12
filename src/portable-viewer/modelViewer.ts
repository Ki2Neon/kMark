import "./viewer";
import { t } from "./viewerI18n";
import { prepareKmarkModelViewers, resetKmarkModelViewerCamera } from "../adapters/browser/browserModelRenderer";

const root = document.querySelector<HTMLElement>("main.markdown-body")!;
for (const viewer of root.querySelectorAll<HTMLElement>(".kmark-model-viewer[data-kmark-model-display-src]")) {
  viewer.setAttribute("role", "group");
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "kmark-model-reset";
  reset.textContent = t("視点リセット");
  reset.addEventListener("click", () => resetKmarkModelViewerCamera(viewer));
  viewer.appendChild(reset);
}
prepareKmarkModelViewers(root, { persistCameraSnapshots: false, restoreCameraSnapshots: false });
