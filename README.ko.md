# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

**Markdown 메모로 표와 도해, 페이지 번호를 갖춘 배포 자료를 만드세요.**

kMark에서는 원문을 쓰면서 옆에서 인쇄 레이아웃을 확인할 수 있습니다. 도구 모음에서 지정한 `**굵게**`는 `.md`에 그대로 기록되고 글자색과 용지 설정은 kMark 주석에 남아 수치를 바꾸거나 버전 간 차이를 비교하기 쉽습니다.

[브라우저에서 사용](https://ki2neon.github.io/kMark/) · [데스크톱 앱 다운로드](https://github.com/Ki2Neon/kMark/releases) · [한국어 도움말](https://ki2neon.github.io/kMark/help.html?lang=ko)

![시간표, 순서도, 체크리스트가 있는 해변 관찰 노트의 원문과 미리 보기](docs/screenshots/editor.png)

[첫 문서 만들기](#첫-문서-만들기) · [문자와 단락](#문자와-단락) · [표와 도해](#표와-도해) · [3D와 인쇄](#3d와-인쇄) · [단축키와 도움말](#단축키와-도움말) · [데스크톱 파일 관리](#데스크톱-파일-관리)

## 첫 문서 만들기

- **[데스크톱 앱 다운로드](https://github.com/Ki2Neon/kMark/releases)** Windows x64(`.exe` 또는 `.msi`, WebView2 필요), macOS(Apple Silicon 또는 Intel용 `.dmg`), Linux x64(`.AppImage`, `.deb`, `.rpm`). 로컬 파일의 상대 경로와 REST / MCP 연동은 데스크톱 앱에서 지원합니다.
- **[브라우저에서 사용](https://ki2neon.github.io/kMark/)** 설치 없이 바로 사용할 수 있습니다. 원본에 덮어쓸 수 없는 브라우저에서는 저장할 때 사본을 다운로드합니다.

이 설명은 현재 소스 코드를 기준으로 하며 배포된 버전과 차이가 있을 수 있습니다. 화면은 일본어 인터페이스입니다. 사이드바의 **언어**에서 한국어, 일본어, 영어, 중국어 간체 중 하나를 선택하세요.

아래 예제를 편집기에 붙여 넣고 미리 보기에서 굵은 파란 글자와 표를 확인하세요. `Ctrl+S`(macOS는 `⌘+S`)로 `.md` 파일을 저장합니다. 임시 초안은 별도로 보관됩니다.

```markdown
# 출하 점검표

<!-- kmark font(size:14pt) color:#1769aa -->
**상자를 닫기 전에 내용물을 확인하세요.**

<!-- kmark ratio:1,2 -->
| 공정 | 다음 작업 |
| --- | --- |
| 검수 | 포장 |
```

`14pt`를 `18pt`로 바꾸어 크기를 비교하세요. 주석과 단락 사이에 빈 줄을 넣으면 바로 다음 단락에만 적용되는 설정이 해제됩니다.

`Ctrl+F`로 찾고 `Ctrl+Shift+F`로 바꿉니다. `[검수로 이동](#검수)`은 `## 검수`로 연결됩니다. 제목을 바꿀 계획이라면 `## 검수 {#check}`와 `[이동](#check)`를 사용하세요.

## 문자와 단락

| **선택한 부분 꾸미기** | **원문에서 값 편집하기** |
| --- | --- |
| ![글자를 선택하고 도구 모음에서 글자색 팔레트를 연 화면](docs/screenshots/toolbar.png) | ![원문에 표시된 글꼴 굵기 자동 완성 후보](docs/screenshots/completion.png) |
| `**굵게**`, `*기울임*`, `~~취소선~~`은 선택한 글자나 다음 입력에 적용됩니다. 직접 서식을 지우면 이 기호와 인라인 kMark 서식이 제거되어 상위 서식으로 돌아갑니다. `Ctrl+Z`로 실행을 취소하세요. | `font(size:14pt)`는 `font_size:14pt`와 같습니다. 값 중간을 클릭해 후보를 확인한 다음 `Tab`으로 확정하세요. |

## 표와 도해

| **표 다듬기** | **텍스트로 도해 관리하기** |
| --- | --- |
| ![도예 수업 시간표와 행과 열을 병합하는 셀 문법](docs/screenshots/table.png) | ![커피 로스팅부터 출하까지의 Mermaid 순서도와 체크리스트](docs/screenshots/diagrams.png) |
| `Tab`으로 다음 셀로 이동하고 오른쪽 클릭으로 행이나 열을 추가합니다. 표가 용지를 벗어나면 `table_fit:shrink`를 사용해 보세요. | 코드 블록에 Mermaid, PlantUML 또는 Graphviz(`dot`)를 작성합니다. 아래 예제의 공정 이름을 바꾸면 도해도 바뀝니다. |

````markdown
```mermaid
flowchart LR
  A[검수] --> B[포장]
```
````

첫 번째 표의 `ratio:1,2`는 두 번째 열을 첫 번째 열의 두 배 너비로 만듭니다. 세 열을 균등하게 나누려면 `ratio:1,1,1`, 첫 열 너비를 고정하려면 `ratio:80px,1,1`을 사용하세요. 아래 예제는 두 블록을 좌우로 배치합니다. 용지 보기에서 `layout:row`를 `layout:col`로 바꾸면 현재 페이지의 남은 공간을 위아래로 나누고 넘치는 내용을 자동으로 축소합니다.

```markdown
<!-- kmark { layout:row ratio:1,2 gap:4mm -->
검수

포장
<!-- kmark } -->
```

[A5 예제 열기](docs/ratio-example.md)

![남은 용지 높이를 위아래로 1 대 2로 나누고 시간 열을 82px로 고정한 예](docs/screenshots/ratio.png)

## 3D와 인쇄

| **3D 부품 살펴보기** | **용지에 맞춰 인쇄하기** |
| --- | --- |
| ![톱니가 16개와 24개인 기어를 조합한 3D 모델](docs/screenshots/model.png) | ![머리글과 페이지 번호가 있는 가로 용지 미리 보기](docs/screenshots/paper.png) |
| 데스크톱에서 `part.glb`와 `.md`를 같은 폴더에 두고 `![부품](part.glb)`을 입력합니다. 미리 보기에서 모델을 돌려 볼 수 있습니다. | 용지 미리 보기로 전환해 아래 예제를 확인하세요. `<!-- --- -->`를 한 줄에 단독으로 넣으면 페이지가 나뉩니다. `Ctrl+P`로 인쇄하거나 지원되는 환경에서 PDF로 저장합니다. |

```markdown
<!-- kmark {
  page(size:A4 direction:horizontal margin:15mm number:bottom-center)
-->
# 출하 점검표

상자를 닫기 전에 내용물을 확인하세요.
<!-- kmark } -->
```

**오프라인 공유.** 데스크톱에서 `F2`를 누른 뒤 `X`를 누르면 도해, 영상, 3D 모델을 하나의 HTML 파일로 내보낼 수 있습니다. 문서 폴더 밖에 있어도 연결된 로컬 파일은 첨부되므로 저장 전에 목록을 확인하세요. 완성된 `.html`은 PC 브라우저에서 엽니다.

## 단축키와 도움말

| **키보드로 작업하기** | **예제 찾기** |
| --- | --- |
| ![저장, 인쇄, HTML 내보내기 단축키 설정](docs/screenshots/shortcuts.png) | ![검색창과 네 가지 언어 선택 버튼이 있는 도움말 시작 페이지](docs/screenshots/help.png) |
| 메뉴는 `Ctrl+Shift+B`, 굵게는 `Ctrl+B`입니다. `F2`를 누른 뒤 `K`를 눌러 단축키를 바꿉니다. macOS에서는 `Ctrl` 대신 `⌘`을 사용하세요. | `F1`을 누르면 별도 창이나 탭에서 같은 네 가지 언어로 도움말을 볼 수 있습니다. `Ctrl+K`로 검색한 뒤 예제를 복사하세요. |

## 데스크톱 파일 관리

- **메모로 시작하기.** 메뉴에서 시작 문서를 메모로 지정하고 저장 폴더를 선택합니다. 다음에 일반 실행하면 날짜와 시간이 이름에 들어간 `.md`가 만들어집니다. 저장된 메모는 이름이나 본문으로 검색합니다.
- **외부 변경 처리.** 편집하지 않은 파일은 자동으로 다시 읽습니다. 저장하지 않은 편집 내용이 있으면 외부 파일을 불러오거나, 현재 내용으로 덮어쓰거나, 취소할 수 있습니다.

## 참고 자료

아래 상세 문서는 일본어입니다. 앱 내 도움말은 한국어로 볼 수 있습니다.

[작업 안내](docs/usage.md) · [사용 설명서](Manual/kmark-user-manual.md) · [매개변수 목록](Manual/kmark-parameter-reference.md) · [이전 문법 변환](Manual/kmark-parameter-reference.md#旧記法からの移行)

[외부 API 및 MCP](docs/external-api-mcp.md) · [개발](docs/development.md) · [테스트](docs/testing.md) · [MIT 라이선스](LICENSE) · [타사 라이선스](THIRD-PARTY-NOTICES.md)
