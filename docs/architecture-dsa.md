# Conclusion

- `Architecture Core`: `domain -> application -> adapters/ui` 単方向 固定
- `Tauri Adapter`: `frontend intent` 最小化 `Rust command` 外周化
- `Verification`: import cycle 検査 境界検査 追加

# Architecture Core

- `domain`
  - 純粋型 純粋関数 限定
  - `src/domain/*`
- `application`
  - UseCase State遷移 Port 定義
  - `src/application/editorSession/*`
  - `EditorSessionController` : draft復元 保存 印刷 外部document受理 orchestration
  - `editorSessionReducer` : 正準 state transition
  - `src/application/previewPreferences/*`
  - `src/application/editorPreferences/*`
  - `src/application/appTheme/*`
  - `src/application/appShell/*`
  - `src/application/desktopWorkspaceSplit/*`
  - `DesktopWorkspaceSplitController` はプレビューの希望幅と実際の表示幅を区別し、セパレータの移動範囲を計算する
  - Rust `DesktopLayoutPreferences` が `desktopPreviewWidthPx` を CSS ピクセル単位で検証する。幅が未保存なら最初のデスクトップ分割表示で旧 `desktopSplitRatio`（編集欄 20～80%、既定 50%）から一度だけ換算する
  - セパレータ操作時だけ幅を保存し、新しいウィンドウの初期値にする。開いている各ウィンドウは独立し、プレビュー非表示やモバイルへの切替でも希望幅を維持する
  - 通常のリサイズでは編集欄のみ伸縮。編集欄の下限 180 px に達したらプレビューを一時縮小し、両欄とセパレータの合計 368 px 未満では横スクロールする
  - `AppShellController` : document theme同期
  - `src-tauri/src/usecase/app_exit_coordinator.rs`
  - `AppExitCoordinator` : editor Window保存確認を決定順で逐次処理 `begin -> complete | cancel -> exit`
  - `EditorState` : `fileName/filePath/isDirty/lastSavedAt/errorMessage` のみ
  - 本文 : React Stateへ格納禁止
  - document path変更 : Rust `EditorStateAction` Reducer経由のみ
- `ui`
  - 描画 入力受付 最小UI状態
  - `src/ui/hooks/useMarkdownEditor.ts`
  - `application` controller 呼出 専念

# Editor Document Session

## State所有権

- CodeMirror `EditorView` : speculative working copy 選択 IME Undo履歴
- Rust `EditorDocument` : authoritative document `Rope/revision/lineEnding/dirty/retry ledger`
- Web : Main WASM `EditorDocument` がauthoritative Worker WASMがPreview mirror
- React : document metadataとlifecycle bindingのみ 本文の通常更新禁止

## Mutation Contract

- `EditorTransaction` : `beforeLengthUtf16 + changes[]`
- `EditorMutationBatch` : `clientId + batchId + expectedRevision + transactions[]`
- CodeMirror `ChangeSet` -> 独自DTO変換 CodeMirror型のCore/IPC流入禁止
- 座標 : UTF-16 code unit
- `fromUtf16/toUtf16` : Ropey変換後の往復一致を必須化 surrogate pair中間を拒否
- Transaction内change : 変更前座標 昇順 非重複
- Batch : 全Transaction成功時のみcommit `revision += 1`
- Batch失敗 : text/revision/dirty不変
- retry : 同一`clientId/batchId/payload`のみcached ACK返却
- stale : `expectedRevision != currentRevision`を拒否

## LF正準化

- 読込 : `CRLF | CR -> LF`
- Session内部 : LFのみ
- metadata : `lineEnding = lf | crlf`
- mutation insert : `\r`拒否
- 保存 : metadataが`crlf`の場合のみ `LF -> CRLF`
- CodeMirror/Rust : 同一UTF-16 offset体系

## Mutation Queue / Barrier

- Frontend Queue : single-flight pending TransactionをBatch化
- ACK前 : 次Batch送信禁止
- Draft Preview lifecycle操作 : `MutationQueue.flush() -> Rust operation`
- 公開操作 : open/save/saveAs/print/reset/close/staged operationからQueueを迂回禁止
- Draft flush : `sessionId + expectedRevision`でRust canonical snapshotを永続化
- `flush_editor_draft` : Frontend mutation flushとは別責務

## Undo / Resync

- 通常外部更新 : `Transaction.remote + addToHistory(false)` 既存historyをmapして維持
- open/switch/bootstrap/fatal desync : `EditorState.create`による再生成 history破棄
- fatal desync : speculative snapshotをDraft保存 -> authoritative Full Snapshot取得 -> State再生成
- Full Snapshot : lifecycle/recovery境界限定

## Preview / Draft / Analysis

- Preview : Mutation Queue flush後 `sessionId/revision`でrender
- Tauri Preview : Rust canonical Sessionを直接render 本文IPC禁止
- Web Preview : Worker mirrorへ同一Mutation DTO適用 Full Snapshotはbootstrap/recoveryのみ
- Draft : debounce + Queue flush + `expectedRevision`検査 latest-wins
- Analysis decoration : debounce + request世代検査 latest-wins 同期`docChanged`全文変換禁止

## プレゼンテーションの状態遷移

- `kmark-core` の `PresentationSession` が表示中の物理ページ、原稿行との対応、投影状態、カウンターを管理する。時刻はセッション内で共通の単調増加時計からミリ秒で渡す。
- ページの起点は用紙の実測で確定した先頭の原稿行。原稿変更で起点を補正し、新しいページ一覧の到着時に表示位置を再決定する。1ブロックが複数枚に分かれる場合は同じ起点内の順番を保つ。起点不明時は旧位置を新しい枚数内に収める。
- 文書の `revision` とページの再計測ごとに進む `generation` を区別する。古い計測結果は破棄する。明示改ページ区間、印刷用ページ番号、編集カーソルで投影位置を上書きしない。
- 投影開始後に手動で選択ページが初めて変わると計測を開始し、投影終了で一時停止する。再計測によるページ移動では開始しない。カウントダウンはゼロで停止する。
- 拡大を確定する時点で用紙の世代、表示位置、選択形状と範囲を検証する。選択範囲は用紙左上を原点とする相対座標で保持する。解除までは手元と投影先のどちらからも手動のページ変更を受け付けない。再計測による本文位置の追跡は継続する。
- コメントは Rust が原稿と物理ページ上の本文ブロックの行範囲から抽出、割り当てする。独立コメントは次の本文、行内コメントは同じ段落の先頭ページ、区間末尾は直前の最終ページに対応する。同じ段落が複数ページに分かれても表示は1回だけとする。
- `presenter_dock` が分割方向、比率、タブ順、選択と非表示を検証する。各パネルは配置内に1回だけ現れ、少なくとも1つを表示する。ドラッグ中の候補と画面寸法による一時的な制約は描画側に限定する。

# Tauri Adapter

- `frontend adapters`
  - `src/adapters/browser/*`
  - `BrowserMarkdownDocumentGateway` : picker Tauri path download fallback 吸収
  - `BrowserDraftStore` : localStorage adapter
  - `BrowserMarkdownRenderer` : async preview rendering adapter
  - `WasmEditorDocumentGateway` : Web canonical Session + Preview Worker mirror
  - `BrowserDocumentThemeGateway` : documentElement dataset/style 同期
  - `BrowserMarkdownDocumentPrinter` : print adapter
  - `src/contracts/generated/*` : Rust公開Contractから生成した境界DTO
- `backend adapters`
  - `src-tauri/src/commands/*`
  - IPC DTO Result Error string 公開
  - `render_markdown_preview` : Rust render command
  - `apply_editor_mutation_batch` : atomic Mutation適用
  - `mark_editor_session_saved` : dirty解除と保存metadata更新
  - `render_editor_session_preview` : canonical revision指定render
  - `flush_editor_draft` : canonical revision指定Draft永続化
  - Window close : `destroy` 固定 Tray resident ProcessとWebView lifecycleを分離
  - Tray Quit : editor Windowを再表示せず `AppExitCoordinator` 経由で全Window確認 Dirty Windowのみ表示
  - startup : static hidden Window禁止 通常起動またはTray intent時のみWindow生成
  - UseCase Domain direct UI露出 禁止

## 発表者と投影先のウィンドウ

- 編集ウィンドウと文書セッションを紐付け、手元のプレゼンター画面から投影用のサブウィンドウを新規に開く。通常のサブウィンドウの表示元選択やフォーカス移動から独立させる。
- デスクトップ版では Rust が呼出元のウィンドウと WebView を検証し、セッションに属する宛先だけにイベントを送る。投影先の選択、全画面化、終了時の子 WebView 解放は Tauri が担う。
- ブラウザ版ではプレゼンター画面が同じ Rust の状態遷移を WebAssembly (WASM) で実行する。セッションごとに編集窓と手元、手元と投影先の2系統に `BroadcastChannel` を分け、宛先の役割を照合する。投影先への移動と全画面化は利用者が投影窓で行う。
- `PresenterMediaPayload` はページ世代、物理ページ位置、種類ごとの出現順、送信順と動画・3D・レーザーの操作状態を運ぶ。デスクトップ版は投影先の `Channel` に送り、送信待ちの同じメディアの状態は最新値で置き換える。投影中の動画音声は観客用に限定する。外部リンクは同じ URL の開閉を連動させ、リンク先の入力やスクロールは各窓で処理する。
- 手元のポインター入力は表示中の用紙を基準に正規化する。選択中の枠と解除案内は手元で描画し、確定範囲、形状、表示設定を両窓で共有する。各窓の表示領域に合わせて選択中心を中央へ移し、用紙外は黒で埋める。用紙の変形と暗幕の描画中も動画と3Dの要素は維持する。レーザーは拡大率の影響を受けない画面上の直径で描画し、座標が空なら消す。

# IPC Contract

- Source of Truth : `crates/kmark-contract/src/lib.rs`
- 生成 : `pnpm generate:contracts`
- drift検査 : `pnpm check:contracts`
- 配置 : `src/contracts/generated/*`
- Domain/Application : generated DTO参照禁止
- Adapter/Infra/WASM : generated DTOへ明示写像

# Render Path

- `Editor`
  - `CodeMirror Transaction` -> `EditorMutationQueue` -> authoritative Session
  - `BrowserMarkdownRenderer`
  - `Tauri invoke render_editor_session_preview(sessionId, revision)`
  - `Rust usecase render_markdown_preview`
  - `RenderedPreviewPayload` active mode union
  - `standard -> html` | `a4 -> pages`
  - 編集画面のプレビューは表示中のモードの HTML だけを保持する
- `Presenter`
  - `EditorPresenterSource` は購読中のみ発表用の用紙描画を要求する。編集画面が通常表示または非表示でも用紙を計測し、編集画面の設定は維持する
  - 変更バッチの確定後に原稿行の移動量を送り、用紙の実測後に `PresenterMessagePayload` の `deck` で基準世代、変更ページ、ページ別コメントをプレゼンター画面へ送る。コメントだけの更新も反映する
  - 編集窓と手元の間だけで `deck` を転送し、共通の `PresenterSheetPayload` にはコメントを含めない。観客用の `slide` には選択中の1枚と描画情報だけを渡す。投影窓での再改ページを避け、一覧、カウンター、原稿本文は含めない
  - 拡大の確定・解除は `highlight` で伝える。投影窓を再作成した場合は `slide` から現在の拡大状態を復元する
- `Web fallback`
  - Main WASM Session -> Mutation DTO -> Worker mirror -> WASM render
  - Full Snapshot transfer : bootstrap/fatal recovery限定

# State Persistence

- `presenter-preferences.json` はパネル配置、一覧形式、サムネイルの大きさ、表示倍率の合わせ方、計測モードと設定時間、ハイライト、レーザー、マウスボタンの設定を次の窓の初期値として保存する。更新した項目だけを反映し、開いている別の窓へ配信しない。投影状態、ページ位置、経過時間、拡大範囲、レーザー座標、点灯状態、メディア操作はセッション内に限定する。
- 旧3パネル配置は分割比、タブ、非表示状態を維持し、コメントを非表示で追加する。新規作成時と配置の初期化時は、横方向が一覧17%、中央65%、カウンター18%、中央の縦方向が現在スライド75%、コメント25%の4パネル構成を使う。
- Envelope : `{ schemaVersion, revision, payload }`
- Slot : `<aggregate>.slot-0.json` / `<aggregate>.slot-1.json`
- 読込 : 有効な最大revision採用
- 保存 : 非active/最古Slotへ書込 -> flush/sync -> read-back検証
- 排他 : Desktop `fs2` lock | Browser `Web Locks API`
- 旧形式 : bare JSONをrevision 1へ移行 旧file保持
- 破損 : `.corrupt-{epoch}` 隔離 最大3世代 UI通知
- 将来Schema : 書換禁止 Desktop起動停止 | Browser fatal画面

# Dependency Rules

- `domain` -> `domain` のみ
- `application` -> `domain | application` のみ
- `ui/hooks/useMarkdownEditor.ts` -> `application | adapters | domain` のみ
- `ui/hooks/usePreviewPreferences.ts` -> `application | adapters | domain` のみ
- `ui/hooks/useEditorPreferences.ts` -> `application | adapters | domain` のみ
- `ui/hooks/useAppTheme.ts` -> `application | adapters | domain` のみ
- `ui/hooks/useDesktopWorkspaceSplit.ts` -> `application | adapters | domain` のみ
- `src/App.tsx` -> `application | adapters | domain | ui` のみ
- `infra` 直参照 `ui` へ再導入 禁止
- import cycle 発生時 `pnpm run check:cycles` fail

# Verification

- ASCII 日本語 emoji combining character surrogate pair multi-cursor fixture
- CRLF読込 LF内部表現 CRLF保存 fixture
- Batch途中失敗 rollback revision/dirty不変 fixture
- 同一Batch retry冪等性 stale/順序違反 fixture
- 通常remote update history維持 bootstrap/fatal resync history破棄
- Preview Worker revision一致 Draft expectedRevision一致
- 通常`docChanged`経路の全文`toString()`禁止
- 1MB/5MB : Mutation payload量 ACK latency Preview latencyを継続測定
- `pnpm run check:cycles`
- `pnpm run check:boundaries`
- `pnpm run check:contracts`
- `pnpm run build:web`
- `pnpm run benchmark:editor-session`
- `cargo test --manifest-path crates/kmark-core/Cargo.toml`
- `cargo test --manifest-path crates/kmark-web/Cargo.toml`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path src-tauri/Cargo.toml benchmark_collect_markdown_file_paths -- --ignored --nocapture`

# Risk / Success

- Risk : Frontend/Rust UTF-16 drift -> `beforeLengthUtf16`とACK lengthで検出 Full resync
- Risk : Worker/Tauri revision drift -> render拒否 Webのみmirror bootstrap recovery
- Risk : 外部proposal競合 -> Queue flush + stale revision拒否
- Success : 通常入力で全文IPC 全文React更新 Main->Worker全文転送が発生しない
- Success : CRLF/emoji/IME/multi-cursorで決定論的に同一文書へ収束
- Success : save/open/print/reset/closeが未送信Mutationを追い越さない
