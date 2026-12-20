import type { HelpTopic } from "../types.ts";

export const supportTopics: readonly HelpTopic[] = [
  {
    id: "troubleshooting",
    title: { ja: "表示や編集に困ったとき", en: "Troubleshoot editing and preview", zh: "编辑和预览问题排查", ko: "편집 및 미리 보기 문제 해결", vi: "Khắc phục lỗi soạn thảo và xem trước" },
    body: {
      ja: `## 書式が付かない、範囲が広すぎる
1. 直前の単発指定と本文の間の空行を消す。用紙設定を含むコメントの後にスタイル定義を置いている場合は、定義を先に書く。
2. **詳細** で対象を確認し、キー・単位・閉じ括弧の警告を調べる。範囲は開始と終了の両方が必要。コードフェンスや設定内のコメントに入っていないか確認する。
3. 予期せぬ書式は **指定を削除** で継承状態を確認する。旧ファイルは [旧記法の移行](#formatting.migration) を参照。

## プレビューが違う
- 白紙なら \`F8\` で表示状態を確認し、通常表示で最小の段落を試す。余白やページ番号は **用紙** で見る。
- 画像が欠けたら文書の保存先と相対パスを調べる。3Dは依存ファイルと変換エラーを調べ、同じ行の複数のモデルは行を分ける。図だけならコードフェンスの言語と図の文法を確認する。
- 外部更新と編集が競合したら、残したい内容を別名保存してから再読込する。ヘルプから挿入できない場合は文書の切替を確認し、例をコピーして使う。`,
      en: `## Formatting has no effect or extends too far
1. Remove blank lines between a single-block directive and its target. Put style definitions before a standalone paper directive.
2. Check the target in **More** and inspect warnings for keys, units and closing delimiters. A range needs both ends. Check whether the text is inside a code fence or a settings comment.
3. Use **Remove setting** to inspect the inherited formatting. For older files see [migration](#formatting.migration).

## The preview differs from the source
- Check preview visibility with \`F8\`. Try a short paragraph in normal view. Switch to **Paper** for margins and page numbers.
- For missing images, check the saved document folder and paths. For 3D, check dependencies and conversion errors and put each model on its own line. For diagrams, check the fence label and diagram syntax.
- If an external edit conflicts with yours, save a separate copy before reloading. If example insertion is unavailable after switching documents, copy the example and paste it into the intended document.`,
      zh: `## 格式未生效或范围过大
1. 删除单块指令与目标之间的空行。把样式定义放在单独的纸张指令之前。
2. 在详细中确认目标，并检查键名、单位和闭合符号警告。范围必须有起点和终点。确认文字是否位于代码围栏或设置注释中。
3. 删除单项设置以检查继承的格式。旧文件请参阅 [迁移旧写法](#formatting.migration)。

## 预览与预期不同
- 按 \`F8\` 检查预览是否可见。在普通视图尝试简短段落。页边距和页码需到纸张视图查看。
- 图片缺失时检查已保存文档的目录和路径。三维模型需检查依赖文件和转换错误，并将每个模型放在单独一行。图表异常时检查代码围栏的语言和图表语法。
- 外部修改与本地编辑冲突时，先另存一份再重新载入。若切换文档后无法插入示例，请复制后粘贴至目标文档。`,
      ko: `## 서식이 적용되지 않거나 범위가 너무 넓을 때
1. 단일 블록 지시문과 대상 사이의 빈 줄을 지운다. 단독 용지 지정 앞에 스타일 정의를 둔다.
2. 상세에서 대상을 확인하고 키, 단위, 닫는 기호 경고를 살핀다. 범위는 시작과 끝이 필요하다. 코드 블록이나 설정 주석 안에 들어갔는지도 확인한다.
3. 해당 설정을 삭제해 상속된 서식을 확인한다. 이전 파일은 [표기 변환](#formatting.migration)을 참조한다.

## 미리 보기가 다를 때
- \`F8\`로 미리 보기 표시 여부를 확인한다. 일반 보기에서 짧은 단락으로 시험한다. 여백과 번호는 용지 보기에서 확인한다.
- 이미지가 없으면 저장한 문서의 폴더와 경로를 확인한다. 3D는 의존 파일과 변환 오류를 확인하고 모델마다 줄을 나눈다. 다이어그램은 코드 블록의 언어명과 문법을 확인한다.
- 외부 수정과 편집 내용이 충돌하면 다른 이름으로 복사본을 저장하고 다시 불러온다. 문서 전환 후 예제를 삽입할 수 없으면 복사해서 원하는 문서에 붙여넣는다.`,
      vi: `## Định dạng không có hiệu lực hoặc lan sang đoạn sau
Bỏ dòng trống giữa chỉ thị đơn và khối. Kiểm tra dấu đóng phạm vi, tên khóa, đơn vị và cảnh báo. Với tài liệu cũ, xem [Chuyển đổi cú pháp](#formatting.migration).

## Bản xem trước khác mã nguồn
Kiểm tra chế độ xem, khổ giấy và phông chữ. Nếu thiếu ảnh, hãy kiểm tra vị trí tệp và thư mục cơ sở của đường dẫn tương đối. Thử riêng khối gây lỗi trong tài liệu trống.`,
    },
    keywords: ["困ったとき", "エラー", "警告", "消えた", "FAQ", "errors", "missing", "conflict", "troubleshooting", "故障", "오류"],
    related: ["start.files", "formatting.input", "formatting.migration", "media.conversion", "media.diagrams", "paper.print"],
  },
  {
    id: "shortcuts",
    title: { ja: "ショートカット一覧と割り当て", en: "Keyboard shortcuts and bindings", zh: "快捷键列表和分配", ko: "단축키 목록과 할당", vi: "Phím tắt và cách gán" },
    body: {
      ja: `説明書のキー表記は既定値。現在の割り当てはこのページの一覧で確認できる。\`Ctrl+B\` など同時押しの主な操作は macOS では \`⌘\` を使う。

- **2段階の操作**　\`F2\` を押して離し、3秒以内に次のキーを押す。\`H\` は説明書、\`K\` はショートカット設定。\`Esc\` または3秒の待機で中断する。説明書は \`F1\` でも開く。
- **追加**　\`F2\` → \`K\` で操作名やキーを検索し **＋ 追加**。使うキーを押して確定する。1操作に複数割り当てられる。
- **重複**　競合する操作を確認し、以前の割り当てを外して再割り当てするか、キャンセルする。
- **解除と復元**　キーごとに解除できる。**既定** はその操作だけ、**すべて既定に戻す** は追加と解除を全件取り消す。`,
      en: `This guide quotes the defaults. The list on this page shows your current bindings. Common shortcuts such as \`Ctrl+B\` use \`⌘\` on macOS.

- **Two steps** — Press and release \`F2\`. Press the next key within three seconds. \`H\` opens help and \`K\` opens keyboard settings. Press \`Esc\` or wait three seconds to cancel. \`F1\` also opens help.
- **Add** — Press \`F2\` then \`K\`, search by command or key, choose **Add**, press the desired keys and confirm. A command can have several bindings.
- **Conflict** — Review the other command. Reassigning removes its conflicting binding. Cancel to keep it.
- **Remove or restore** — Remove a single binding, use **Default** for one command or **Restore all defaults** to undo all additions and removals.`,
      zh: `说明书中使用默认快捷键。本页列表显示当前分配。macOS 中 \`Ctrl+B\` 等常用组合键使用 \`⌘\`。

- **两步按键**　按下并松开 \`F2\`，在三秒内按下一键。\`H\` 打开说明书，\`K\` 打开快捷键设置。按 \`Esc\` 或等待三秒可取消。也可用 \`F1\` 打开说明书。
- **添加**　依次按 \`F2\` 和 \`K\`，按操作名或按键搜索，选择 **添加**，按下所需键并确认。一项操作可分配多个快捷键。
- **冲突**　核对冲突操作。重新分配会移除原有冲突绑定，取消可保留原绑定。
- **移除与恢复**　可以逐个移除。**默认** 只恢复当前操作，**还原所有默认值** 会撤销所有添加和移除。`,
      ko: `설명서의 키는 기본값이다. 이 페이지 목록에서 현재 할당을 확인한다. macOS에서는 \`Ctrl+B\` 같은 주요 조합에 \`⌘\`를 쓴다.

- **두 단계 입력**　\`F2\`를 눌렀다 떼고 3초 이내에 다음 키를 누른다. \`H\`는 설명서, \`K\`는 단축키 설정이다. \`Esc\`를 누르거나 3초 기다리면 취소된다. \`F1\`로도 설명서를 연다.
- **추가**　\`F2\` 다음 \`K\`를 누르고 명령 이름 또는 키로 검색한다. **추가**를 선택하고 사용할 키를 눌러 확정한다. 한 작업에 여러 키를 지정할 수 있다.
- **충돌**　충돌한 작업을 확인한다. 다시 할당하면 기존 할당이 해제된다. 유지하려면 취소한다.
- **해제와 복원**　키별로 해제할 수 있다. **기본값**은 해당 작업만 복원하고 **모두 기본값으로 복원**는 추가와 해제를 모두 되돌린다.`,
      vi: `Hướng dẫn dùng phím mặc định. Danh sách trên trang này hiển thị phím đang gán. Mở **Phím tắt bàn phím** để tìm lệnh hoặc tổ hợp phím. Chọn **Ghi phím tắt** rồi nhấn một hoặc hai tổ hợp theo thứ tự. Kiểm tra xung đột trước khi gán lại. Nhấn \`Esc\` để hủy.`,
    },
    keywords: ["F1", "F2", "キーボード", "ショートカット", "設定", "割り当て", "keyboard", "shortcuts", "keybindings", "快捷键", "단축키"],
    related: ["start", "start.edit", "formatting.input", "writing.tables"],
  },
];
