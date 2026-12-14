<!-- kmark { page(size:B4 direction:horizontal margin:14mm font_size:12pt) -->

<!-- kmark font_size:11pt color:#00665E font_weight:bold -->
물류센터　／　입출고 흐름도　　WH-03

<!-- kmark font_size:25pt color:#0C4D45 width:100% margin:0mm 0mm 4mm -->
# 입고부터 발송까지의 대조 절차

<!-- kmark width:100% height:93mm block_align:center mermaid_theme:kmark_clean mermaid_background:paper -->
~~~mermaid
flowchart LR
  A["입고"] --> B{"수량 대조"}
  B -->|일치| C["적치"]
  C --> D["주문별 집품"] --> E["출고 검수"] --> F["발송"]
  B -->|불일치| H["보류 구역"]
  H -->|재검수| B
  classDef done fill:#D9F4E7,stroke:#08705C,color:#123D32
  classDef hold fill:#FFF1D7,stroke:#B35B13,color:#733206
  class C,F done
  class H hold
~~~

<!-- kmark width:100% ratio:3:3:8:4 font_size:11pt table(cell_padding:2.7mm layout:fixed fit:auto) -->
| 인계 지점 | 담당 | 대조 항목 | 기록 |
| --- | --- | --- | --- |
| 입고 | 입고팀 | 납품서의 품번·상자 수와 실물 대조 | 입고 대장 |
| 적치 | 재고팀 | 선반 번호·로트·확정 수량 | 재고 카드 |
| 발송 | 출고팀 | 주문 번호·배송지·출고 수량 | 출고 대장 |

<!-- kmark page_valign:bottom font_size:12pt color:#984308 width:100% block_background:#FFF0D2 padding:4mm -->
**수량이 다를 때**　H–01 보류 구역으로 옮겨 다른 담당자가 다시 센다. 대조를 마치기 전에는 출고 가능 수량에 포함하지 않는다.

<!-- kmark } -->
