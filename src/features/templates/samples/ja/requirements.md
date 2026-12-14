<!-- kmark { page(size:A4 direction:vertical margin:17mm font_size:11pt) -->
<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 閲覧席予約システム　　 /　　 01  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 要件定義書

<!-- kmark color:#5e448c font_size:10pt -->
2026年6月12日　 ·　 記入例　　 /　　 **担当**　 森

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:13pt padding:5mm -->
**目的**\
3か所の窓口で同じ席を案内する事故を防ぎ、空席を1画面で確認できるようにする。

<!-- kmark color:#5e448c font_size:14pt -->
## 01　対象者と責任

<!-- kmark width:100% ratio:3:6:4 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| 役割 | 業務 | 確認者 |
| --- | --- | --- |
| 受付 | 空席検索・登録・取消 | 中野 |
| 責任者 | 日次集計と例外対応 | 岡 |
| 運用 | 端末登録と復旧訓練 | 森 |

<!-- kmark color:#5e448c font_size:14pt -->
## 02　対象範囲

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:11pt padding:4mm -->
**対象**\
当日利用、40席、受付3台、予約番号の発行

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
**対象外**\
翌日予約、料金決済、会員登録
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 03　前提

席番号は A01〜D10。利用枠は午前・午後の2種類。各端末は同じ予約台帳を参照する。

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 閲覧席予約システム　　 /　　 02  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 機能と業務ルール

<!-- kmark color:#5e448c font_size:14pt -->
## 04　受付の流れ

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**01　空席検索**

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10.5pt padding:3mm -->
**02　予約確定**

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**03　番号発行**
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 05　機能一覧

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 要件 | 受入条件 |
| --- | --- | --- |
| F-01 | 空席検索 | 選択した時間帯の空席だけを席番号順に表示。 |
| F-02 | 予約登録 | 同じ席と時間帯で同時登録しても成功は1件。 |
| F-03 | 取消 | 番号で取り消すと該当枠が予約可能になる。 |
| F-04 | 日次集計 | 午前・午後別に確定数と空席数を集計。 |

<!-- kmark color:#5e448c font_size:14pt -->
## 06　競合が起きたら

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
先に確定した予約を残す。後の端末には「予約済み」と最新の空席を表示する。

<!-- kmark color:#5e448c font_size:14pt -->
## 07　記録項目

予約番号・利用日・時間帯・席番号・状態・更新時刻。氏名や連絡先は収集しない。

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 閲覧席予約システム　　 /　　 03  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 品質と受入判定

<!-- kmark color:#5e448c font_size:14pt -->
## 08　測定基準

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 要件 | 測定方法と合格値 |
| --- | --- | --- |
| Q-01 | 応答時間 | 3端末で合計100回検索し、95回以上が2秒以内。 |
| Q-02 | 復旧 | 訓練環境で再起動し、確定済み予約10件を照合。 |

<!-- kmark color:#5e448c font_size:14pt -->
## 09　受入試験

<!-- kmark width:100% ratio:2:4:6:2 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 対応要件 | 確認内容 | 担当 |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | 空席一覧と応答時間 | 中野 |
| T-02 | F-02 / Q-02 | 同時予約と再起動 | 森 |
| T-03 | F-03 / F-04 | 取消後の日次集計 | 岡 |

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:12pt padding:4mm -->
**承認条件**\
全3試験に合格し、受付責任者が結果を確認してから公開する。

---

**業務責任者**　 ＿＿＿＿＿＿　　　 **運用責任者**　 ＿＿＿＿＿＿\
**承認日**　 2026 / ＿ ＿ / ＿ ＿
<!-- kmark } -->
