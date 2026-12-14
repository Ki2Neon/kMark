<!-- kmark { page(size:16:9 direction:horizontal margin:14mm font_size:15pt) -->
<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 01　 影響**

<!-- kmark color:#292b3a font_size:33pt -->
# 障害振り返り　空席検索の停止

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**14 min**\
検索停止

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**3 / 3**\
受付端末に影響

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**0**\
予約の消失
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**09:10–09:24　　 /　　 検索用索引を前版に戻して復旧　　 ·　　 記入例**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 02　 時系列**

<!-- kmark color:#292b3a font_size:32pt -->
# 検知から復旧まで

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:3.6mm) font_size:15pt -->
| JST | 出来事 | 対応・根拠 |
| --- | --- | --- |
| 09:10 | 受付が異常を連絡 | 空席が3台とも0件。台帳には空席あり。 |
| 09:13 | 受付を手動に変更 | 受付責任者が台帳を一元確認。 |
| 09:16 | 索引を切り替え | 更新中の索引を前版に戻す。 |
| 09:24 | 復旧を確認 | 全端末で40席の状態が台帳と一致。 |

<!-- kmark page_valign:bottom width:100% block_background:#292b3a color:#ffffff font_size:15pt padding:5mm -->
**復旧条件　 /　 全端末で台帳と一致　　 ·　　 復旧まで14分**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 03　 要因**

<!-- kmark color:#292b3a font_size:32pt -->
# 更新途中の索引が公開された

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**01　更新**\
新しい索引を作成

<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**02　公開**\
取込前に参照先を変更

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**03　結果**\
検索結果が0件
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**監視は応答時間のみ。結果の件数と台帳の一致を確かめる手順がなかった。**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 04　 再発防止**

<!-- kmark color:#292b3a font_size:32pt -->
# 完了の基準をそろえる

<!-- kmark width:100% ratio:4:7:2:2 table(layout:fixed fit:shrink cell_padding:3.5mm) font_size:14.5pt -->
| 対策 | 完了条件 | 担当 | 期限 |
| --- | --- | --- | --- |
| 公開前の検査 | 39席の索引を拒否し前版を維持 | 森 | 6月18日 |
| 監視の追加 | 不一致を1分以内に通知 | 岡 | 6月20日 |
| 復旧訓練 | 3台で照合し結果を保存 | 中野 | 6月24日 |

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**次回確認　6月25日　 /　 証跡を全員で確認する**
<!-- kmark } -->
