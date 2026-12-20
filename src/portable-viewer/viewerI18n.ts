import { dialogLabels } from "../i18n/dialogs";
import { infraLabels } from "../i18n/infra";

// Capture the exported language once. The reader can open a file: URL with
// storage disabled, and its preferences must never overwrite the author's.
const lang = document.documentElement.lang;
const column = lang === "en" ? 0 : lang === "zh-CN" ? 1 : lang === "ko" ? 2 : lang === "vi" ? 3 : null;
const labels: Readonly<Record<string, readonly [string, string, string, string]>> = {
  "ライト表示": ["Switch to light mode", "切换到浅色模式", "라이트 모드로 전환", "Chuyển sang chế độ sáng"],
  "ダーク表示": ["Switch to dark mode", "切换到深色模式", "다크 모드로 전환", "Chuyển sang chế độ tối"],
  "視点リセット": ["Reset view", "重置视角", "시점 초기화", "Đặt lại góc nhìn"],
  "素材を表示できません": ["Cannot display this asset.", "无法显示该素材。", "이 자료를 표시할 수 없습니다.", "Không thể hiển thị tài nguyên này."],
  "画像を表示できません": ["Cannot display the image.", "无法显示图像。", "이미지를 표시할 수 없습니다.", "Không thể hiển thị hình ảnh."],
  "動画を再生できません": ["Cannot play the video.", "无法播放视频。", "동영상을 재생할 수 없습니다.", "Không thể phát video."],
  "このブラウザでは動画形式またはコーデックに対応していません": [
    "This browser does not support the video format or codec.",
    "此浏览器不支持该视频格式或编解码器。",
    "이 브라우저는 동영상 형식 또는 코덱을 지원하지 않습니다.",
    "Trình duyệt này không hỗ trợ định dạng hoặc bộ giải mã video này.",
  ],
  // The five reader-facing messages from portable_export::staging.
  "図を生成できませんでした": dialogLabels["図を生成できませんでした"],
  "3Dモデルを準備できませんでした": dialogLabels["3Dモデルを準備できませんでした"],
  "添付ファイルを取得できませんでした": dialogLabels["添付ファイルを取得できませんでした"],
  "動画を取得できませんでした": dialogLabels["動画を取得できませんでした"],
  "画像を取得できませんでした": dialogLabels["画像を取得できませんでした"],
  // browserModelRenderer uses this adapter in the standalone viewer bundle.
  "3Dモデルを読み込めませんでした": infraLabels["3Dモデルを読み込めませんでした"],
  "3Dモデルを読み込み中": infraLabels["3Dモデルを読み込み中"],
  "WebGLを初期化できないため3Dモデルを表示できません": infraLabels["WebGLを初期化できないため3Dモデルを表示できません"],
  "説明": infraLabels["説明"],
  "対象": infraLabels["対象"],
};

export function t(message: string): string {
  if (column === null || !Object.prototype.hasOwnProperty.call(labels, message)) return message;
  return labels[message][column];
}
