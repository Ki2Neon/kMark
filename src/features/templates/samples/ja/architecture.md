<!-- kmark { page(size:A3 direction:horizontal margin:15mm font_size:13pt) -->
<!-- kmark color:#233f6c font_size:12pt -->
**IT-26-041　　 /　　 閲覧席予約システム　　 ·　　 v2.0　　　 2026年6月12日　 ·　 記入例**

<!-- kmark color:#233f6c font_size:27pt -->
# システム構成図

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#315991 color:#ffffff font_size:12pt padding:3mm -->
**01　受付端末**

<!-- kmark width:100% block_background:#13605c color:#ffffff font_size:12pt padding:3mm -->
**02　業務処理**

<!-- kmark width:100% block_background:#975318 color:#ffffff font_size:12pt padding:3mm -->
**03　記録・集計**
<!-- kmark } -->

<!-- kmark mermaid_theme:kmark_clean mermaid_font_size:18 width:300mm height:112mm block_align:center -->
```mermaid
flowchart LR
  A["受付端末 A"]
  B["受付端末 B"]
  C["受付端末 C"]
  D["予約受付"]
  E["空席検索"]
  F["予約台帳"]
  G["検索用索引"]
  H["日次集計"]
  A & B & C --> D
  D -->|01| F
  D -->|02| E
  F -->|03| G
  G --> E
  F -->|04| H
  classDef desk fill:#eaf1fc,stroke:#315991,color:#17325b
  classDef app fill:#13605c,stroke:#13605c,color:#ffffff
  classDef data fill:#fff1c9,stroke:#ac6723,color:#623c17
  class A,B,C desk
  class D,E app
  class F,G,H data
```

<!-- kmark width:100% ratio:1:4:5:7 table(layout:fixed fit:shrink cell_padding:2mm) font_size:11.5pt -->
| ID | 経路 | 処理 | 整合性の確認 |
| --- | --- | --- | --- |
| 01 | 予約受付 → 予約台帳 | 登録と取消 | 台帳で席と時間帯の重複を検査 |
| 02 | 予約受付 → 空席検索 | 当日の空席照会 | 登録時に台帳を再確認 |
| 03 | 予約台帳 → 検索用索引 | 検索データの更新 | 公開前に全40席を照合 |
| 04 | 予約台帳 → 日次集計 | 閉館後の集計 | 午前・午後それぞれ計40席 |

<!-- kmark color:#233f6c font_size:11pt -->
設計　森　　 /　　 関連資料　 IT-26-040　 ·　 F-01–04
<!-- kmark } -->
