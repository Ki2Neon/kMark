# kMark の開発

[概要](../README.md) · [操作ガイド](usage.md) · [テスト基盤](testing.md)

## 必要環境

- Node.js 24、pnpm 10（`package.json` の `packageManager` は `pnpm@10.15.1`）
- Rust stable、`wasm32-unknown-unknown` target、`wasm-pack`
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
pnpm tauri build         # WASM と MCP sidecar を含むデスクトップ配布物を生成
```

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
