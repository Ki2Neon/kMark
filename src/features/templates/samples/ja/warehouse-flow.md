<!-- kmark { page(size:B4 direction:horizontal margin:14mm font_size:12pt) -->

<!-- kmark font_size:11pt color:#00665E font_weight:bold -->
物流センター　／　入出荷フロー　　WH-03

<!-- kmark font_size:25pt color:#0C4D45 width:100% margin:0mm 0mm 4mm -->
# 入荷から発送までの照合手順

<!-- kmark width:100% height:93mm block_align:center mermaid_theme:kmark_clean mermaid_background:paper -->
~~~mermaid
flowchart LR
  A["荷受け"] --> B{"数量照合"}
  B -->|一致| C["棚入れ"]
  C --> D["注文別に集品"] --> E["出荷照合"] --> F["発送"]
  B -->|差異| H["保留棚へ"]
  H -->|再検品| B
  classDef done fill:#D9F4E7,stroke:#08705C,color:#123D32
  classDef hold fill:#FFF1D7,stroke:#B35B13,color:#733206
  class C,F done
  class H hold
~~~

<!-- kmark width:100% ratio:3:3:8:4 font_size:11pt table(cell_padding:2.7mm layout:fixed fit:auto) -->
| 引継ぎ点 | 担当 | 照合項目 | 記録先 |
| --- | --- | --- | --- |
| 荷受け | 入荷係 | 納品書の品番・箱数と現品 | 入荷台帳 |
| 棚入れ | 在庫係 | 棚番号・ロット・確定数量 | 在庫カード |
| 発送 | 出荷係 | 受注番号・宛先・出荷数 | 出荷台帳 |

<!-- kmark page_valign:bottom font_size:12pt color:#984308 width:100% block_background:#FFF0D2 padding:4mm -->
**差異があるとき**　保留棚 H–01 に移し、担当者を替えて再検品する。照合が済むまで出荷可能数に含めない。

<!-- kmark } -->
