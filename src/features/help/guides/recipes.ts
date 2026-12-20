import type { HelpTopic } from "../types.ts";

export const recipesTopics: readonly HelpTopic[] = [
  {
    id: "recipes",
    title: { ja: "文書例から始める", en: "Start with a complete example", zh: "从完整文档示例开始", ko: "완성된 문서 예제로 시작", vi: "Bắt đầu với ví dụ hoàn chỉnh" },
    body: {
      ja: `新規文書を開き、次の例を1つ挿入する。文章と数値を自分の内容に差し替え、\`Shift+F8\` で用紙表示にしてから保存する。

- [報告書](#recipes.report) — 結論、根拠、次の対応
- [仕様書](#recipes.spec) — 検査項目と合格基準
- [議事録](#recipes.minutes) — 決定事項、担当、期限
- [手順書](#recipes.procedure) — 操作、確認、再試行
- [プレゼン資料](#recipes.slides) — 横長3枚の発表`,
      en: `Insert one example into a new document. Replace the text and numbers with your own, then use \`Shift+F8\` to check paper view before saving.

- [Report](#recipes.report) — findings, evidence and next steps
- [Specification](#recipes.spec) — checks and acceptance criteria
- [Minutes](#recipes.minutes) — decisions, owners and deadlines
- [Procedure](#recipes.procedure) — actions, checks and recovery
- [Presentation](#recipes.slides) — three landscape slides`,
      zh: `新建文档并插入一个示例。替换文字和数据，按 \`Shift+F8\` 检查纸张视图后保存。

- [报告](#recipes.report) — 结论、依据和后续行动
- [规格书](#recipes.spec) — 检查项和验收标准
- [会议纪要](#recipes.minutes) — 决议、负责人和期限
- [操作规程](#recipes.procedure) — 步骤、检查和重试
- [演示文稿](#recipes.slides) — 三页横向幻灯片`,
      ko: `새 문서에 예제 하나를 삽입한다. 글과 수치를 바꾼 뒤 \`Shift+F8\`로 용지 보기를 확인하고 저장한다.

- [보고서](#recipes.report) — 결론, 근거, 후속 조치
- [사양서](#recipes.spec) — 검사 항목과 합격 기준
- [회의록](#recipes.minutes) — 결정 사항, 담당자, 기한
- [절차서](#recipes.procedure) — 작업, 확인, 재시도
- [발표 자료](#recipes.slides) — 가로형 슬라이드 세 장`,
      vi: `Chèn ví dụ vào tài liệu mới. Thay văn bản và số liệu, chuyển sang chế độ giấy rồi kiểm tra trước khi in.

- [Báo cáo](#recipes.report)
- [Đặc tả](#recipes.spec)
- [Biên bản](#recipes.minutes)
- [Quy trình](#recipes.procedure)
- [Trình chiếu](#recipes.slides)`,
    },
    keywords: ["サンプル", "文例", "テンプレート", "document", "samples", "templates", "示例", "예제"],
    related: ["start.templates", "recipes.report", "recipes.spec", "recipes.minutes", "recipes.procedure", "recipes.slides"],
  },
  {
    id: "recipes.report",
    parent: "recipes",
    title: { ja: "報告書を1枚にまとめる", en: "Prepare a one-page report", zh: "制作单页报告", ko: "한 장짜리 보고서 작성", vi: "Soạn báo cáo một trang" },
    body: {
      ja: `校正刷りの検品報告。結論を色付きの枠に入れ、その下に内訳と対応を並べる。印刷枚数を差し替えたら合計と合格率も計算し直す。用紙表示で1枚に収まるか確認する。`,
      en: `Report on a print inspection. Put the main finding in a tinted box, with counts and follow-up below. Recalculate totals and the acceptance rate when changing the counts. Check that the report fits on one sheet.`,
      zh: `这是印刷品检查报告。用彩色框标出结论，下方列明细与处理措施。替换印量后重新计算合计和合格率。在纸张视图中确认是否能放在一页内。`,
      ko: `인쇄물 검사 보고서다. 핵심 결론을 색상 상자에 넣고 아래에 수량과 조치를 쓴다. 인쇄 수량을 바꾸면 합계와 합격률도 다시 계산한다. 용지 한 장에 들어가는지 확인한다.`,
      vi: `Báo cáo kết quả kiểm tra bản in. Đặt kết luận chính trong khung màu, ghi số lượng và việc tiếp theo trong bảng. Kiểm tra toàn bộ nội dung nằm trên một trang.`,
    },
    keywords: ["報告書", "レポート", "inspection", "report", "报告", "보고서"],
    related: ["paper.headers", "formatting.layout", "writing.tables"],
    examples: [
      {
        code: `<!-- kmark page(size:A4 margin:18mm header:true(left:"Studio B" right:"12 Jun") number:bottom-right) -->
# Print inspection · Batch 27

<!-- kmark block_background:#e0f3ed color:#134c42 padding:4mm radius:2mm font(weight:bold size:13pt) -->
98% accepted. Reprint four covers before release.

## Inspection results

<!-- kmark width:100% table(cell_padding:2mm fit:shrink) -->
| Item | Checked | Accepted | Reprint |
| --- | ---: | ---: | ---: |
| Covers | 80 | 76 | 4 |
| Inserts | 120 | 120 | 0 |
| **Total** | **200** | **196** | **4** |

## Follow-up

The four covers have a streak along the left edge.
Mina will inspect the replacements by 15:00 and sign the release log.`,
        result: {
          ja: "200枚中196枚合格。結論を強調し、表で再印刷対象4枚を特定。",
          en: "The highlighted finding gives 196 of 200 accepted. The table identifies four covers for reprinting.",
          zh: "200 张中 196 张合格。高亮区域显示结论，表格指出需重印 4 张封面。",
          ko: "200장 중 196장이 합격했다. 강조된 결론 아래 표에서 재인쇄할 표지 4장을 확인한다.",
          vi: "Có 196 trong 200 bản đạt yêu cầu. Bảng cho biết bốn bìa cần in lại.",
        },
      },
    ],
  },
  {
    id: "recipes.spec",
    parent: "recipes",
    title: { ja: "仕様書に合格基準を明記する", en: "Write testable specifications", zh: "编写可验证的规格书", ko: "검사 기준이 있는 사양서 작성", vi: "Viết đặc tả có thể kiểm thử" },
    body: {
      ja: `展示用カードの寸法、許容差、測定法を1行ずつ対応させる。目次を本文の前、見出し番号を本文だけに指定する。基準を変えたら判定例も変更する。`,
      en: `Pair each card dimension with a tolerance and a measurement method. Place the contents list above the numbered sections. Update the acceptance example whenever the limits change.`,
      zh: `每行列出一项展卡尺寸、允许偏差和测量方法。将目录放在正文前，仅为正文章节编号。修改限值后同步更新判定示例。`,
      ko: `전시 카드 치수별로 허용 오차와 측정 방법을 한 줄에 정리한다. 목차는 본문 위에 두고 본문 제목에만 번호를 붙인다. 기준을 바꾸면 판정 예시도 바꾼다.`,
      vi: `Ghi dung sai và phương pháp đo cho từng kích thước thẻ. Đặt mục lục trước các phần được đánh số. Thêm ví dụ đạt và không đạt để làm rõ tiêu chí.`,
    },
    keywords: ["仕様書", "寸法", "spec", "requirements", "规格书", "사양서"],
    related: ["paper.toc", "writing.tables", "param.table_cell_padding"],
    examples: [
      {
        code: `<!-- kmark page(size:A4 margin:18mm footer:true(left:"CARD-04 · Rev B")) -->
# Gallery card

<!-- kmark toc:true toc_title:"Sections" toc_depth:2 -->

<!-- kmark { heading_number:true heading_number_depth:2 -->
# Dimensions

<!-- kmark width:100% table(cell(padding:1mm(x:2mm))) -->
| Feature | Target | Tolerance | Method |
| --- | ---: | ---: | --- |
| Width | 90 mm | ±0.5 mm | Caliper |
| Height | 55 mm | ±0.5 mm | Caliper |

# Acceptance

Measure five cards from each batch. Every measurement must fall within the stated limits.

## Example

A width of **90.4 mm** passes. A width of **90.6 mm** fails.
<!-- kmark } -->`,
        result: {
          ja: "目次と番号付きの検査項目。幅90.4 mmは合格、90.6 mmは不合格。",
          en: "A contents list precedes numbered sections. Widths of 90.4 mm and 90.6 mm illustrate a pass and a failure.",
          zh: "目录后是带编号的检查项。宽度 90.4 mm 合格，90.6 mm 不合格。",
          ko: "목차 다음에 번호가 붙은 검사 항목이 나온다. 너비 90.4mm는 합격, 90.6mm는 불합격이다.",
          vi: "Mục lục đứng trước các phần được đánh số. Chiều rộng 90,4 mm đạt, còn 90,6 mm không đạt.",
        },
      },
    ],
  },
  {
    id: "recipes.minutes",
    parent: "recipes",
    title: { ja: "議事録に決定と担当を残す", en: "Record meeting decisions and owners", zh: "记录会议决议和负责人", ko: "결정 사항과 담당자를 담은 회의록", vi: "Ghi quyết định và người phụ trách" },
    body: {
      ja: `会議の結論を先に書き、担当・作業・期限を表にまとめる。次回確認する項目は \`- [ ]\` で残し、完了時に \`- [x]\` に変える。`,
      en: `Lead with the decision. Put owners, tasks and deadlines in a table. Track follow-up with \`- [ ]\` and change it to \`- [x]\` when complete.`,
      zh: `先写决议，再将负责人、任务和截止日期列成表。用 \`- [ ]\` 记录待跟进事项，完成后改成 \`- [x]\`。`,
      ko: `결정 사항을 먼저 쓰고 담당자, 작업, 기한을 표로 정리한다. 다음에 확인할 일은 \`- [ ]\`로 남기고 완료하면 \`- [x]\`로 바꾼다.`,
      vi: `Mở đầu bằng quyết định. Ghi người phụ trách, công việc và thời hạn trong bảng. Dùng danh sách kiểm tra để theo dõi tiến độ.`,
    },
    keywords: ["議事録", "会議", "タスク", "minutes", "action", "items", "会议纪要", "회의록"],
    related: ["writing", "writing.tables", "formatting.styles"],
    examples: [
      {
        code: `<!-- kmark define:decision color:#165f50 font_weight:bold -->
# Exhibition planning · 8 May

**Present**  Hana, Leo, Mika

<!-- kmark use:decision -->
Decision — Open the exhibition on 24 May at 10:00.

## Actions

| Owner | Task | Due |
| --- | --- | --- |
| Hana | Confirm room booking | 9 May |
| Leo | Send poster proof | 12 May |
| Mika | Publish invitation | 15 May |

## Next review · 16 May

- [x] Agree on the opening date
- [ ] Check the invitation link
- [ ] Approve the final poster`,
        result: {
          ja: "決定を緑の太字で強調し、担当3件と未完了2件を分けて表示。",
          en: "The decision appears in bold green. The table lists three assignments, and two review items are unchecked.",
          zh: "决议以绿色粗体突出。表中有三项分工，下方有两项待检查。",
          ko: "결정 사항은 녹색 굵은 글씨다. 표에 담당 업무 세 건, 아래에 미완료 항목 두 건이 보인다.",
          vi: "Quyết định có chữ đậm màu xanh lục. Bảng có ba nhiệm vụ và hai mục chưa đánh dấu.",
        },
      },
    ],
  },
  {
    id: "recipes.procedure",
    parent: "recipes",
    title: { ja: "手順書に確認と復旧を入れる", en: "Write a procedure with a recovery step", zh: "编写含验证和恢复步骤的操作规程", ko: "확인 및 복구 절차가 있는 안내서", vi: "Viết quy trình kèm bước khôi phục" },
    body: {
      ja: `ポータブルHTML配布の例。操作の直後に合格条件を置き、失敗した場合の戻り先を明記する。配布前に添付一覧を確認する手順は省かない。`,
      en: `This example covers portable HTML delivery. State what to check after the actions and where to resume if a check fails. Include an attachment review before distribution.`,
      zh: `以分发便携 HTML 为例，在操作之后写明验收条件和失败时返回的位置。分发前保留附件检查步骤。`,
      ko: `휴대용 HTML 배포 절차 예제다. 작업 직후에 합격 기준을 쓰고 실패 시 어느 단계로 돌아갈지 지정한다. 배포 전 첨부 파일 검토 절차를 포함한다.`,
      vi: `Ví dụ hướng dẫn bàn giao HTML độc lập. Đặt cảnh báo trước các bước. Ghi rõ cách kiểm tra kết quả và cách xử lý khi thiếu tệp.`,
    },
    keywords: ["手順書", "操作手順", "procedure", "instructions", "howto", "操作规程", "절차서"],
    related: ["paper.portable", "writing.links", "troubleshooting"],
    examples: [
      {
        code: `# Publish the gallery guide

> [!IMPORTANT] Before exporting
> Review local links. Each linked file will become a downloadable attachment.

## Export

1. Save the guide and check all pictures in Preview.
2. Press \`F2\` then \`X\` in the desktop app.
3. Verify the attachment names and sizes.
4. Save the portable HTML as \`gallery-guide.html\`.

## Verify

Open the HTML on a second PC without a network connection.

- [ ] The cover photo appears.
- [ ] The floor plan downloads from the link.

> [!TIP] If the floor plan is missing
> Correct its file path in the source and repeat the export from step 1.`,
        result: {
          ja: "注意書き、4手順、確認2項目、欠落時の再実行方法の順に表示。",
          en: "A warning precedes four steps, two checks and a recovery tip for a missing file.",
          zh: "依次显示注意事项、四个步骤、两项检查和文件缺失时的重试方法。",
          ko: "주의 사항, 작업 네 단계, 확인 두 항목과 파일 누락 시 재시도 방법이 순서대로 표시된다.",
          vi: "Sau cảnh báo là bốn bước, hai mục kiểm tra và mẹo khôi phục tệp bị thiếu.",
        },
      },
    ],
  },
  {
    id: "recipes.slides",
    parent: "recipes",
    title: { ja: "プレゼン資料を3枚で作る", en: "Build a three-slide presentation", zh: "制作三页演示文稿", ko: "슬라이드 세 장으로 발표 자료 만들기", vi: "Tạo bài trình chiếu ba trang" },
    body: {
      ja: `\`page_size:16:9\` と明示改ページで、提案、根拠、次の行動に分ける。用紙表示で枚数を確認し、文字が次のページへ溢れたら文を短くする。サブウィンドウの **Fit All** と全画面で発表する。`,
      en: `Use \`page_size:16:9\` and explicit breaks for the proposal, evidence and next action. Check the page count in paper view and shorten text that spills over. Present with **Fit All** in a fullscreen preview window.`,
      zh: `用 \`page_size:16:9\` 和显式分页分隔提案、依据和下一步。到纸张视图检查页数，精简溢出的文字。在独立预览窗口选择 **Fit All**，全屏演示。`,
      ko: `\`page_size:16:9\`와 명시적 페이지 나누기로 제안, 근거, 다음 행동을 나눈다. 용지 보기에서 장수를 확인하고 다음 페이지로 넘친 문장은 줄인다. 별도 미리 보기 창에서 **Fit All**과 전체 화면을 사용해 발표한다.`,
      vi: `Dùng \`page_size:16:9\` và ngắt trang thủ công để tách đề xuất, bằng chứng và hành động tiếp theo. Áp dụng một kiểu chung cho ý chính trên mỗi trang.`,
    },
    keywords: ["プレゼン資料", "スライド", "16:9", "presentation", "slides", "演示文稿", "발표"],
    related: ["paper.subwindow", "paper.scope", "param.page_size"],
    examples: [
      {
        code: `<!-- kmark define:lead color:#12685b font_weight:bold font_size:24pt -->

<!-- kmark page(size:16:9 margin:14mm font_size:16pt number:bottom-right) -->
# Saturday studio

<!-- kmark use:lead -->
Open one extra session in June.

<!-- --- -->

# Demand

<!-- kmark use:lead -->
36 requests for 24 seats

Twelve visitors are waiting for a place.

<!-- --- -->

# Next step

<!-- kmark use:lead -->
Add 12 seats on 15 June.

Mika will confirm the room and email the waiting list by Friday.`,
        result: {
          ja: "用紙表示で横長3枚。各ページの要点に共通スタイルを使う。",
          en: "Paper view shows three landscape slides. A shared style highlights each main point.",
          zh: "纸张视图显示三页横向幻灯片，每页要点应用同一样式。",
          ko: "용지 보기에 가로형 슬라이드 세 장이 표시된다. 각 핵심 문구에 공통 스타일이 적용된다.",
          vi: "Chế độ giấy hiện ba trang chiếu ngang. Một kiểu chung làm nổi bật từng ý chính.",
        },
      },
    ],
  },
];
