import type { LocalText } from "./types";

/**
 * Editorial copy only. The schema owns spelling, titles in Japanese, value
 * domains, defaults, targets and effects. Each example value is raw kMark.
 */
export type ReferenceCopy = {
  readonly name: string;
  readonly description: string;
  readonly value: string;
  readonly result: Pick<LocalText, "ja" | "en">;
};

function item(name: string, description: string, value: string, ja: string, en: string): ReferenceCopy {
  return { name, description, value, result: { ja, en } };
}

function spacingSide(side: string, ja: string, en: string): Record<string, ReferenceCopy> {
  return {
    ["margin_" + side]: item(en + " margin", "Set the " + side + " margin. This overrides margin on this side only.", "8px",
      "枠の" + ja + "側に 8 px の外側余白が付く。", "The outside space at the " + side + " is 8 px."),
    ["padding_" + side]: item(en + " padding", "Set the " + side + " padding. This overrides padding on this side only.", "8px",
      "枠の" + ja + "側に 8 px の内側余白が付く。", "The inside space at the " + side + " is 8 px."),
  };
}

function innerPadding(direction: string, ja: string, en: string, position: string): Record<string, ReferenceCopy> {
  const fields: Record<string, ReferenceCopy> = {};
  const targets = [
    ["page_header", "ヘッダー", "Header"],
    ["page_footer", "フッター", "Footer"],
    ["table_cell", "セル", "Cell"],
  ];
  for (const [key, label, title] of targets) {
    if (key === "table_cell" && (direction === "x" || direction === "y")) continue;
    fields[key + "_padding_" + direction] = item(title + " " + en + " padding",
      "Set the space inside the " + title.toLowerCase() + " at the " + position + ".", "2mm",
      label + "の内側の" + ja + "に 2 mm の余白が付く。", "The " + title.toLowerCase() + " has 2 mm of padding at the " + position + ".");
  }
  if (direction !== "y") {
    const horizontal = ["x", "left", "right"].includes(direction);
    fields["mermaid_gantt_bar_padding_" + direction] = item("Gantt bar " + en + " padding",
      horizontal ? "Reserve space in pixels. A label that no longer fits moves outside the bar."
        : "Include this space in the automatic height of each task bar.", "6",
      "ガントバー内の" + ja + "に 6 px の余白を取る。", "The bar reserves 6 px at the " + position + " for its label.");
  }
  return fields;
}

function spacingAxis(axis: string, ja: string, en: string, edges: string, example: string): Record<string, ReferenceCopy> {
  return {
    ["margin_" + axis]: item(en + " margins", "Set the " + edges + " margins together.", "8px",
      "枠の" + ja + "に各 8 px の外側余白が付く。", "The " + edges + " margins are both 8 px."),
    ["padding_" + axis]: item(en + " padding", "Set the " + edges + " padding together.", "8px",
      "枠の内側の" + ja + "に各 8 px の余白が付く。", "The " + edges + " padding are both 8 px."),
    ["page_margin_" + axis]: item(en + " page margins", "Set the " + edges + " page margins together.", "15mm",
      "用紙の" + ja + "の余白が各 15 mm になる。", "The " + edges + " page margins are both 15 mm."),
    ["page_number_margin_" + axis]: item(en + " page number offset", "Set the distance from the " + edges + " edges for numbers placed there.", "10mm",
      "ページ番号が用紙の" + (axis === "x" ? "右" : "下") + "端から 10 mm の位置になる。", "The page number is 10 mm from the " + example + " edge."),
  };
}

export const referenceCopy: Readonly<Record<string, ReferenceCopy>> = {
  dummy_text: item("Sample text", "Repeat a built-in text sample up to the requested length.", "400", "表示言語で400文字の本文が表示される。", "A 400-character sample appears in the interface language."),
  dummy_text_lang: item("Sample text language", "Set the language independently of the interface language.", "en", "表示言語に関係なく英語で400文字表示される。", "The 400-character sample stays in English."),
  dummy_image: item("Sample image", "Insert the built-in lighthouse illustration.", "true", "海辺と灯台の画像が表示される。", "An illustration of the coast and lighthouse appears."),
  dummy_movie: item("Sample video", "Insert a silent clip of a sailboat.", "true", "ヨットが動く無音動画が表示される。", "The sailboat video can be played offline."),
  dummy_3d: item("Sample 3D model", "Insert a pair of gears.", "true", "歯車の3Dモデルを回転できる。", "You can rotate the model of two gears."),
  align: item("Horizontal alignment inside a block", "Align text, images or video horizontally within their block.", "right", "Sample が段落の右端に揃う。", "Sample lines up with the right edge of the paragraph."),
  valign: item("Vertical alignment inside a block", "Align text, images or video vertically. For media, stretch keeps the aspect ratio and centers the picture.", "center", "高さ 64 px の枠内で文字が上下中央に揃う。", "The text sits halfway down the 64 px box."),
  page_valign: item("Vertical placement on paper", "Position the block within the text area of the current sheet.", "bottom", "用紙表示で署名欄が本文領域の下端に置かれる。", "In paper view the signature sits at the bottom of the text area."),

  toc: item("Table of contents", "Insert a table of contents built from the headings that follow.", "true", "Overview と Details が目次に並ぶ。", "The contents list includes Overview and Details."),
  toc_depth: item("Last heading level in contents", "Limit the deepest heading level included in the contents.", "2", "レベル 1 と 2 が目次に並び、レベル 3 の Note は除外される。", "The contents include levels 1 and 2 and omit the level 3 heading Note."),
  toc_min_depth: item("First heading level in contents", "Set the shallowest heading level included in the contents.", "2", "目次はレベル 2 の Details から始まる。", "The contents start at Details, a level 2 heading."),
  toc_title: item("Contents title", "Set the title above the contents list.", '"Contents"', "目次の上に Contents と表示される。", "Contents appears above the list."),
  toc_ordered: item("Numbered contents", "Number entries at each level of the contents tree.", "true", "同じ深さの項目に 1、2 と順番に番号が付く。", "Sibling headings are numbered 1 and 2."),
  toc_links: item("Contents links", "Link each entry to its heading in the document.", "false", "目次の項目は文字だけになり、リンクを持たない。", "The entries appear as plain text without links."),
  heading_number: item("Heading numbering", "Generate numbers for headings in the current range.", "true", "Overview に 1.、Details に 1.1 が付く。", "Overview starts with 1. and Details starts with 1.1."),
  heading_number_from: item("First numbered heading level", "Choose the Markdown level at which numbering starts.", "2", "Overview はそのまま残り、Details から番号が始まる。", "Overview stays unnumbered and the sequence begins at Details."),
  heading_number_depth: item("Numbering depth", "Count how many heading levels receive numbers, including the first.", "2", "レベル 1 と 2 に番号が付き、Note には付かない。", "Levels 1 and 2 receive numbers. Note remains unnumbered."),
  heading_number_pattern: item("Heading number format", "Choose how to separate and display the parts of a heading number.", "hyphen", "Details の番号は 1-1 になる。", "The number on Details reads 1-1."),

  width: item("Width", "Set the block width. Use fit for content width, page_fit for space to the right edge of the text area, or page_fit_contain to preserve proportions.", "60%", "枠の幅が親領域の 60% になる。", "The box takes up 60% of its container."),
  height: item("Height", "Set the block height. Use fit for content height, page_fit for space to the bottom of the text area, or page_fit_contain to preserve proportions.", "64px", "Sample の枠の高さが 64 px になる。", "The box around Sample is 64 px high."),
  border_size: item("Border thickness", "Set the thickness of the line around a block.", "2px", "枠線の太さが 2 px になる。", "A 2 px line surrounds the block."),
  border_color: item("Border color", "Set the color of a block's border.", "#2563eb", "枠線が青になる。", "The border turns blue."),
  border_style: item("Border style", "Choose the line pattern or remove the border.", "dashed", "Sample が破線で囲まれる。", "A dashed line surrounds Sample."),
  radius: item("Corner radius", "Round the corners of a block.", "8px", "枠の四隅が半径 8 px の丸みを持つ。", "The box has rounded corners with an 8 px radius."),
  block_background: item("Block background", "Fill the background of an entire block or media frame.", "#e0f2fe", "文字の後ろから枠の端まで淡い青で塗られる。", "Pale blue fills the entire block behind the text."),
  opacity: item("Opacity", "Set the opacity of the block and its contents together.", "0.6", "枠と本文がともに不透明度 60% で表示される。", "Both the text and the border appear at 60% opacity."),
  rotate: item("Rotation", "Rotate a block by an angle. A bare number is measured in degrees.", "-5deg", "枠と文字が反時計回りに 5 度傾く。", "The block and its text tilt 5 degrees counterclockwise."),
  shadow: item("Shadow", "Add a preset shadow or specify the offsets, blur and color.", "md", "Sample の枠に中程度の影が付く。", "The box casts a medium shadow."),
  margin: item("Outer spacing", "Leave space outside a block's border.", "8px 16px", "枠の外側に上下 8 px、左右 16 px の余白が設定される。", "The block has 8 px outside the top and bottom and 16 px at each side."),
  padding: item("Inner spacing", "Leave space between a block's content and its border.", "8px 16px", "枠の内側に上下 8 px、左右 16 px の余白が付く。", "The content sits 8 px from the top and bottom and 16 px from either side."),

  ...spacingSide("top", "上", "Top"),
  ...spacingSide("right", "右", "Right"),
  ...spacingSide("bottom", "下", "Bottom"),
  ...spacingSide("left", "左", "Left"),
  ...spacingAxis("x", "左右", "Horizontal", "left and right", "right"),
  ...spacingAxis("y", "上下", "Vertical", "top and bottom", "bottom"),
  ...innerPadding("top", "上", "top", "top"),
  ...innerPadding("right", "右", "right", "right"),
  ...innerPadding("bottom", "下", "bottom", "bottom"),
  ...innerPadding("left", "左", "left", "left"),
  ...innerPadding("x", "左右", "horizontal", "left and right"),
  ...innerPadding("y", "上下", "vertical", "top and bottom"),

  video_autoplay: item("Autoplay", "Request playback when the video loads.", "true", "ブラウザが許可すれば、動画を消音状態で自動再生する。", "The muted clip starts automatically when the browser allows it."),
  video_muted: item("Mute on start", "Start playback with sound muted.", "true", "動画の再生開始時は音が出ない。", "The clip starts with sound muted."),
  video_loop: item("Loop video", "Repeat playback when the video reaches the end.", "true", "動画が最後まで進むと先頭から再生される。", "The clip starts again each time it reaches the end."),
  video_poster: item("Video poster", "Supply a still image to show before playback.", "./poster.png", "再生前に poster.png が表示される。", "The player shows poster.png before playback."),
  video_poster_time: item("Poster frame time", "Pick a frame from the video to use before playback.", "5s", "動画の 5 秒地点のフレームがプレビュー画像になる。", "The frame at five seconds becomes the poster."),

  "3d_view": item("Starting view", "Choose the direction from which to view a model.", "front", "モデルが正面から表示される。", "The viewer opens on the front of the model."),
  "3d_projection": item("Projection", "Choose perspective or orthographic projection.", "orthographic", "奥行きによる見かけの大きさの変化がなくなる。", "Parallel edges stay parallel and distant parts keep their scale."),
  "3d_fov": item("Field of view", "Set the perspective camera's field of view in degrees.", "35", "透視投影の視野角が 35 度になる。", "The perspective camera uses a 35-degree field of view."),
  "3d_camera_yaw": item("Camera yaw", "Set the horizontal angle around the model in degrees.", "45", "カメラの水平角が 45 度になる。", "The camera's horizontal angle is 45 degrees."),
  "3d_camera_pitch": item("Camera pitch", "Set the camera's vertical viewing angle in degrees.", "25", "カメラの上下角が 25 度になる。", "The camera's vertical angle is 25 degrees."),
  "3d_camera_distance": item("Camera distance", "Set the distance of the camera from the model center.", "3", "モデル中心からのカメラ距離が 3 に設定される。", "The camera distance from the model center is set to 3."),
  "3d_camera_position": item("Camera position", "Set the camera position directly with three coordinates.", "1,2,3", "座標 (1, 2, 3) にカメラが置かれる。", "The camera is placed at (1, 2, 3)."),
  "3d_camera_target": item("Camera target", "Set the point the camera looks toward.", "0,1,0", "カメラの注視点が (0, 1, 0) になる。", "The camera looks toward (0, 1, 0)."),
  "3d_camera_zoom": item("Camera magnification", "Set the camera's initial zoom factor.", "1.5", "初期倍率が 1.5 倍になる。", "The viewer opens at 1.5× magnification."),
  "3d_light_preset": item("Lighting preset", "Select a lighting arrangement for the model.", "studio", "スタジオ照明でモデルを表示する。", "The model appears under studio lighting."),
  "3d_controls": item("Viewer controls", "Enable or disable interactive navigation in the viewer.", "false", "マウスやタッチによる視点操作が無効になる。", "Mouse and touch navigation are disabled."),
  "3d_rotate": item("Interactive rotation", "Allow the viewer to orbit the model.", "false", "ドラッグで視点を回転できなくなる。", "Dragging cannot orbit the model."),
  "3d_zoom": item("Interactive zoom", "Allow the viewer to zoom in or out.", "false", "ホイールやピンチで倍率を変更できなくなる。", "Wheel and pinch gestures cannot change the zoom."),
  "3d_pan": item("Interactive panning", "Allow the viewer to shift the view sideways or vertically.", "false", "視点の平行移動が無効になる。", "Panning is disabled."),
  "3d_auto_rotate_speed": item("Orbit speed", "Adjust how fast the camera orbits the model.", "1.5", "カメラが速度設定 1.5 でモデルの周りを回る。", "The camera orbits the model at a speed setting of 1.5."),
  "3d_grid": item("Reference grid", "Show or hide the model viewer's grid.", "true", "モデルと一緒にグリッドが表示される。", "A reference grid appears with the model."),
  "3d_axes": item("Coordinate axes", "Show the coordinate axes in the model viewer.", "true", "モデルの向きを示す座標軸が表示される。", "The viewer shows the axes for checking orientation."),
  "3d_auto_rotate": item("Automatic camera orbit", "Move the camera around the model automatically.", "true", "モデルの周りをカメラが自動で回る。", "The camera moves around the model automatically."),
  "3d_turn_table": item("Turntable rotation", "Rotate the model itself around a selected axis.", "true", "モデル本体が既定の Z 軸を中心に回る。", "The model spins around the default Z axis."),
  "3d_turn_table_speed": item("Turntable speed", "Set how fast the model spins.", "1", "モデル本体の回転速度が 1 に設定される。", "The model spins at a speed setting of 1."),
  "3d_turn_table_axis": item("Turntable axis", "Choose the spin axis and direction for the model.", "y", "モデル本体が Y 軸を中心に回る。", "The model spins around the Y axis."),
  "3d_background": item("Viewer background", "Set the background of the 3D viewing area.", "#f5f5f5", "3D 表示領域が明るい灰色になる。", "The viewer has a light gray background."),
  "3d_loading": item("Loading policy", "Choose when the model begins loading.", "eager", "モデルの読み込みを表示領域への進入まで待たずに開始する。", "Loading starts before the viewer scrolls into view."),
  "3d_convert": item("GLB conversion", "Choose automatic conversion, disable it or request a fresh GLB.", "never", "この OBJ を自動で GLB に変換しない。", "Automatic GLB conversion is skipped for this OBJ."),
  "3d_convert_force": item("Force reconversion", "Rebuild the GLB even when a cached conversion exists.", "true", "元の OBJ から GLB を作り直す。", "The converter rebuilds the GLB from the OBJ."),
  "3d_convert_scale": item("Conversion scale", "Scale geometry when importing an OBJ or STL file.", "0.01", "変換時の寸法が元の 1/100 になる。", "The converted geometry is one hundredth of its original size."),
  "3d_convert_up": item("Source up axis", "Declare which direction points up in the source model.", "y", "入力データの Y 軸を上方向として変換する。", "The importer treats positive Y as up."),
  "3d_convert_center": item("Center during conversion", "Choose whether to center geometry during import.", "false", "変換時の中心位置補正を省く。", "The converter skips the centering step."),

  color: item("Text color", "Set the foreground color of text.", "#2563eb", "Sample の文字が青になる。", "Sample appears in blue."),
  text_background: item("Text highlight", "Fill the area directly behind the selected characters.", "#fef08a", "Sample の文字の後ろだけが黄色になる。", "Only the characters in Sample have a yellow highlight."),
  font_size: item("Font size", "Set the size of text in a run or block.", "18pt", "Sample が 18 pt で表示される。", "Sample appears at 18 pt."),
  font_weight: item("Font weight", "Adjust stroke weight or override Markdown bold with normal.", "bold", "Sample が太字になる。", "Sample appears in bold."),
  font_family: item("Font family", "Request a font installed on the reading device.", '"Yu Gothic"', "端末に游ゴシックがあれば Sample に適用される。", "Sample uses Yu Gothic when the font is installed."),
  font_style: item("Font style", "Use upright, italic or oblique text.", "italic", "Sample が斜体になる。", "Sample appears in italics."),
  underline: item("Underline", "Add or suppress an underline on a text run.", "false", "段落の下線が Sample の部分だけ途切れる。", "Only Sample loses the underline applied to the paragraph."),
  strike: item("Strikethrough", "Draw or suppress a line through the text.", "true", "Sample に取り消し線が付く。", "A line runs through Sample."),
  ruby: item("Ruby annotation", "Place a reading above the annotated characters.", '"きばん"', "基板の上に「きばん」と表示される。", "The reading きばん appears above 基板."),
  letter_spacing: item("Letter spacing", "Set extra space between characters.", "0.12em", "Sample の文字間隔が 0.12 em 広がる。", "The letters in Sample gain 0.12 em of extra space."),
  line_height: item("Line height", "Set the space occupied by each line of text.", "1.6", "各行の高さが文字サイズの 1.6 倍になる。", "Each line is 1.6 times the font size."),

  table_cell_padding: item("Cell padding", "Set vertical and horizontal padding for every cell in a table.", "1mm 2mm", "各セルに上下 1 mm、左右 2 mm の余白が付く。", "Each cell has 1 mm of vertical and 2 mm of horizontal padding."),
  table_cell_padding_x: item("Horizontal cell padding", "Set the space on the left and right of each cell's content.", "2mm", "各セルの左右に 2 mm の余白が付く。", "Each cell gains 2 mm of padding on each side."),
  table_cell_padding_y: item("Vertical cell padding", "Set the space above and below each cell's content.", "1mm", "各セルの上下に 1 mm の余白が付く。", "Each cell gains 1 mm above and below its content."),
  table_fit: item("Table fitting", "Use auto to fit an overflowing table, shrink to start with compact cells, or off to keep the original sizes.", "shrink", "セルの余白を詰め、幅を超える場合は文字も縮小する。", "The table uses compact padding and reduces text size if it still overflows."),
  table_layout: item("Column sizing", "Choose whether content or a fixed layout determines column widths.", "fixed", "列幅を固定レイアウトで計算し、長い文字列による幅の変化を抑える。", "Fixed column sizing keeps long entries from changing the column widths."),

  layout: item("Layout direction", "Arrange the blocks of a scope in a row or a column.", "row", "A と B が横に並ぶ。", "A and B appear side by side."),
  layout_align: item("Horizontal block placement", "Place the whole block horizontally in its ratio slot. An individual setting overrides the opening line.", "right", "A と B がそれぞれの分割領域の右端に並ぶ。", "A and B sit at the right edge of their respective slots."),
  layout_valign: item("Vertical block placement", "Place the whole block vertically in its ratio slot. Use valign for the content inside it.", "center", "A と B がそれぞれの分割領域の上下中央に並ぶ。", "A and B are vertically centered in their respective slots."),
  ratio: item("Split proportions", "Set table column widths, widths in a row or heights in a column using weights and fixed lengths.", "1:2", "幅を1対2に分け、B の枠が A の2倍になる。", "B gets twice as much width as A."),
  gap: item("Gap between blocks", "Set the distance between children of the layout.", "12px", "A と B の間に 12 px の間隔が空く。", "A 12 px gap separates A and B."),
  wrap: item("Wrap a row", "Allow a row to continue on the next line when the items do not fit.", "true", "横幅が足りないと B が次の行に移る。", "B moves to the next line when the row runs out of space."),

  page_size: item("Paper size", "Choose a paper standard, aspect ratio or custom dimensions.", "A5", "用紙が縦向きの A5（148 × 210 mm）になる。", "The paper is portrait A5, 148 × 210 mm."),
  page_direction: item("Paper orientation", "Choose portrait or landscape orientation.", "horizontal", "A4 用紙が横向き（297 × 210 mm）になる。", "The A4 sheet is landscape, 297 × 210 mm."),
  page_width: item("Paper width", "Specify the width of a custom sheet.", "160mm", "用紙の寸法が幅 160 mm、高さ 220 mm になる。", "The custom sheet is 160 mm wide and 220 mm high."),
  page_height: item("Paper height", "Specify the height of a custom sheet.", "220mm", "用紙の寸法が幅 160 mm、高さ 220 mm になる。", "The custom sheet is 160 mm wide and 220 mm high."),
  page_font_size: item("Body font size", "Set the base size of body text in paper view.", "12pt", "用紙上の本文の基準サイズが 12 pt になる。", "The base size of body text on paper is 12 pt."),
  page_font_family: item("Body font family", "Select the base font for body text on paper.", '"Yu Gothic"', "游ゴシックがある環境では用紙上の本文に適用される。", "Body text uses Yu Gothic when the font is installed."),
  page_heading_font_family: item("Heading font family", "Choose a separate typeface for headings on paper.", '"Noto Serif JP"', "Noto Serif JP がある環境では見出しに適用される。", "Headings use Noto Serif JP when the font is installed."),
  page_margin: item("Paper margins", "Set all four margins together. Individual sides can override this value.", "15mm", "用紙の四辺に 15 mm の余白が付く。", "All four margins measure 15 mm."),
  page_margin_top: item("Top margin", "Set the gap between the top edge and the body area.", "20mm", "本文領域の上端が用紙の上から 20 mm の位置になる。", "The body area starts 20 mm below the top edge."),
  page_margin_bottom: item("Bottom margin", "Set the gap between the bottom edge and the body area.", "20mm", "本文領域の下端が用紙の下から 20 mm の位置になる。", "The body area ends 20 mm above the bottom edge."),
  page_margin_left: item("Left margin", "Set the gap between the left edge and the body area.", "24mm", "用紙の左に 24 mm の綴じ代を取れる。", "A 24 mm left margin leaves room for binding."),
  page_margin_right: item("Right margin", "Set the gap between the right edge and the body area.", "20mm", "本文領域の右端が用紙の右から 20 mm の位置になる。", "The body area ends 20 mm from the right edge."),
  ...pageRegion("header", "ヘッダー"),
  ...pageRegion("footer", "フッター"),
  page_number: item("Page number position", "Choose a position or use show, hide or none to control page numbering.", "bottom-center", "用紙下部の中央にページ番号が表示される。", "The page number appears at the bottom center of the sheet."),
  page_number_format: item("Page number format", "Combine the current number and total page count with literal text.", '"{page} / {total}"', "2 ページの文書で 1 / 2、2 / 2 と表示される。", "A two-page document shows 1 / 2 and 2 / 2."),
  page_number_start: item("Starting page number", "Choose the first number when a numbering sequence begins.", "5", "ページ番号が 5、6 と続く。", "The two pages are numbered 5 and 6."),
  page_number_reset: item("Restart page numbering", "Start a new numbering sequence at this boundary.", "true", "第 2 区間の先頭でページ番号が 1 に戻る。", "The first page of the second section restarts at 1."),
  page_number_count: item("Count a page", "Include or exclude a sheet when advancing the page counter.", "false", "表紙を数えず、次のページから 1 と表示する。", "The cover is excluded from the count, so the next page starts at 1."),
  page_number_visible: item("Page number visibility", "Hide or show a page number without changing its position.", "false", "表紙の番号を隠し、次のページには 2 と表示する。", "The number is hidden on the cover. The following page shows 2."),
  page_number_style: item("Page numeral style", "Choose decimal numbers, Roman numerals or alphabetic labels.", "lower-roman", "ページ番号が i、ii と続く。", "Page numbers appear as i and ii."),
  page_number_font_size: item("Page number size", "Set the text size of page numbers.", "12pt", "ページ番号が 12 pt で表示される。", "Page numbers appear at 12 pt."),
  page_number_color: item("Page number color", "Set the text color of page numbers.", "#2563eb", "ページ番号が青になる。", "Page numbers appear in blue."),
  page_number_margin_top: item("Page number top offset", "Position a top page number relative to the upper edge.", "10mm", "上側のページ番号が用紙上端から 10 mm の位置になる。", "The number sits 10 mm from the top edge."),
  page_number_margin_bottom: item("Page number bottom offset", "Position a bottom page number relative to the lower edge.", "10mm", "下側のページ番号が用紙下端から 10 mm の位置になる。", "The number sits 10 mm from the bottom edge."),
  page_number_margin_left: item("Page number left offset", "Position a left page number relative to the left edge.", "15mm", "左下のページ番号が用紙左端から 15 mm の位置になる。", "The bottom-left number sits 15 mm from the left edge."),
  page_number_margin_right: item("Page number right offset", "Position a right page number relative to the right edge.", "15mm", "右下のページ番号が用紙右端から 15 mm の位置になる。", "The bottom-right number sits 15 mm from the right edge."),

  mermaid_font_size: item("Diagram font size", "Set the base font size for the Mermaid diagram.", "14px", "図の基準文字サイズが 14 px になる。", "The diagram uses a 14 px base font."),
  mermaid_gantt_font_size: item("Gantt task labels", "Set the size of task labels and axis labels on a Gantt chart.", "14px", "タスク名と軸ラベルが 14 px になる。", "Task and axis labels use a 14 px font."),
  mermaid_gantt_section_font_size: item("Gantt section labels", "Set the size of section names in a Gantt chart.", "16px", "区分名 Plan が 16 px になる。", "The Plan section label uses a 16 px font."),
  mermaid_gantt_auto_bar_size: item("Automatic bar sizing", "Calculate the height and spacing of Gantt bars from the font size.", "true", "文字サイズに合わせてバーの高さと間隔が決まる。", "Bar height and spacing follow the font size."),
  mermaid_gantt_bar_height: item("Gantt bar height", "Set the height of each task bar in pixels, or allow automatic sizing.", "36", "タスクのバーの高さが 36 px になる。", "Each task bar is 36 px high."),
  mermaid_gantt_bar_gap: item("Gap between Gantt bars", "Set the gap between task bars in pixels, or use automatic spacing.", "8", "隣り合うバーの間隔が 8 px になる。", "Adjacent bars are 8 px apart."),
  mermaid_gantt_text_line_height: item("Gantt label line height", "Scale the line height used to size bars for their labels.", "1.4", "文字サイズの 1.4 倍を行高としてバーの高さを計算する。", "Automatic sizing uses a line height of 1.4 times the font size."),
  mermaid_gantt_bar_padding_y: item("Gantt bar vertical padding", "Reserve room above and below a task label when sizing its bar.", "6", "バーの高さを計算するとき文字の上下に各 6 px を確保する。", "Bar sizing allows 6 px above and below each label."),
  mermaid_gantt_min_bar_height: item("Minimum Gantt bar height", "Set a lower bound for automatic bar height in pixels.", "28", "自動計算したバーの高さが 28 px を下回らなくなる。", "Automatically sized bars are at least 28 px high."),
  mermaid_gantt_max_bar_height: item("Maximum Gantt bar height", "Set an upper bound for automatic bar height in pixels.", "48", "自動計算したバーの高さを 48 px までに抑える。", "Automatically sized bars are capped at 48 px."),
  mermaid_theme: item("Mermaid theme", "Choose a diagram preset by name.", "kmark_clean", "図に kmark_clean の配色と書式が適用される。", "The diagram uses the kmark_clean preset."),
  mermaid_background: item("Diagram background", "Choose the background color inside the Mermaid frame.", "paper", "図の背景が用紙の色に揃う。", "The diagram background matches the paper color."),
  mermaid_init_merge: item("Mermaid initialization order", "Resolve conflicts between the diagram's init options and kMark settings.", "kmark-first", "図内の設定と競合した場合、kMark 側の文字サイズが優先される。", "The kMark font size wins when the diagram's init settings conflict."),

  define: item("Define a style", "Save a set of formatting options under a name for later use in the same document.", "accent", "accent を定義し、後続の Sample に青い太字を適用する。", "The definition creates accent and the following use applies blue bold text to Sample."),
  use: item("Apply a named style", "Apply an earlier style definition and override individual fields where needed.", "accent", "accent の太字を引き継ぎ、文字色だけ赤に変える。", "Sample retains bold from accent and overrides the text color with red."),
};

function pageRegion(region: "header" | "footer", ja: string): Record<string, ReferenceCopy> {
  const key = "page_" + region;
  const title = region === "header" ? "Header" : "Footer";
  const edge = region === "header" ? "top" : "bottom";
  const side = region === "header" ? "上" : "下";
  return {
    [key]: item(title, "Show or hide the page " + region + ".", "true", ja + "に Report が表示される。", "Report appears in the " + region + "."),
    [key + "_left"]: item(title + " left", "Set the text at the left of the " + region + ".", '"Report"', ja + "の左に Report が入る。", "Report appears on the left of the " + region + "."),
    [key + "_center"]: item(title + " center", "Set the text in the middle of the " + region + ".", '"Draft"', ja + "の中央に Draft が入る。", "Draft appears at the center of the " + region + "."),
    [key + "_right"]: item(title + " right", "Set the text at the right of the " + region + ".", '"Review"', ja + "の右に Review が入る。", "Review appears on the right of the " + region + "."),
    [key + "_opacity"]: item(title + " opacity", "Control how opaque the " + region + " appears.", "0.6", ja + "の不透明度が 60% になる。", "The " + region + " appears at 60% opacity."),
    [key + "_offset"]: item(title + " offset", "Position the " + region + " relative to the " + edge + " edge.", "6mm", ja + "が用紙" + side + "端から 6 mm の位置になる。", "The " + region + " sits 6 mm from the " + edge + " edge."),
    [key + "_border_size"]: item(title + " border thickness", "Set the thickness of the " + region + " rule.", "1px", ja + "の罫線が 1 px になる。", "The " + region + " rule is 1 px thick."),
    [key + "_border_color"]: item(title + " border color", "Set the color of the " + region + " rule.", "#2563eb", ja + "の罫線が青になる。", "The " + region + " rule appears in blue."),
    [key + "_border_style"]: item(title + " border style", "Choose a line pattern for the " + region + " rule.", "dashed", ja + "に破線の罫線が付く。", "A dashed line separates the " + region + " from the body."),
    [key + "_font_size"]: item(title + " font size", "Set the size of " + region + " text.", "9pt", ja + "が 9 pt で表示される。", "The " + region + " uses 9 pt text."),
    [key + "_font_family"]: item(title + " font family", "Choose a typeface for the " + region + ".", '"Yu Gothic"', "游ゴシックがあれば" + ja + "に適用される。", "The " + region + " uses Yu Gothic when it is installed."),
    [key + "_font_color"]: item(title + " text color", "Set the color of " + region + " text.", "#334155", ja + "の文字が濃い灰色になる。", "The " + region + " uses dark gray text."),
    [key + "_padding"]: item(title + " padding", "Set the space inside the " + region + ".", "1mm 2mm", ja + "の内側に上下 1 mm、左右 2 mm の余白が付く。", "The " + region + " has 1 mm of vertical and 2 mm of horizontal padding."),
  };
}
