<!-- kmark { page(size:A3 direction:horizontal margin:15mm font_size:13pt) -->
<!-- kmark color:#233f6c font_size:12pt -->
**IT-26-041　　 /　　 Reading room reservations　　 ·　　 v2.0　　　 12 June 2026　 ·　 Example**

<!-- kmark color:#233f6c font_size:27pt -->
# System architecture

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#315991 color:#ffffff font_size:12pt padding:3mm -->
**01　Desk terminals**

<!-- kmark width:100% block_background:#13605c color:#ffffff font_size:12pt padding:3mm -->
**02　Services**

<!-- kmark width:100% block_background:#975318 color:#ffffff font_size:12pt padding:3mm -->
**03　Data and reports**
<!-- kmark } -->

<!-- kmark mermaid_theme:kmark_clean mermaid_font_size:18 width:300mm height:112mm block_align:center -->
```mermaid
flowchart LR
  A["Desk A"]
  B["Desk B"]
  C["Desk C"]
  D["Booking service"]
  E["Seat search"]
  F["Booking register"]
  G["Search index"]
  H["Daily report"]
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
| ID | Route | Operation | Consistency check |
| --- | --- | --- | --- |
| 01 | Booking service → Booking register | Book or cancel | Check for duplicate seats in each slot |
| 02 | Booking service → Seat search | List free seats today | Recheck the register before committing |
| 03 | Booking register → Search index | Refresh the index | Verify all 40 seats before publishing |
| 04 | Booking register → Daily report | Run after closing | Check 40 seats per slot |

<!-- kmark color:#233f6c font_size:11pt -->
Design   June　　 /　　 Related    IT-26-040　 ·　 F-01–04
<!-- kmark } -->
