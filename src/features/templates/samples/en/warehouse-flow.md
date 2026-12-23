<!-- kmark { page(size:B4 direction:horizontal) -->

**DISTRIBUTION CENTRE / INBOUND & OUTBOUND · WH-03**

# Checks from receipt to dispatch

<!-- kmark width:100% height:93mm -->
~~~mermaid
flowchart LR
  A["Receive"] --> B{"Count check"}
  B -->|Match| C["Put away"]
  C --> D["Pick order"] --> E["Final check"] --> F["Dispatch"]
  B -->|Mismatch| H["Hold bay"]
  H -->|Recount| B
~~~

| Handoff | Team | What to check | Record |
| --- | --- | --- | --- |
| Receipt | Receiving | Item codes and carton count against the delivery note | Goods-in log |
| Put-away | Inventory | Bin, batch and accepted quantity | Stock card |
| Dispatch | Shipping | Order number, destination and quantity shipped | Dispatch log |

**Count mismatch** Move the goods to bay H–01. Ask a second person to recount them before adding them to available stock.

<!-- kmark } -->
