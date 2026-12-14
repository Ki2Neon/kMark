<!-- kmark { page(size:A4 direction:vertical margin:17mm font_size:11pt) -->
<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Reading room reservations　　 /　　 01  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Requirements specification

<!-- kmark color:#5e448c font_size:10pt -->
12 June 2026　 ·　 Example　　 /　　 **Owner**　 June

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:13pt padding:5mm -->
**OBJECTIVE**\
Prevent double bookings across three desks and show all free seats on one screen.

<!-- kmark color:#5e448c font_size:14pt -->
## 01　Roles and responsibilities

<!-- kmark width:100% ratio:3:6:4 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| Role | Responsibilities | Reviewer |
| --- | --- | --- |
| Desk staff | Find, book and release seats | Maya |
| Supervisor | Daily totals and exceptions | Eli |
| Operations | Set up devices and test recovery | June |

<!-- kmark color:#5e448c font_size:14pt -->
## 02　Scope

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:11pt padding:4mm -->
**In scope**\
Same-day use, 40 seats, three desks, booking IDs

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
**Out of scope**\
Advance bookings, payments and member registration
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 03　Assumptions

Seats run from A01 to D10. Each has a morning and an afternoon slot. All desks share one register.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Reading room reservations　　 /　　 02  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Functional requirements

<!-- kmark color:#5e448c font_size:14pt -->
## 04　Desk workflow

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**01　Find a seat**

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10.5pt padding:3mm -->
**02　Book**

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**03　Issue ID**
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 05　Functions

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| F-01 | Availability | List only free seats for the chosen slot, in seat order. |
| F-02 | Booking | Two simultaneous requests for the same seat and slot yield one booking. |
| F-03 | Cancellation | Cancel by ID to make the slot available again. |
| F-04 | Daily counts | Report bookings and free seats for each slot. |

<!-- kmark color:#5e448c font_size:14pt -->
## 06　Handling a conflict

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
Keep the first confirmed booking. Show “Already booked” at the other desk with an updated list of free seats.

<!-- kmark color:#5e448c font_size:14pt -->
## 07　Record fields

Booking ID, date, slot, seat, status and update time. Omit names and contact details.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 Reading room reservations　　 /　　 03  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# Quality and acceptance

<!-- kmark color:#5e448c font_size:14pt -->
## 08　Quality targets

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Requirement | Method and target |
| --- | --- | --- |
| Q-01 | Response time | At least 95 of 100 searches across three desks finish within 2 seconds. |
| Q-02 | Recovery | After a test restart, verify all 10 confirmed bookings. |

<!-- kmark color:#5e448c font_size:14pt -->
## 09　Acceptance tests

<!-- kmark width:100% ratio:2:4:6:2 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | Covers | Check | Owner |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | Free seats and timing | Maya |
| T-02 | F-02 / Q-02 | Booking race and restart | June |
| T-03 | F-03 / F-04 | Daily totals after cancellation | Eli |

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:12pt padding:4mm -->
**APPROVAL GATE**\
Release after all three tests pass and the desk supervisor reviews the results.

---

**Service owner**　 ＿＿＿＿＿＿　　　 **Operations**　 ＿＿＿＿＿＿\
**Approval date**　 2026 / ＿ ＿ / ＿ ＿
<!-- kmark } -->
