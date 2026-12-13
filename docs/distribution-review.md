# kMark 配布物の確認記録

2026-12-13 時点。対象は開発中のソースとローカル生成物。Linux の実物比較には [v0.0.18 の公開版](https://github.com/Ki2Neon/kMark/releases/tag/v0.0.18) を使用した。公開版のファイルには変更を加えていない。

## MIT の範囲

[MIT](../LICENSE) の対象は kMark 独自のコードと文書。配布パッケージに含まれるライブラリ、文法、アイコン、独立したソース、インストーラーにはそれぞれの利用条件がある。[第三者告知と原典](../THIRD-PARTY-NOTICES.md)を保持する。以下は実装と検査の記録で、権利関係すべてについての法的な保証は含まない。

- Web とデスクトップにライセンス・原典など13件と、[利用規約](../TERMS_OF_USE.md)・[プライバシー説明](../PRIVACY.md)各10言語の計33件を収録。Graphviz 14.1.1 のソースは Web 配布物の `licenses/` またはデスクトップ版と同じ配布先に置く。AdaML の独立した GPL ソース2件を同梱する。
- 308言語・600の識別名を維持。旧 C++ 文法とマクロの混入を防ぐため、生成された JavaScript から実際の文法データを再読込し、許可した249件と照合する。
- PlantUML は21ライブラリ。12ライブラリを配布対象から外し、6ライブラリでは図柄を選別した。除外した素材を参照する文書では参照先の変更が必要。図を別途公開する場合は使用した素材の表示条件も確認する。

## Windows x64

[ビルド手順](development.md#デスクトップ配布物)に従い、同じ本体から非同梱の EXE と MSI を生成する。配布前に両形式を実行せず展開し、Tauri の形式識別子を除く本体の一致、MCP の一致、Runtime と自動取得処理の不在を確認する。

- `no-webview2` は導入済みの WebView2 を使う。インターネットから取得する処理を組み込まない。
- WebView2 Runtime 未導入の PC では、利用者が [Microsoft の案内](https://learn.microsoft.com/ja-jp/microsoft-edge/webview2/concepts/distribution)に従って別途導入する。オフライン端末では事前に公式スタンドアロンインストーラーを用意する。
- SDK ローダーには [別の許諾と表示条件](../public/licenses/rust.txt)がある。Runtime は配布しない。SmartScreen、診断情報の送信や更新については[Windows の案内](../public/licenses/windows.txt)を維持する。
- [インストーラーの告知](../tools/licenses/windows-installer-notices.txt)を同意画面に収録。MSI の WiX UI に対応するソースは `wix3-3.14.1-source.zip` として同じ配布先に置く。EXE では NSIS の zlib 圧縮を使用し、既定アプリを変えずに「プログラムから開く」に kMark を登録する。
- 実インストール、更新、アンインストールは今回の確認範囲外。導入済み環境ではネットワークを切断したまま起動、未導入環境では Microsoft 製 Runtime の別途導入後の起動を実機試験で確認する。

## Linux で AppImage の公開を保留した理由

[Tauri の AppImage](https://v2.tauri.app/distribute/appimage/) は実行に必要なライブラリを同梱する。[WebKit](https://webkit.org/licensing-webkit/) には LGPL と BSD の部分がある。梱包に使うツールのライセンスだけでは、同梱したライブラリの再配布条件まで満たしたことを確認できない。

| v0.0.18 のファイル | SHA-256 | 展開結果 |
| --- | --- | --- |
| `kmark_0.0.18_amd64.AppImage` | `31eb0a1ae60939f04cbaf138c81648ed6d68b492c306366ddf1b19eec342f3ee` | 372項目。WebKitGTK・JavaScriptCore・GTK と WebKit 子プロセスを収録 |
| `kmark_0.0.18_amd64.deb` | `1b289357b3d9f52a68be6e98ea889f86f7ca8cd421240864f474f82e0189e02b` | 通常ファイル6件。共有ライブラリなし |
| `kmark-0.0.18-1.x86_64.rpm` | `21603031f019b2869d00d7abbe4a2fca137a77ed61bc2f7139df7a5d1071798c` | 通常ファイル6件。共有ライブラリなし |

AppImage の SquashFS には `usr/share/doc/*/copyright` が17件あった。WebKitGTK・GTK 本体に対応する同名ファイルと、収録版に対応するソースの提供経路は今回の調査では確認できなかった。過去版の違反を断定するものではない。

deb と rpm では、どちらも `readelf -d` の `NEEDED` に `libwebkit2gtk-4.1.so.0`、`libjavascriptcoregtk-4.1.so.0`、`libgtk-3.so.0` があり、OS の共有ライブラリを利用する。[Linux の告知](../public/licenses/linux.txt)に利用条件と差し替え方法を記載した。新規ビルドでは公開前にパッケージ一覧を検査し、共有ライブラリなどが混入したら停止する。

### AppImage の再開条件

1. ビルド環境と展開物を照合し、ランタイム、共有ライブラリ、補助プログラムごとに入手元・正確な版・ライセンスを特定する。
2. 必要な著作者表示と利用条件を収録し、該当する版のソース、ディストリビューションのパッチ、ビルド手順などを各条件に従って取得可能にする。利用者が対象ライブラリを差し替えられることを確認する。
3. 完成したファイルと提供するソースを検査したうえで、Linux の対象設定、[リリース処理](../.github/workflows/release.yml)と検査を同時に更新する。
