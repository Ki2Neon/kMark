# kMark

[日本語](README.md) · [English](README.en.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md)

## 생각을 글로. 완성된 페이지는 바로 옆에.

**kMark는 Markdown으로 인쇄용 문서와 발표 자료를 만드는 편집기입니다.**

[브라우저에서 사용](https://ki2neon.github.io/kMark/) · [데스크톱 앱 다운로드](https://github.com/Ki2Neon/kMark/releases) · [한국어 도움말](https://ki2neon.github.io/kMark/help.html?lang=ko)

### Markdown을 쓰면서 바로 확인하기

![Markdown으로 제목과 본문을 입력하면 옆의 미리보기가 바로 바뀌는 모습](docs/screenshots/overview.gif)

줄 맨 앞에 `#`과 공백을 입력하면 오른쪽에 제목이 나타납니다. Markdown으로 문서 구조를 표시하면서 결과를 확인하는 방식이 WYSIWYM(What You See Is What You Mean)입니다.

### A4를 B5로 바꿔 인쇄하기

![A4 용지를 B5로 바꾸고 가로 방향과 여백을 설정한 뒤 인쇄하는 과정](docs/screenshots/paper.gif)

`F2`와 `P`를 차례로 눌러 용지 설정을 여세요. A4를 B5로 바꾸고 가로 방향과 여백을 설정하면 미리보기에 반영됩니다. A5, Letter, 사용자 지정 크기도 지원합니다. 설정은 `<!-- kmark … -->` 같은 HTML 주석으로 `.md` 파일에 저장되며 `Ctrl+P`로 인쇄할 때는 표시되지 않습니다.

### 예시로 슬라이드를 만들고 전체 화면으로 발표하기

![템플릿으로 슬라이드를 만든 뒤 전체 화면에서 한 장씩 넘기는 모습](docs/screenshots/slides.gif)

**템플릿**에는 예시 36종이 있으며 그중 8종이 슬라이드입니다. 예시를 골라 글과 수치를 바꾸고 용지 보기에서 `F2`를 누른 다음 `W`를 누르세요. 새 미리보기 창에서 `F`를 누르면 전체 화면으로 전환됩니다.

[첫 문서 만들기](#첫-문서-만들기) · [문자와 단락](#문자와-단락) · [코드 구문 강조](#코드-구문-강조) · [표와 도해](#표와-도해) · [3D와 인쇄](#3d와-인쇄) · [단축키와 도움말](#단축키와-도움말) · [데스크톱 파일 관리](#데스크톱-파일-관리)

## 첫 문서 만들기

**완전한 오프라인 작업.** 데스크톱 앱에 로컬 파일과 자료만 있으면 집필부터 미리보기, 인쇄까지 가능합니다. 사진, 동영상, 도표와 직접 돌려 볼 수 있는 3D 모델도 한 문서에 담으세요.

- **[데스크톱 앱 다운로드](https://github.com/Ki2Neon/kMark/releases)** Windows x64(`.exe` 또는 `.msi`, WebView2 필요), macOS(Apple Silicon 또는 Intel용 `.dmg`), Linux x64(`.deb`, `.rpm`). 로컬 파일의 상대 경로와 REST / MCP 연동은 데스크톱 앱에서 지원합니다.
  - Windows x64 설치 파일(`no-webview2`)에는 WebView2 Runtime이 포함되지 않습니다. 설치되어 있지 않다면 kMark를 실행하기 전에 Microsoft에서 별도로 받아 설치하세요. 오프라인 설치 파일도 제공됩니다.
- **[브라우저에서 사용](https://ki2neon.github.io/kMark/)** 설치 없이 바로 사용할 수 있습니다. 원본에 덮어쓸 수 없는 브라우저에서는 저장할 때 사본을 다운로드합니다.

이 설명은 현재 소스 코드를 기준으로 하며 배포된 버전과 차이가 있을 수 있습니다. 화면은 일본어 인터페이스입니다. 사이드바의 **언어**에서 한국어, 일본어, 영어, 중국어 간체, 베트남어 중 하나를 선택하세요.

아래 예제를 편집기에 붙여 넣고 미리 보기에서 굵은 파란 글자와 표를 확인하세요. `Ctrl+S`(macOS는 `⌘+S`)로 `.md` 파일을 저장합니다. 임시 초안은 별도로 보관됩니다.

```markdown
# 출하 점검표

<!-- kmark font(size:14pt) color:#1769aa -->
**상자를 닫기 전에 내용물을 확인하세요.**

<!-- kmark ratio:1:2 -->
| 공정 | 다음 작업 |
| --- | --- |
| 검수 | 포장 |
```

`14pt`를 `18pt`로 바꾸어 크기를 비교하세요. 주석과 단락 사이에 빈 줄을 넣으면 바로 다음 단락에만 적용되는 설정이 해제됩니다.

`Ctrl+F`로 찾고 `Ctrl+Shift+F`로 바꿉니다. `[검수로 이동](#검수)`은 `## 검수`로 연결됩니다. 제목을 바꿀 계획이라면 `## 검수 {#check}`와 `[이동](#check)`를 사용하세요.

![시간표, 순서도, 체크리스트가 있는 해변 관찰 노트의 원문과 미리 보기](docs/screenshots/editor.png)

## 문자와 단락

### 글자색과 크기를 바꾸고 서식 다시 쓰기

![글자색과 크기를 바꾸고 상세 설정을 조정한 뒤 기록에서 다른 문장에 같은 서식을 적용하는 과정](docs/screenshots/formatting.gif)

글자를 선택하고 도구 모음에서 색이나 크기를 바꾸세요. **상세**에서 줄 간격도 조정할 수 있습니다. 같은 설정을 다시 쓰려면 다른 문장을 선택하고 **기록**에서 원하는 항목을 고르세요.

`**굵게**`, `*기울임꼴*`, `_밑줄_`, `~~취소선~~`을 선택한 글자나 다음 입력에 적용합니다. 직접 서식을 지우면 상위 서식으로 돌아갑니다. `Ctrl+Z`로 실행을 취소하세요.

### 후보 목록에서 설정값 고르기

![기존 매개변수의 자동 완성 목록을 열어 값을 고르고 확정하는 모습](docs/screenshots/completion.gif)

기존 값에 커서를 놓고 `Ctrl+Space`를 누르세요. 위아래 방향키로 후보를 고르고 `Enter`으로 확정합니다. **Edit → 자동 완성 확정 키**에서 `Tab`로 바꿀 수 있습니다. `font(size:14pt)`와 `font_size:14pt`는 같은 설정입니다.

**밑줄은 `Ctrl+U`로.** 기본 설정에서 `_단어_`는 밑줄, `__단어__`는 굵게 표시됩니다. 단어 중간에는 `앞<u>강조</u>뒤`처럼 씁니다. 표준 Markdown의 기울임꼴로 돌아가려면 **Markdown 문법** 설정에서 **밑줄 문자로 밑줄 표시**를 끄세요.

기존 문서에서 `_단어_`를 기울임꼴로 사용했다면 **상세 → 이전 기울임꼴 문법 변환**으로 문서 전체의 해당 표기를 `*단어*`로 바꿀 수 있습니다.

## 코드 구문 강조

![색상으로 구분한 TypeScript 코드와 kMark 색상 값 옆의 색상 견본](docs/screenshots/code.png)

첫 줄의 `typescript`가 언어를 지정합니다. `Ctrl+Space`로 언어나 코드 후보를 열고 `Enter`으로 확정하세요. kMark 설정에서는 키, 값, 괄호 깊이를 색상으로 구분하며 색상 값 옆에 견본이 표시됩니다.

````markdown
<!-- kmark font(size:13pt weight:bold) color:#117464 -->
TypeScript

```typescript
function total(prices: number[]): number {
  return prices.reduce((sum, price) => sum + price, 0)
}

console.log(total([450, 1200, 800])) // 2450
```
````

편집 영역부터 미리보기, 인쇄, 휴대용 HTML까지 구문 강조가 유지됩니다. 사이드바의 **코드 블록**에서 입력 보조를 설정하거나 단독으로 쓸 수 있는 `.tmLanguage.json` 파일을 오프라인으로 가져오세요.

## 표와 도해

### 표 크기를 고르고 단락을 나란히 배치하기

![격자에서 표의 행과 열 수를 선택한 뒤 단락을 가로로 배치하고 너비 비율을 조정하는 과정](docs/screenshots/layout.gif)

**삽입**을 열고 격자에서 표의 행과 열 수를 고르세요. 단락을 선택해 **가로 배치**를 적용하면 `ratio:1:2`처럼 좌우 너비의 비율을 지정할 수 있습니다.

`Tab`으로 다음 셀로 이동하고 오른쪽 클릭으로 행이나 열을 추가합니다. 표가 용지를 벗어나면 `table_fit:shrink`를 사용해 보세요.

### 코드를 고쳐 순서도 업데이트하기

![구문이 색상으로 구분된 Mermaid 코드를 편집하면 순서도가 바뀌는 모습](docs/screenshots/diagrams.gif)

아래 예제를 붙여 넣고 구문이 강조된 Mermaid 코드에서 공정 이름을 바꿔 보세요. 미리보기의 순서도도 함께 바뀝니다. 코드 블록으로 PlantUML과 Graphviz(`dot`) 도해도 그릴 수 있습니다.

````markdown
```mermaid
flowchart LR
  A[검수] --> B[포장]
```
````

첫 번째 표의 `ratio:1:2`는 두 번째 열을 첫 번째 열의 두 배 너비로 만듭니다. 세 열을 균등하게 나누려면 `ratio:1:1:1`, 첫 열 너비를 고정하려면 `ratio:80px:1:1`을 사용하세요. 아래 예제는 두 블록을 좌우로 배치합니다. 용지 보기에서 `layout:row`를 `layout:col`로 바꾸면 현재 페이지의 남은 공간을 위아래로 나누고 넘치는 내용을 자동으로 축소합니다.

```markdown
<!-- kmark { layout:row ratio:1:2 -->
검수

포장
<!-- kmark } -->
```

[A5 예제 열기](docs/ratio-example.md)

![남은 용지 높이를 위아래로 1 대 2로 나누고 시간 열을 82px로 고정한 예](docs/screenshots/ratio.png)

## 3D와 인쇄

### 3D 모델을 돌려 보고 동영상 재생하기

![미리보기에서 기어 두 개가 맞물린 3D 모델을 돌려 보고 범선 동영상을 재생하는 모습](docs/screenshots/media.gif)

Markdown 이미지 문법으로 모델과 동영상을 넣으면 미리보기에서 모델을 여러 각도로 살펴보고 동영상을 재생할 수 있습니다. 인쇄물에는 모델의 모습과 동영상의 한 장면이 표시됩니다.

데스크톱에서 `part.glb`와 `.md`를 같은 폴더에 두고 `![부품](part.glb)`을 입력합니다. 미리 보기에서 모델을 돌려 볼 수 있습니다.

![머리글과 페이지 번호가 있는 가로 용지 미리 보기](docs/screenshots/paper.png)

용지 미리 보기로 전환해 아래 예제를 확인하세요. `<!-- --- -->`를 한 줄에 단독으로 넣으면 페이지가 나뉩니다. `Ctrl+P`로 인쇄하거나 지원되는 환경에서 PDF로 저장합니다.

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
| 메뉴는 `Ctrl+Shift+B`, 굵게는 `Ctrl+B`입니다. `F2`를 누른 뒤 `K`를 눌러 단축키를 바꿉니다. macOS에서는 `Ctrl` 대신 `⌘`을 사용하세요. | `F1`을 누르면 별도 창이나 탭에서 같은 다섯 가지 언어로 도움말을 볼 수 있습니다. `Ctrl+K`로 검색한 뒤 예제를 복사하세요. |

**도움말 → kMark 정보**에서 버전과 제작자를 볼 수 있습니다. **업데이트 확인**을 누르면 GitHub에서 최신 데스크톱 정식 버전을 확인합니다. 업데이트는 직접 설치합니다.

## 데스크톱 파일 관리

- **메모로 시작하기.** 메뉴에서 시작 문서를 메모로 지정하고 저장 폴더를 선택합니다. 다음에 일반 실행하면 날짜와 시간으로 이름을 지은 폴더에 `.md`가 만들어집니다. 가져온 미디어도 같은 폴더에 저장됩니다. 저장된 메모는 이름이나 본문으로 검색합니다.
- **외부 변경 처리.** 편집하지 않은 파일은 자동으로 다시 읽습니다. 저장하지 않은 편집 내용이 있으면 외부 파일을 불러오거나, 현재 내용으로 덮어쓰거나, 취소할 수 있습니다.

## 참고 자료

아래 상세 문서는 일본어입니다. 앱 내 도움말은 한국어로 볼 수 있습니다.

[작업 안내](docs/usage.md) · [사용 설명서](Manual/kmark-user-manual.md) · [매개변수 목록](Manual/kmark-parameter-reference.md) · [이전 문법 변환](Manual/kmark-parameter-reference.md#旧記法からの移行)

[외부 API 및 MCP](docs/external-api-mcp.md) · [개발](docs/development.md) · [테스트](docs/testing.md) · [MIT 라이선스](LICENSE) · [타사 라이선스](THIRD-PARTY-NOTICES.md)

[이용약관 및 보증 안내](public/licenses/terms-ko.txt) · [개인정보 처리방침](public/licenses/privacy-ko.txt)

문서는 기기에서 편집합니다. 온라인 웹 앱을 사용하거나 문서의 외부 자료를 불러오면 네트워크 요청이 발생합니다.

## 아직 완성은 아닙니다.

kMark는 혼자 만들고 있습니다. 저도 아직 배우는 중이라 어딘가 조금 어색한 곳이 있을 겁니다.

그래도 최고의 글쓰기 도구를 만들고 싶습니다. 그래서 계속 고칩니다. 조금씩, 더 좋게요.
