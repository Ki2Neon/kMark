<!-- kmark { page(size:B4 direction:horizontal margin:14mm font_size:12pt) -->

<!-- kmark font_size:11pt color:#00665E font_weight:bold -->
物流中心　／　出入库流程　　WH-03

<!-- kmark font_size:25pt color:#0C4D45 width:100% margin:0mm 0mm 4mm -->
# 从收货到发运的核对流程

<!-- kmark width:100% height:93mm block_align:center mermaid_theme:kmark_clean mermaid_background:paper -->
~~~mermaid
flowchart LR
  A["收货"] --> B{"核对数量"}
  B -->|相符| C["上架"]
  C --> D["按单拣货"] --> E["复核"] --> F["发运"]
  B -->|不符| H["移至待查区"]
  H -->|重新清点| B
  classDef done fill:#D9F4E7,stroke:#08705C,color:#123D32
  classDef hold fill:#FFF1D7,stroke:#B35B13,color:#733206
  class C,F done
  class H hold
~~~

<!-- kmark width:100% ratio:3:3:8:4 font_size:11pt table(cell_padding:2.7mm layout:fixed fit:auto) -->
| 交接点 | 责任组 | 核对内容 | 记录 |
| --- | --- | --- | --- |
| 收货 | 收货组 | 按送货单核对货号和箱数 | 收货登记簿 |
| 上架 | 库存组 | 货位、批次与实收数量 | 库存卡 |
| 发运 | 发货组 | 订单号、收件方和发货数量 | 发货登记簿 |

<!-- kmark page_valign:bottom font_size:12pt color:#984308 width:100% block_background:#FFF0D2 padding:4mm -->
**数量不符时**　将货物移至 H–01 待查区，由另一名员工复点。核对完成前不计入可发库存。

<!-- kmark } -->
