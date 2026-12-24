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
pnpm build:windows       # Windows x64 用の非同梱 EXE・MSI を生成して検査
pnpm tauri build         # 現在の OS 向けのデスクトップ配布物を生成
```

### デスクトップ配布物

`pnpm tauri build`、`pnpm tauri bundle`、`pnpm build:windows` は、現在のコミットとその祖先にある正式タグ `vX.Y.Z` のうち、バージョン番号が最大のものを使用する。たとえば `v0.2.1` なら、本体とインストーラーは `0.2.1`、アプリの「kMarkについて」は `v0.2.1` になる。タグが取得できないソースアーカイブなどでは `CHANGELOG.md` の先頭の正式版を使う。バージョンの決定はオフラインで完結し、設定ファイルは書き換えない。

ビルドログの `kMark desktop release tag` で採用したタグを確認できる。`pnpm` や Cargo が表示する `1.0.0` は開発用パッケージの固定値。リリース用 CI が指定する `KMARK_RELEASE_TAG` を優先する。追加の `--config` は自動設定の後に適用される。バージョンを別の値に上書きした場合と `pnpm tauri dev` では「開発版」と表示する。

- Windows では 7-Zip の `7z.exe` を標準フォルダーか PATH に置く。`pnpm build:windows` は本体を一度ビルドし、`artifacts/windows/` に [WebView2 非同梱の EXE・MSI](usage.md#windows-のインストーラーを選ぶ)、対応ソース、SHA-256 一覧を出力する。
- 両形式の生成スクリプトと完成パッケージを検査する。Runtime および自動取得用プログラムを含めず、本体・MCP を照合する。旧同梱版が出力先に残っている場合は、退避先を確認して過去のビルドと分離する。
- 同じ本体のインストーラーだけを作り直す場合に限り `pnpm build:windows --bundle-only` を使う。`pnpm tauri bundle` も同様に本体を再利用する。タグ・コード・埋め込み資産の変更後は本体から再ビルドする。WiX の対応ソースは `KMARK_WIX_SOURCE` でローカル ZIP を指定できる。SHA-256 の不一致はエラーになる。
- Linux では `.deb` と `.rpm` を作成する。AppImage は同梱する共有ライブラリの正確な版、著作権表示、対応ソースの提供方法を確認するまで公開を保留。リリースの下書きに AppImage が含まれている場合も公開処理を停止する。

## 配布物のライセンス

Windows の配布物と AppImage の公開保留は[配布物の確認記録](distribution-review.md)、10言語の案内と各国・地域の追加確認事項は[法域別の確認記録](legal-regions.md)を参照。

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
pnpm test:ci              # Windows でリリース前の機能検証を一括実行
pnpm test:all             # 上記の機能検証に Browser と Tauri の性能測定を追加
```

テスト環境、全コマンド、失敗時の成果物は [テスト基盤](testing.md)。Rust の公開 Contract から TypeScript DTO を更新するときは `pnpm generate:contracts` を使う。

## リリースと Web 版の公開

1. [リリースタグ手順](../AGENTS.md#リリースタグ) に従い、変更履歴を含むコミットを用意する。
2. 対象コミットで `pnpm test:ci` を実行する。性能も測る場合は `pnpm test:all` を使う。通常の push、PR、夜間にテストは自動実行されない。
3. 検証済みコミットに正式タグを作成し、`pnpm release:push vX.Y.Z` の `vX.Y.Z` を作成したタグ名に置き換えて実行する。このコマンドは変更履歴を検証してタグを送信する。テスト結果の確認は開発者が行う。
4. [リリース処理](../.github/workflows/release.yml) で4対象の配布物と GitHub Pages の公開結果を確認する。ブランチを更新しただけでは Web 版は更新されない。

配布用の WASM と Vite 成果物は GitHub 上で一度生成し、各 OS で同じ成果物からアプリとインストーラーを作成する。OS 別の処理は MCP の生成、ネイティブビルド、パッケージ化、配布物検査、下書きへの添付を行う。インストールや起動のテストは含まない。

Pages は `github-pages` 環境で正式タグのデプロイを許可し、公開済みの最新リリースに限り更新する。Pages だけが失敗した場合は、成果物の保持期間（7日間）内に同じ実行の失敗ジョブを再実行する。公開前の下書きから復旧する場合は、既存のタグを指定して既定ブランチから手動実行できる。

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

10言語の README で `docs/screenshots/` の操作デモ8本と静止画6枚を共有する。`pnpm build:web` 後に Playwright の Chromium で実画面を撮影する。起動中の開発サーバーを使う場合は撮影コマンドの末尾に `http://localhost:1420/` を追加する。

```powershell
node tools/capture-readmes.mjs                   # 静止画のみ
node tools/capture-readmes.mjs --overview        # GIF 全8本
node tools/capture-readmes.mjs --demo=slides     # スライドの GIF のみ
node tools/check-readmes.mjs
```

単独撮影には `--demo=NAME` の `NAME` に拡張子を除いたファイル名を指定する。README の目次前には `overview`（Markdown 入力と即時プレビュー）、`paper`（用紙と印刷）、`slides`（テンプレートからスライドを作成）を置く。本文には `formatting`、`completion`、`layout`、`diagrams`、`media` をこの順に置く。各デモは第3階層の見出し、現地語の代替テキストを付けた GIF、説明文を空行で区切る。

GIF の操作画面は日本語で共通。見出し・説明・代替テキストを各言語で記述する。用紙デモの最後はアプリが生成した印刷用の紙面を表示し、プリンターには送信しない。

GIF の撮影には FFmpeg が必要。実行ファイルの絶対パスを環境変数 `FFMPEG` に設定するか、`ffmpeg` を PATH に追加する。通常のビルドと `pnpm check:docs` には FFmpeg は不要。

各 GIF は幅1,000px以上の横長、5〜9秒の無限ループとする。動きは毎秒25フレーム（40ms間隔）で撮影し、静止時間も40ms単位にする。操作結果は最後に1〜1.5秒静止させる。容量の目安は1本1〜2MB。撮影後は `node tools/check-readmes.mjs` で各言語の掲載順・構成・リンク、GIF のループと表示時間を確認する。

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
