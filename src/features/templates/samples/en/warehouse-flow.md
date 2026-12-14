<!-- kmark { page(size:B4 direction:horizontal margin:14mm font_size:12pt) -->

<!-- kmark font_size:11pt color:#00665E font_weight:bold -->
DISTRIBUTION CENTRE    /    INBOUND & OUTBOUND    ·    WH-03

<!-- kmark font_size:25pt color:#0C4D45 width:100% margin:0mm 0mm 4mm -->
# Checks from receipt to dispatch

<!-- kmark width:100% height:93mm block_align:center mermaid_theme:kmark_clean mermaid_background:paper -->
~~~mermaid
flowchart LR
  A["Receive"] --> B{"Count check"}
  B -->|Match| C["Put away"]
  C --> D["Pick order"] --> E["Final check"] --> F["Dispatch"]
  B -->|Mismatch| H["Hold bay"]
  H -->|Recount| B
  classDef done fill:#D9F4E7,stroke:#08705C,color:#123D32
  classDef hold fill:#FFF1D7,stroke:#B35B13,color:#733206
  class C,F done
  class H hold
~~~

<!-- kmark width:100% ratio:3:3:8:4 font_size:11pt table(cell_padding:2.7mm layout:fixed fit:auto) -->
| Handoff | Team | What to check | Record |
| --- | --- | --- | --- |
| Receipt | Receiving | Item codes and carton count against the delivery note | Goods-in log |
| Put-away | Inventory | Bin, batch and accepted quantity | Stock card |
| Dispatch | Shipping | Order number, destination and quantity shipped | Dispatch log |

<!-- kmark page_valign:bottom font_size:12pt color:#984308 width:100% block_background:#FFF0D2 padding:4mm -->
**Count mismatch**   Move the goods to bay H–01. Ask a second person to recount them before adding them to available stock.

<!-- kmark } -->
