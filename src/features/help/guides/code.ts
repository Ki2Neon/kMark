import type { HelpTopic } from "../types.ts";

export const codeTopics: readonly HelpTopic[] = [
  {
    id: "writing.code",
    parent: "writing",
    title: { ja: "コードブロックの色分けと入力支援", en: "Highlight code and use typing aids", zh: "代码块高亮与输入辅助", ko: "코드 블록 구문 강조와 입력 보조", vi: "Tô màu mã và hỗ trợ nhập" },
    body: {
      ja: `## 言語を指定する
1. 空行にバッククォートを3個、または \`~~~\` と入力する。続けて言語名の先頭を入力するか、\`Ctrl+Space\` で言語の候補を開く。下の例は \`typescript\`。言語名を途中から直すときも候補で名前全体を置き換えられる。
2. 候補を確定し、開始行の末尾で \`Enter\` を押す。**括弧の自動補完** がオンなら、不足している閉じ行を同じ記号で補う。開始行と閉じ行の間にコードを書く。
3. 編集欄とプレビューで色分けを確認する。色分けは[印刷](#paper.print)と[ポータブルHTML](#paper.portable)にも反映される。言語名がない場合、認識できない場合や非常に大きなブロックはプレーンテキストで表示する。プレビューで単色になるときは、ブロックに kMark の \`color\` 指定がないか確認する。

空行で \`Ctrl+Space\` を押し、\`code fence\` を選ぶと開始行と閉じ行を同時に挿入できる。言語名や別名の先頭を入力すると候補が絞り込まれる。候補を確定するか閉じてから、\`Tab\` でコードの入力位置へ移動する。

## 入力中に使うキー
- \`Ctrl+Space\` で対応言語のキーワードや、同じコードブロック内で使った名前を表示する。\`Enter\` で確定し、\`Esc\` で閉じる。[確定キーの設定](#formatting.input) で \`Tab\` に変更できる。
- 候補を閉じた状態で \`Tab\` は字下げ、\`Shift+Tab\` は字下げを戻す。\`Enter\` は次の行を自動で字下げする。対応する括弧や引用符、HTML の終了タグを補う。スニペットの入力欄がある間は \`Tab\` と \`Shift+Tab\` で欄を移動する。
- コメントにしたい行を選んで \`Ctrl+/\` を押す。もう一度で戻る。対応言語に合わせて TypeScript の \`//\`、Python の \`#\`、SQL の \`--\` などを使う。

## 入力支援を変える
サイドバーの **コードブロック** で **自動インデント**、**括弧の自動補完**、**コードの入力候補** を個別に切り替える。初期状態はすべてオン。自動候補をオフにしても \`Ctrl+Space\` で呼び出せる。補完の種類は言語によって異なる。`,
      en: `## Choose a language
1. On a blank line, type three backticks or \`~~~\`. Start typing a language name or press \`Ctrl+Space\` for suggestions. The example uses \`typescript\`. When editing an existing name, accept a suggestion to replace the whole name.
2. Accept the name and press \`Enter\` at the end of the opening line. With **Close brackets** on, the editor adds a matching closing line if needed. Write your code between the two lines.
3. Check the colors in Edit and Preview. Highlighting also appears in [print](#paper.print) and [portable HTML](#paper.portable). Very large blocks and blocks with a missing or unrecognized language appear as plain text. If Preview uses one color, check the block for a kMark \`color\` setting.

You can also press \`Ctrl+Space\` on a blank line and select \`code fence\`. Type the start of a language name or alias to narrow the list. Accept or dismiss the suggestion and press \`Tab\` to jump to the code area.

## Keys inside a block
- Press \`Ctrl+Space\` for supported keywords and names used in this block. Press \`Enter\` to accept or \`Esc\` to dismiss. You can switch the [accept key](#formatting.input) to \`Tab\`.
- With the list closed, use \`Tab\` to indent and \`Shift+Tab\` to outdent. \`Enter\` indents the next line. The editor closes supported brackets, quotes and HTML tags. While filling in a snippet, \`Tab\` and \`Shift+Tab\` move between fields.
- Select lines and press \`Ctrl+/\` to toggle comments in supported languages. The marker follows the language, such as \`//\` in TypeScript, \`#\` in Python or \`--\` in SQL.

## Adjust typing aids
In **Code blocks** in the sidebar, set **Auto indent**, **Close brackets** and **Code suggestions** independently. All three start on. You can still use \`Ctrl+Space\` when automatic suggestions are off. Available completions vary by language.`,
      zh: `## 选择语言
1. 在空行中输入三个反引号或 \`~~~\`。继续输入语言名称的开头，或按 \`Ctrl+Space\` 打开语言候选列表。下例使用 \`typescript\`。在已有名称的中间编辑时，确认候选项会替换整个名称。
2. 确认语言后，在起始行末尾按 \`Enter\`。开启 **自动闭合括号** 后，编辑器会用相同的符号补齐缺少的结束行。在两行之间编写代码。
3. 在编辑区和预览中查看高亮效果。[打印](#paper.print)和[便携 HTML](#paper.portable) 也会保留高亮。未指定语言、无法识别语言或代码块过大时，代码按纯文本显示。如果预览中只有一种颜色，请检查该块是否指定了 kMark 的 \`color\`。

也可以在空行中按 \`Ctrl+Space\`，选择 \`code fence\` 同时插入起始行和结束行。输入语言名并关闭候选列表，按 \`Tab\` 跳到代码输入位置。

## 代码块中的按键
- 按 \`Ctrl+Space\` 查看支持的关键字及当前代码块中使用过的名称。按 \`Enter\` 确认，按 \`Esc\` 关闭列表。也可以将[确认键](#formatting.input)改为 \`Tab\`。
- 列表关闭时，按 \`Tab\` 增加缩进，按 \`Shift+Tab\` 减少缩进。\`Enter\` 会自动缩进下一行。编辑器会补齐支持的括号、引号和 HTML 结束标签。填写代码片段时，用 \`Tab\` 和 \`Shift+Tab\` 在字段之间移动。
- 选中代码行，按 \`Ctrl+/\` 添加或移除注释。支持此操作的语言会使用对应的符号，例如 TypeScript 的 \`//\`、Python 的 \`#\` 或 SQL 的 \`--\`。

## 调整输入辅助
在侧边栏的 **代码块** 下分别设置 **自动缩进**、**自动闭合括号** 和 **代码补全**。三项默认开启。关闭自动候选后，仍可按 \`Ctrl+Space\` 手动调用。补全内容因语言而异。`,
      ko: `## 언어 선택하기
1. 빈 줄에 백틱 세 개 또는 \`~~~\`를 입력한다. 이어서 언어 이름의 앞 글자를 입력하거나 \`Ctrl+Space\`로 언어 후보를 연다. 아래 예제는 \`typescript\`를 사용한다. 기존 언어 이름 중간에서 후보를 확정해도 이름 전체가 바뀐다.
2. 언어를 확정하고 시작 줄 끝에서 \`Enter\`를 누른다. **괄호 자동 닫기**가 켜져 있고 닫는 줄이 없으면 같은 기호로 자동 완성된다. 두 줄 사이에 코드를 작성한다.
3. 편집 영역과 미리보기에서 색상을 확인한다. [인쇄](#paper.print)와 [휴대용 HTML](#paper.portable)에도 구문 강조가 적용된다. 언어 이름이 없거나 인식할 수 없는 경우 또는 코드 블록이 너무 큰 경우 일반 텍스트로 표시한다. 미리보기에 한 가지 색만 보이면 해당 블록에 kMark \`color\` 설정이 있는지 확인한다.

빈 줄에서 \`Ctrl+Space\`를 누르고 \`code fence\`를 선택해 시작 줄과 닫는 줄을 함께 넣을 수도 있다. 언어 이름을 입력하고 후보를 닫은 뒤 \`Tab\`으로 코드 입력 위치로 이동한다.

## 코드 블록 안의 키
- \`Ctrl+Space\`를 누르면 지원하는 키워드와 같은 코드 블록에서 쓴 이름이 후보로 표시된다. \`Enter\`으로 확정하고 \`Esc\`로 목록을 닫는다. [확정 키](#formatting.input)를 \`Tab\`로 변경할 수 있다.
- 목록이 닫힌 상태에서 \`Tab\`은 들여쓰기, \`Shift+Tab\`은 내어쓰기다. \`Enter\`로 다음 줄을 자동으로 들여쓴다. 지원하는 괄호와 따옴표, HTML 닫는 태그가 자동 완성된다. 코드 조각을 작성하는 동안 \`Tab\`과 \`Shift+Tab\`으로 입력란 사이를 이동한다.
- 줄을 선택하고 \`Ctrl+/\`를 눌러 주석을 추가하거나 해제한다. 지원하는 언어에 맞춰 TypeScript는 \`//\`, Python은 \`#\`, SQL은 \`--\` 등을 쓴다.

## 입력 보조 조정하기
사이드바의 **코드 블록**에서 **자동 들여쓰기**, **괄호 자동 닫기**, **코드 자동 완성**을 따로 설정한다. 처음에는 모두 켜져 있다. 자동 후보를 꺼도 \`Ctrl+Space\`로 목록을 열 수 있다. 완성할 수 있는 항목은 언어마다 다르다.`,
      vi: `## Chọn ngôn ngữ
Mở khối mã bằng ba dấu huyền ngược hoặc ba dấu ngã trên một dòng trống. Gõ tên ngôn ngữ ngay sau đó, chọn gợi ý rồi xuống dòng. Đóng khối bằng cùng dấu phân cách.

Trong **Khối mã**, bật **Tự động thụt lề**, **Tự đóng ngoặc** và **Gợi ý mã** theo nhu cầu. Thử nhập một phần tên biến đã khai báo trong khối.

Xem [Gợi ý](#formatting.input), [In](#paper.print) và [HTML độc lập](#paper.portable).`,
    },
    keywords: ["コードブロック", "ハイライト", "字下げ", "言語", "Ctrl+Space", "Ctrl+/", "Tab", "code", "fence", "autocomplete", "indent", "代码", "코드"],
    related: ["writing.code.languages", "formatting.input", "media.diagrams", "paper.print", "paper.portable"],
    examples: [
      {
        code: `~~~typescript
function total(prices: number[]) {
  return prices.reduce((sum, price) => sum + price, 0)
}
~~~`,
        result: {
          ja: "関数 total を TypeScript として色分けする。文書に挿入し、関数内に pri と入力して prices の候補を試す。",
          en: "The total function uses TypeScript highlighting. Insert the example and type pri inside the function to try completing prices.",
          zh: "函数 total 会按 TypeScript 语法高亮。插入示例，在函数中输入 pri，尝试补全 prices。",
          ko: "total 함수에 TypeScript 구문 강조가 적용된다. 예제를 삽입한 뒤 함수 안에 pri를 입력하여 prices 자동 완성을 시험해 본다.",
          vi: "Hàm total được tô màu theo TypeScript. Chèn ví dụ rồi gõ pri trong hàm để thử hoàn thành prices.",
        },
      },
    ],
  },
  {
    id: "writing.code.languages",
    parent: "writing.code",
    title: { ja: "言語を探す・TextMate 文法を追加する", en: "Find languages and import TextMate grammars", zh: "查找语言与导入 TextMate 语法", ko: "언어 검색과 TextMate 문법 가져오기", vi: "Tìm ngôn ngữ và nhập ngữ pháp TextMate" },
    body: {
      ja: `## 使える言語を調べる
サイドバーの **コードブロック** で **言語を検索** を使い、名前や別名から対象言語を探す。Shiki と CodeMirror の対応言語を利用できる。開始行の言語名で色分けを選ぶ。\`kmark\` なら設定をコード例として表示する。\`mermaid\`、\`plantuml\`、\`dot\` はプレビューで[図](#media.diagrams)になる。

## 言語別に字下げを設定する
検索結果から言語を選ぶと、**色分け** と **コードの入力支援** の対応状況が分かる。**この言語のインデント** でスペースかタブを選び、幅を 1〜8 で指定する。既存のコードから字下げを判定できればその形式を優先し、判定できなければ言語別の設定、次に言語の既定値を使う。上書きを外すには **自動判定に戻す**。

## 色分けの規則を追加する
1. 下の JSON だけをコピーし、プレーンテキストで \`demo.tmLanguage.json\` に保存する。
2. **TextMate 文法を追加** を押してファイルを開く。\`scopeName\` が \`source.kmdemo\` なので、言語名は \`kmdemo\` になる。検索で登録を確認する。
3. 2つ目の例を文書に挿入し、\`READY\` と \`WAIT\` の色を確認する。追加されるのは色分けの規則。入力候補の内容や字下げ規則は言語によって異なる。

## ファイルと保存先
- 単独で使える \`.tmLanguage.json\` または \`.json\` を1ファイルずつ指定する。上限は 1 MiB。\`scopeName\` と \`patterns\` が必須。\`$self\`、\`$base\`、\`#rule\` などの内部参照を使う。外部文法の参照やスクリプトは使えない。
- 文法はこの端末に保存される。原稿の \`.md\` を別の端末で編集するときは、同じ文法も追加する。登録済みの識別子や別名と重複する文法は追加できない。
- 文法を一時停止するには **この文法を有効にする** をオフにする。**文法を削除** は言語別の字下げ設定も削除する。更新前に元のファイルを保管し、削除を確認してから新版を取り込む。`,
      en: `## Find a language
In the sidebar, open **Code blocks** and use **Search languages** to look up a name or alias. The list includes languages supported by Shiki and CodeMirror. Put the name on the opening line. Use \`kmark\` to display settings as sample code. The preview renders \`mermaid\`, \`plantuml\` and \`dot\` as [diagrams](#media.diagrams).

## Set indentation by language
Select a search result to check **Highlighting** and **Editing support**. Under **Indentation for this language**, choose spaces or tabs and set the width from 1 to 8. The editor first tries to match the existing indentation, then uses your language setting, then the language default. Choose **Restore automatic detection** to remove the override.

## Add highlighting rules
1. Copy just the JSON from the first example and save it as a plain text file named \`demo.tmLanguage.json\`.
2. Choose **Add TextMate grammar** and open the file. The \`scopeName\` of \`source.kmdemo\` gives it the language name \`kmdemo\`. Search for it to check the import.
3. Insert the second example in a document to see \`READY\` and \`WAIT\` highlighted. A grammar supplies highlighting rules. Completions and indentation depend on the language.

## File requirements and storage
- Import a self-contained \`.tmLanguage.json\` or \`.json\` file up to 1 MiB. It needs \`scopeName\` and \`patterns\`. Use internal references such as \`$self\`, \`$base\` or \`#rule\`. External grammar references and scripts are unsupported.
- Grammars stay on this device. To edit your \`.md\` elsewhere, import the grammar on that device too. IDs and aliases must be unique.
- Turn off **Enable this grammar** to pause it. **Remove grammar** also removes its indentation settings. To update an import, keep the file, confirm removal of the old grammar, then import the new version.`,
      zh: `## 查找语言
在侧边栏打开 **代码块**，用 **搜索语言** 按名称或别名查找。列表包含 Shiki 和 CodeMirror 支持的语言。在起始行写入语言名即可选择高亮方式。\`kmark\` 会将设置作为代码示例显示。\`mermaid\`、\`plantuml\` 和 \`dot\` 在预览中会显示为[图表](#media.diagrams)。

## 按语言设置缩进
在搜索结果中选择语言，查看 **语法高亮** 和 **编辑辅助** 的支持情况。在 **此语言的缩进** 中选择空格或制表符，宽度可设为 1 至 8。编辑器优先沿用已有代码的缩进。无法判断时，先采用该语言的设置，再采用语言默认值。点击 **恢复自动检测** 可移除手动设置。

## 添加高亮规则
1. 只复制下方第一个示例中的 JSON，将其保存为纯文本文件 \`demo.tmLanguage.json\`。
2. 点击 **添加 TextMate 语法** 并打开该文件。\`scopeName\` 为 \`source.kmdemo\`，所以语言名是 \`kmdemo\`。搜索该名称，确认已导入。
3. 将第二个示例插入文档，查看 \`READY\` 和 \`WAIT\` 的高亮效果。导入的语法提供高亮规则。代码补全和缩进规则因语言而异。

## 文件要求与保存位置
- 导入可独立使用的 \`.tmLanguage.json\` 或 \`.json\` 文件。每个文件上限为 1 MiB，必须包含 \`scopeName\` 和 \`patterns\`。可使用 \`$self\`、\`$base\` 或 \`#rule\` 等内部引用。不支持外部语法引用或脚本。
- 语法保存在本机。在其他设备上编辑 \`.md\` 时也要导入相同的语法。标识符和别名不能重复。
- 关闭 **启用此语法** 可暂时停用它。**删除语法** 也会删除对应的缩进设置。要更新语法，请保留源文件，确认删除旧语法后再导入新版。`,
      ko: `## 지원 언어 찾기
사이드바의 **코드 블록**에서 **언어 검색**으로 이름이나 별칭을 찾는다. Shiki와 CodeMirror에서 지원하는 언어가 목록에 표시된다. 시작 줄에 언어 이름을 적으면 해당 구문에 맞춰 강조된다. \`kmark\`는 설정을 코드 예제로 표시한다. \`mermaid\`, \`plantuml\`, \`dot\`는 미리보기에서 [다이어그램](#media.diagrams)으로 표시된다.

## 언어별 들여쓰기 설정하기
검색 결과에서 언어를 선택해 **구문 강조**와 **편집 지원**을 확인한다. **이 언어의 들여쓰기**에서 공백 또는 탭을 선택하고 너비를 1~8로 정한다. 기존 코드의 들여쓰기를 우선 적용하며, 감지할 수 없으면 언어별 설정과 언어 기본값 순서로 적용한다. **자동 감지로 복원**으로 직접 설정한 값을 지운다.

## 구문 강조 규칙 추가하기
1. 첫 번째 예제에서 JSON만 복사하여 \`demo.tmLanguage.json\`이라는 일반 텍스트 파일로 저장한다.
2. **TextMate 문법 추가**를 눌러 파일을 연다. \`scopeName\`이 \`source.kmdemo\`이므로 언어 이름은 \`kmdemo\`가 된다. 이 이름을 검색해 등록을 확인한다.
3. 문서에 두 번째 예제를 삽입하고 \`READY\`와 \`WAIT\`의 색을 확인한다. 가져온 문법은 구문 강조 규칙을 제공한다. 자동 완성과 들여쓰기 규칙은 언어마다 다르다.

## 파일 요건과 저장 위치
- 단독으로 사용할 수 있는 \`.tmLanguage.json\` 또는 \`.json\` 파일을 가져온다. 파일당 최대 1MiB이며 \`scopeName\`과 \`patterns\`가 필수다. \`$self\`, \`$base\`, \`#rule\` 같은 내부 참조를 쓴다. 외부 문법 참조와 스크립트는 지원하지 않는다.
- 문법은 이 기기에 저장된다. 다른 기기에서 \`.md\`를 편집하려면 같은 문법을 그 기기에도 추가한다. 식별자와 별칭은 중복될 수 없다.
- **이 문법 사용**을 끄면 잠시 사용을 중지한다. **문법 삭제**는 해당 언어의 들여쓰기 설정도 지운다. 갱신하려면 원본 파일을 보관하고 이전 문법 삭제를 확인한 다음 새 파일을 가져온다.`,
      vi: `## Tìm ngôn ngữ
Mở **Khối mã** → **Tìm ngôn ngữ**. Nhập tên, ID hoặc bí danh. Kiểm tra riêng **Tô màu cú pháp** và **Hỗ trợ soạn mã**.

## Thiết lập theo ngôn ngữ
Trong **Thụt lề cho ngôn ngữ này**, chọn tab hoặc dấu cách và đặt độ rộng. Chọn **Khôi phục tự động nhận diện** để bỏ thiết lập riêng.

## Thêm ngữ pháp
Lưu ví dụ JSON vào tệp cục bộ không quá 1 MiB. Chọn **Thêm ngữ pháp TextMate**, mở tệp và chọn **Bật ngữ pháp này**. Không dùng tham chiếu bên ngoài hoặc ID trùng. **Xóa ngữ pháp** cũng xóa thiết lập thụt lề đi kèm. Xem [Sơ đồ](#media.diagrams).`,
    },
    keywords: ["TextMate", "tmLanguage", "Shiki", "CodeMirror", "言語を検索", "オフライン", "grammar", "offline", "语法", "문법"],
    related: ["writing.code", "formatting.input", "media.diagrams"],
    examples: [
      {
        code: `{
  "name": "kMark Demo",
  "scopeName": "source.kmdemo",
  "patterns": [
    { "match": "READY|WAIT", "name": "keyword.control.kmdemo" }
  ]
}`,
        render: false,
        result: {
          ja: "READY と WAIT をキーワードとして扱う文法。ファイルには JSON だけを保存する。",
          en: "A grammar that recognizes READY and WAIT as keywords. Save only the JSON in the file.",
          zh: "该语法将 READY 和 WAIT 识别为关键字。文件里只需保存 JSON。",
          ko: "READY와 WAIT를 키워드로 인식하는 문법이다. 파일에는 JSON만 저장한다.",
          vi: "Ngữ pháp nhận dạng READY và WAIT là từ khóa. Chỉ lưu nội dung JSON vào tệp.",
        },
      },
      {
        code: `~~~kmdemo
READY
WAIT
~~~`,
        result: {
          ja: "文法を追加した端末で READY と WAIT に色が付く。追加前はプレーンテキストになる。",
          en: "READY and WAIT are highlighted on a device with the grammar installed. Before import, this block is plain text.",
          zh: "已导入该语法的设备会高亮显示 READY 和 WAIT。导入前显示为纯文本。",
          ko: "문법을 추가한 기기에서 READY와 WAIT가 강조된다. 가져오기 전에는 일반 텍스트로 표시된다.",
          vi: "READY và WAIT được tô màu trên thiết bị đã cài ngữ pháp. Trước khi nhập, đây là văn bản thường.",
        },
      },
    ],
  },
];
