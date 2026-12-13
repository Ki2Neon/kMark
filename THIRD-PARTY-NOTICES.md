# Third-party notices

The [MIT license](LICENSE) covers the original kMark code and documentation. The libraries, grammars, artwork and standalone source files listed below retain their own terms. The list reflects the 2026-12-13 review.

Open **Copyright and licenses** in the sidebar to search the complete local texts. The web app and desktop bundle ship the same [notice index](public/licenses/index.json). Viewing the notices and rendering documents with bundled resources require no network connection.

## What to keep with a distribution

| File | Contents |
| --- | --- |
| [kmark.txt](public/licenses/kmark.txt) | kMark copyright, MIT grant and warranty disclaimer |
| [npm.txt](public/licenses/npm.txt) | Production npm package versions, selected terms and notices |
| [npm-bundled.txt](public/licenses/npm-bundled.txt) | Prebuilt JavaScript dependencies, Graphviz, Expat, Twemoji and Open Iconic |
| [rust.txt](public/licenses/rust.txt) | Rust source archive URLs, license texts, Windows WebView2 loader and third-party notices. Includes the union of targets and optional, test and build dependencies |
| [syntax-highlighting.txt](public/licenses/syntax-highlighting.txt) | CodeMirror, Shiki, Lezer, VS Code TextMate and Oniguruma notices |
| [grammar-sources.txt](public/licenses/grammar-sources.txt) | Source revisions and additional notices for the included grammars |
| [grammar-supplement.txt](public/licenses/grammar-supplement.txt) | Additional upstream authors, permissions and file-specific notices |
| [windows.txt](public/licenses/windows.txt) | WebView2 privacy and updates, installer variants and Visual C++ requirements |
| [webview2-terms.txt](public/licenses/webview2-terms.txt) | Microsoft runtime end-user and redistribution terms for the Windows installer with WebView2 |
| [linux.txt](public/licenses/linux.txt) | GTK and WebKitGTK notices, terms and shared library replacement instructions |
| [tm-grammars-NOTICE.txt](public/licenses/tm-grammars-NOTICE.txt) | Applicable entries from the [tm-grammars 1.32.22 notice](https://github.com/shikijs/textmate-grammars-themes/blob/37edd1b26f18838050661d912334aba0ca7f4931/packages/tm-grammars/NOTICE) |
| [plantuml.txt](public/licenses/plantuml.txt) | PlantUML library and artwork attribution, licenses and source information |
| [AdaML](public/licenses/plantuml-sources/AdaML.puml.txt) and [example](public/licenses/plantuml-sources/example.puml.txt) | Independent, unmodified GPL-3.0-or-later source documents. The extra `.txt` suffix lets the WebView serve them as plain text |

Retain the complete `licenses/` directory with the application. The [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) source links for Rust crates and the three grammars `bird2`, `hcl` and `terraform` identify the covered versions. Keep them available to recipients. Recheck source availability and terms when modifying a covered file.

Graphviz 14.1.1 in Viz.js uses [EPL-1.0](https://www.eclipse.org/legal/epl-v10.html). The release workflow attaches its matching source archive to the release. Pages places it in `licenses/`. A separate distributor should provide that archive alongside the binaries or web files and point recipients to their own source location. The [development guide](docs/development.md) covers verification and offline staging.

## Offline code languages

The [catalogue](src/features/code/languages.json) covers 308 languages and 600 accepted labels. The [build plugin](tools/vite-reviewed-grammars.mjs) packages 232 top-level Shiki grammars and 17 embedded grammars. The [distribution check](tools/check-built-grammars.mjs) reads back each grammar from the generated JavaScript and checks its digest, including indirect dependencies. CodeMirror supplies the primary grammar for 66 languages. The ten remaining entries use kMark rules.

- kMark supplies original patterns for Ada, AutoHotkey v2, DAX, GLSL, Gnuplot, Org and Racket. Embedded GLSL uses the same rules. The Org grammar treats nested code as literal text.
- C++, Nginx and Tcl use the corresponding CodeMirror modes. The [replacement list](tools/code-grammar-policy.mjs) also applies to transitive loads. For embedded C++, kMark supplies [separate rules](src/features/code/embeddedCpp.ts). The previous C++ grammar and its macro helper were excluded because the [upstream license](https://github.com/jeff-hykin/better-cpp-syntax/blob/071dd6ecc9eda347bd84c8aa0e0b557396cb6a40/LICENSE) differs from the license in the downstream metadata.
- The source catalogue records [APL package terms](https://github.com/kimmolinna/vscode-apl-language/blob/13541242d9ffae225e89ebba23f9abaa4c60697e/package.json) and the [MIT source for Dream Maker](https://github.com/PJB3005/atomic-dreams/blob/234b52d4828230d7741c35af2681619b55e972eb/LICENSE). Entries with upstream `NOASSERTION` labels were checked against the terms in the accompanying notices.
- User-supplied grammars stay in local preferences. The application package contains none of those imports.

## PlantUML assets

The [manifest](src/adapters/browser/plantumlStdlibManifest.json) contains 21 libraries. Fourteen bundles are unchanged from [PlantUML 1.2026.6](https://github.com/plantuml/plantuml/tree/6287b33c5d1be2f7b0d480687d0b5a1accbd7971/src/main/resources/teavm). Six [filtered bundles](tools/licenses/plantuml-icons.json) omit brand artwork and icons with unresolved rights in Bootstrap, Cloudinsight, Material and tupadr3. Some existing icon references will need to change. The MIT AdaML loader reads separate PlantUML source documents on an explicit include. Artwork has its own terms, including attribution and no-derivatives conditions for AWS icons. Check the artwork terms before distributing diagrams that contain those icons.

The [review records](tools/licenses/plantuml.json) explain why twelve additional bundles are withheld. These are `azure`, `classy`, `classy-c4`, `cloudogu`, `edgy`, `elastic`, `gcp`, `ibm`, `logos`, `office`, `osa` and `osa2`. Includes that rely on them, including some optional C4 examples, require changes. kMark does not download missing bundles.

## Desktop packages

The Windows x64 `no-webview2` installers require an existing WebView2 Runtime. The `with-webview2` installers include Microsoft's signed Evergreen [offline installer](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution#offline-deployment). Read the [Microsoft terms](public/licenses/webview2-terms.txt) before redistribution, especially part 2, sections 2, 3 and 9. They include conditions on downstream acceptance, indemnification and notices for SmartScreen and updates. The runtime may send data to Microsoft and update independently of kMark. Keep the notices available even for managed installations.

The [Windows installer notices](tools/licenses/windows-installer-notices.txt) cover the Tauri templates and helpers, NSIS with zlib compression and WiX UI components. The build embeds these notices in the installer dialogs. Supply `wix3-3.14.1-source.zip` alongside the MSI packages. The [Windows build](tools/build-windows.mjs) checks the archive for [WiX 3.14.1](https://github.com/wixtoolset/wix3/tree/b40e9a32c24033e11b77baf2c91a704382f898ed) before staging it.

The Linux release targets are `.deb` and `.rpm`. They load GTK and WebKitGTK from the operating system. [Tauri AppImage packaging](https://v2.tauri.app/distribute/appimage/) can put copies of these libraries in the distributed file. AppImage publication is on hold until each bundled component, its notices and the corresponding source for the exact builds can be verified against its terms, including the [WebKit licenses](https://webkit.org/licensing-webkit/).

## Verification

Run `pnpm check:licenses` after installing the locked dependencies. The production build also checks the files in `dist`. These checks detect changes to reviewed packages, grammars, assets and notices. New or changed terms require a fresh review.
