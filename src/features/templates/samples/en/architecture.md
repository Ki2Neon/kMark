<!-- kmark { page(size:A3 direction:horizontal) -->

**IT-26-041 / Reading room reservations · v2.0 12 June 2026 · Example**

# System architecture

1. Desk terminals
2. Services
3. Data and reports

<!-- kmark width:100% height:112mm -->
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
```

| ID | Route | Operation | Consistency check |
| --- | --- | --- | --- |
| 01 | Booking service → Booking register | Book or cancel | Check for duplicate seats in each slot |
| 02 | Booking service → Seat search | List free seats today | Recheck the register before committing |
| 03 | Booking register → Search index | Refresh the index | Verify all 40 seats before publishing |
| 04 | Booking register → Daily report | Run after closing | Check 40 seats per slot |

Design June / Related IT-26-040 · F-01–04

<!-- kmark } -->
