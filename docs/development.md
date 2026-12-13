# kMark の開発

[概要](../README.md) · [操作ガイド](usage.md) · [テスト基盤](testing.md)

## 必要環境

- Node.js 24、pnpm 10（`package.json` の `packageManager` は `pnpm@10.15.1`）
- Rust（配布ビルドは告知を照合済みの `1.94.1`）、`wasm32-unknown-unknown` target、`wasm-pack`
- デスクトップ版: Tauri v2 の OS 別ビルド環境。Windows は Microsoft Edge WebView2 Runtime も必要
- ブラウザテスト: Playwright Chromium（`pnpm exec playwright install chromium`）

## 起動とビルド

Rust と Node.js / pnpm を導入後、リポジトリのルートで準備する。

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.14.0 --locked
pnpm install --frozen-lockfile
```

ブラウザ版を開発する場合:

```powershell
pnpm dev
```

Vite の開発サーバーは `http://localhost:1420`。Rust Web Core を変更した後は `pnpm build:wasm` を再実行する。

デスクトップ版を開発する場合:

```powershell
pnpm build:mcp-sidecar   # 初回と MCP sidecar 変更後
pnpm tauri dev
```

`pnpm tauri dev` は WASM を再生成する。配布物のビルドは次のいずれかを実行する。

```powershell
pnpm build:web           # ブラウザ版を dist/ に生成
pnpm build:windows       # Windows x64 で EXE・MSI を各2種生成して検査
pnpm tauri build         # macOS または Linux でデスクトップ配布物を生成
```

### デスクトップ配布物

- Windows では 7-Zip の `7z.exe` を標準フォルダーか PATH に置く。`pnpm build:windows` は本体を一度ビルドし、`artifacts/windows/` に [WebView2 の有無で選べる4ファイル](usage.md#windows-のインストーラーを選ぶ)、対応ソース、SHA-256 一覧を出力する。通常の `tauri build` 単独では配布用の2構成と検査がそろわない。
- Windows の梱包時に Microsoft のオフライン用インストーラーを取得する。両形式を実行せず展開し、本体・MCP・署名確認済みランタイムを照合する。Microsoft の配布条件と利用者への告知を公開前に確認する。無人導入では利用条件への事前同意が必要。
- 同じ本体のインストーラーだけを作り直す場合に限り `pnpm build:windows --bundle-only` を使う。コード・埋め込み資産の変更後は通常のビルドを行う。WiX の対応ソースは `KMARK_WIX_SOURCE` でローカル ZIP を指定できる。SHA-256 の不一致はエラーになる。
- Linux では `.deb` と `.rpm` を作成する。AppImage は同梱する共有ライブラリの正確な版、著作権表示、対応ソースの提供方法を確認するまで公開を保留。リリースの下書きに AppImage が含まれている場合も公開処理を停止する。

## 配布物のライセンス

Windows の同梱物、Linux の実物比較、AppImage の再開条件は[配布物の確認記録](distribution-review.md)にまとめた。

`pnpm check:licenses` で、ローカルにある依存・文法・PlantUML 素材・同梱告知を照合する。通常ビルドはこの確認に加え、生成後の `dist` も検査する。検査はオフラインで動作する。判断根拠とソースの入手先は [第三者ライセンス情報](../THIRD-PARTY-NOTICES.md) を参照。

- npm 依存を更新したら、個別の条件とパッケージ内の同梱物を確認し、`node tools/check-npm-licenses.mjs --write` で告知を再生成する。
- Rust 依存の更新時は `cargo fetch --locked` で全対象の原典を取得後、`node tools/check-rust-licenses.mjs --write` で告知を再生成する。原典との再照合には `--verify-cache` を使う。
- 文法更新時は [置換対象](../tools/code-grammar-policy.mjs) と埋め込み文法を含む原典・利用条件を照合する。`node tools/generate-code-languages.mjs` で候補一覧を更新する。検証済みデータの SHA-256 は `tools/licenses/grammars.json`、原文の SHA-256 は `tools/licenses/grammar-notices.json` に記録する。PlantUML は [個別の監査表](../tools/licenses/plantuml.json) と [同梱一覧](../src/adapters/browser/plantumlStdlibManifest.json) を更新する。

公式リリースでは Graphviz の対応ソースを同じリリースに添付し、Pages 版では `licenses/` に配置する。別経路で配布する場合もバイナリの横に次のアーカイブを用意し、配布元の入手先を告知に反映する。

```powershell
node tools/check-npm-licenses.mjs --graphviz-source artifacts/licenses
```

上記の取得処理は、指定先に検証済みファイルがあれば再利用する。オフラインでは入手済みの `graphviz-14.1.1.tar.gz` の絶対パスを環境変数 `KMARK_GRAPHVIZ_SOURCE` に設定できる。いずれもハッシュ不一致なら停止する。

## テストと Contract

```powershell
pnpm test                 # Rust Core / Application + TypeScript Unit
pnpm test:browser         # WASM を再生成してブラウザ統合テスト
pnpm test:tauri:smoke     # 実 Tauri / WebView2 の主要経路（Windows）
pnpm test:portable        # デスクトップ版の書き出しとオフライン閲覧
pnpm test:handbook        # 本番ビルドで編集画面とヘルプを接続
pnpm check:docs           # README 全言語の相互リンク、図版とパラメータ一覧
pnpm typecheck
pnpm lint
pnpm check:contracts
```

テスト環境、全コマンド、失敗時の成果物は [テスト基盤](testing.md)。Rust の公開 Contract から TypeScript DTO を更新するときは `pnpm generate:contracts` を使う。

## 書式・ショートカット・説明書を更新する

パラメータは `crates/kmark-core/src/kmark_param_schema.rs`、ショートカットは同じディレクトリの `shortcuts.rs` で定義する。定義変更後は次を実行する。

```powershell
cargo run -p kmark-core --example generate_kmark_param_schema -- --write
cargo run -p kmark-core --example generate_shortcuts -- --write
node tools/generate-kmark-reference.mjs
pnpm check:docs
pnpm test
pnpm test:browser
```

画面の文言は `src/i18n/`、説明書の章・実例は `src/features/help/guides/` にある。定義と生成物の一致はRust、各言語の項目・例・リンクとコマンド登録はChromiumで検証する。

入力補完と検索・置換は既存のCodeMirrorを利用。画面内の操作はブラウザのキーボードイベントで処理し、OS全体のキーは登録しない。説明書はViteで独立したページとして同梱し、本文の描画と検索は既存のRustコアをWebAssembly経由で使う。外部の検索サービスや翻訳サービスへの接続は不要。

説明書から挿入する際、文書ごとに作成した `BroadcastChannel` で例のIDを渡す。本文・選択範囲・ファイルパスは送らない。編集画面は自身の同梱例から内容を取得し、開いている文書が変わっていない場合だけ挿入する。

## README の画面例

10言語の README は `docs/screenshots/` の日本語画面を共有する。`pnpm build:web` 後に次のコマンドを実行すると、専用のブラウザでサンプル文書を開き、10枚の PNG を更新する。図と3Dはプレビューの描画完了を待って撮影する。歯車の GLB は撮影時にメモリ内で生成する。

```powershell
node tools/capture-readmes.mjs
node tools/check-readmes.mjs
```

起動中の開発サーバーを使う場合は `node tools/capture-readmes.mjs http://localhost:1420/` で撮影できる。チェックのみの場合は `node tools/check-readmes.mjs` を使う。

## Architecture Core

- `crates/kmark-core`: Markdown / kmark の解析・描画と文書規則
- `crates/kmark-application`: 文書セッション、revision、変更提案などの UseCase
- `crates/kmark-web`: Core をブラウザで動かす WASM Adapter
- `src/domain` / `src/application`: UI から独立した型、状態遷移、Port

## Tauri Adapter

- `src-tauri`: Rust command、ローカルファイル、OS 連携、デスクトップの正準文書状態
- `src/adapters` / `src/ui`: 実行環境との接続、入力受付と表示
- `crates/kmark-contract` / `src/contracts/generated`: Rust と Frontend 間の DTO
- `crates/kmark-rest` / `crates/kmark-mcp`: 外部 REST / MCP 境界

依存方向、文書状態、IPC 規則は [アーキテクチャ](architecture-dsa.md) を参照。
