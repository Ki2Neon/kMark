# kMark 配布物の確認記録

2026-12-13 時点。対象は開発中のソースとローカル生成物。Linux の実物比較には [v0.0.18 の公開版](https://github.com/Ki2Neon/kMark/releases/tag/v0.0.18) を使用した。公開版のファイルには変更を加えていない。

## MIT の範囲

[MIT](../LICENSE) の対象は kMark 独自のコードと文書。配布パッケージに含まれるライブラリ、文法、アイコン、独立したソース、インストーラーにはそれぞれの利用条件がある。[第三者告知と原典](../THIRD-PARTY-NOTICES.md)を保持する。以下は実装と検査の記録で、権利関係すべてについての法的な保証は含まない。

- Web とデスクトップに著作権表示・許諾文・原典など14件を収録。Graphviz 14.1.1 のソースを Web 配布物の `licenses/` またはデスクトップと同じ配布先に置く。AdaML の独立した GPL ソース2件は原文を同梱する。
- 308言語・600の識別名を維持。旧 C++ 文法とマクロの混入を防ぐため、生成された JavaScript から実際の文法データを再読込し、許可した249件と照合する。
- PlantUML は21ライブラリ。12ライブラリを配布対象から外し、6ライブラリでは図柄を選別した。除外した素材を参照する文書では参照先の変更が必要。図を別途公開する場合は使用した素材の表示条件も確認する。

## Windows x64

[ビルド手順](development.md#デスクトップ配布物)から同じ本体で4種類を生成する。配布前に EXE と MSI を起動せず展開し、Tauri が付ける形式識別子を除いて本体が一致すること、MCP が同一であることを確認する。

- `no-webview2` は導入済みの WebView2 を使う。インターネットから取得する処理を組み込まない。
- `with-webview2` は Microsoft の [Evergreen オフラインインストーラー](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution#offline-deployment) を含む。Microsoft 署名と両形式の収録データを照合する。今回のランタイムの SHA-256 は `00e9d4b9a1fc262393234092f4aa5ec565479caed2801d2df01634a7429674eb`。Evergreen の取得内容は将来変わるため、再配布時に規約の更新も確認する。
- [Microsoft の規約](../public/licenses/webview2-terms.txt)の配布者向け第2、3、9節に留意。配布者自身の同意、利用者への条件提示、SmartScreen と更新の通知、補償条項がある。オフラインで編集できることと、接続時の WebView2 自身の通信は区別する。
- [インストーラーの告知](../tools/licenses/windows-installer-notices.txt)を同意画面に収録。MSI の WiX UI に対応するソースは `wix3-3.14.1-source.zip` として同じ配布先に置く。EXE では NSIS の zlib 圧縮を使用し、既定アプリを変えずに「プログラムから開く」に kMark を登録する。
- 利用者の PC に対する実インストール、更新、アンインストールは今回の確認範囲外。公開前の実機試験では WebView2 導入済み・未導入の別環境で、ネットワークを切断したまま導入と起動を確認する。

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
