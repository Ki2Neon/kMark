# 見本テンプレートの使い方と参照資料

12分野に各3種類。スライド8組と印刷物28種類を日本語・英語・簡体字中国語・韓国語・ベトナム語で収録。各言語で標準設定時に計71ページになる。すべて編集可能な Markdown で、見本を選んでも外部への通信は発生しない。

## 用途と用紙で選ぶ

ツールバーの **テンプレート → 見本** を開く。「スライド」「A3 横」「16:9 営業」「91×55」のように絞り込み、プレビュー下の矢印でページを確認する。全体が小さくて読みにくい場合は **幅に合わせる** を選ぶ。表のリンクは日本語版の原稿。

| 分野 | 見本1 | 見本2 | 見本3 |
| --- | --- | --- | --- |
| 総務 | [議事録](../src/features/templates/samples/ja/minutes.md) A4縦 | [社内報](../src/features/templates/samples/ja/newsletter.md) A5縦・4枚 | [新入社員説明会](../src/features/templates/samples/ja/orientation.md) 16:9横・4枚 |
| 経理 | [請求書](../src/features/templates/samples/ja/invoice.md) A4縦 | [経費精算書](../src/features/templates/samples/ja/expenses.md) B5縦 | [資金繰り表](../src/features/templates/samples/ja/cash-flow.md) A3横 |
| 営業 | [見積書](../src/features/templates/samples/ja/quote.md) A4縦 | [商品提案スライド](../src/features/templates/samples/ja/proposal.md) 16:9横・5枚 | [三つ折りリーフレット](../src/features/templates/samples/ja/leaflet.md) A4横・2枚 |
| IT | [要件定義書](../src/features/templates/samples/ja/requirements.md) A4縦・3枚 | [システム構成図](../src/features/templates/samples/ja/architecture.md) A3横 | [障害振り返り](../src/features/templates/samples/ja/outage.md) 16:9横・4枚 |
| 製造 | [図解作業標準書](../src/features/templates/samples/ja/standard-work.md) A3横 | [検査成績書](../src/features/templates/samples/ja/inspection.md) B5縦 | [品質改善発表](../src/features/templates/samples/ja/quality-review.md) 4:3横・5枚 |
| 建設 | [工程表](../src/features/templates/samples/ja/schedule.md) A3横 | [近隣工事案内](../src/features/templates/samples/ja/construction-notice.md) B5縦 | [工程会議資料](../src/features/templates/samples/ja/site-briefing.md) 16:9横・4枚 |
| 物流 | [荷札](../src/features/templates/samples/ja/shipping-label.md) 100×150 mm縦 | [納品書](../src/features/templates/samples/ja/delivery.md) A5横 | [入出荷フロー](../src/features/templates/samples/ja/warehouse-flow.md) B4横 |
| 小売 | [招待はがき](../src/features/templates/samples/ja/invitation.md) 100×148 mm縦 | [店頭POP](../src/features/templates/samples/ja/retail-pop.md) 1:1 | [売上分析](../src/features/templates/samples/ja/sales-analysis.md) 16:9横・4枚 |
| 飲食 | [メニュー](../src/features/templates/samples/ja/menu.md) A5縦・2枚 | [ショップカード](../src/features/templates/samples/ja/shop-card.md) 91×55 mm横 | [季節商品ポスター](../src/features/templates/samples/ja/seasonal-poster.md) B4縦 |
| 教育 | [学習プリント](../src/features/templates/samples/ja/worksheet.md) B5縦 | [授業スライド](../src/features/templates/samples/ja/lesson-slides.md) 4:3横・5枚 | [修了証書](../src/features/templates/samples/ja/certificate.md) A4横 |
| 医療・介護 | [申し送り記録](../src/features/templates/samples/ja/handover.md) A4横 | [面会案内](../src/features/templates/samples/ja/visiting.md) A5縦 | [近況報告カード](../src/features/templates/samples/ja/postcard.md) 148×100 mm横 |
| 研究 | [研究抄録](../src/features/templates/samples/ja/research.md) A4縦 | [学会ポスター](../src/features/templates/samples/ja/research-poster.md) A1縦 | [研究発表](../src/features/templates/samples/ja/research-talk.md) 16:9横・5枚 |

## 編集と印刷

- **新規作成** は現在の表示設定を維持する。編集後の寸法・余白・改ページは **用紙** で確認する。スライドは明示改ページで区切り、サブウィンドウの **Fit All** と全画面で発表できる。
- 三つ折りリーフレットの1枚目は外面、2枚目は内面。原寸で試し刷りし、折り位置と両面の上下を確認する。社内報は読み順で4ページを収録。冊子にする際は印刷側で面付けする。
- ショップカードは91×55 mm、学会ポスターは594×841 mm。特殊な判型は `page_size:custom` と幅・高さで指定した。印刷先が対応する用紙サイズと拡大縮小率を確認する。
- 授業スライドには内蔵動画、図解作業標準書には内蔵3Dモデルを配置した。画像・動画・モデルを差し替えるには該当の `dummy_*` 指定を置き換える。[内蔵素材の出典](../public/licenses/dummy-sources.txt)
- 人名・団体・金額・調査結果は架空の例。数値を変えたら合計・割合・図も更新する。提出先の指定様式や施設の手順は利用先で確認する。

## 参考にした項目

以下は既存の業務書類から引き継いだ項目の参考資料。見本の文章、数値、レイアウトは kMark 用に作成した。下記リンクを開いた場合は各機関のサイトに接続する。

| 見本 | 参考資料 | 項目 |
| --- | --- | --- |
| 議事録 | [欧州委員会 PM² Resources](https://pm2.europa.eu/pm2-resources_en) | 決定事項、担当、期限 |
| 請求書 | [OpenPeppol BIS Billing 3.0](https://docs.peppol.eu/poacc/billing/3.0/) | 請求先、発行元、明細、合計、支払期日 |
| 見積書 | [国連欧州経済委員会 UN/EDIFACT QUOTES D.02A](https://service.unece.org/trade/untdid/d02a/trmd/quotes_c.htm) | 見積番号、数量、単価、取引条件 |
| 障害振り返り | [Google The Site Reliability Workbook 第10章](https://sre.google/workbook/postmortem-culture/) | 影響、時系列、原因と改善策 |
| 工程会議資料 | [Caltrans Construction Manual](https://dot.ca.gov/programs/construction/construction-manual/section-5-0-conduct-of-the-work) | 現場の作業状況、関係者の確認事項 |
| 入出荷フロー | [GS1 EANCOM RECADV](https://www.gs1.org/sites/default/files/docs/eancom/s4/recadv.pdf) | 注文・出荷との対応、受領数量と差異 |

[見本一覧](../src/features/templates/samples.ts)の識別子は5言語共通。[ブラウザ試験](../tests/browser/editor/sample-templates.browser.test.ts)で件数・寸法・改ページ・素材の描画を確認する。
