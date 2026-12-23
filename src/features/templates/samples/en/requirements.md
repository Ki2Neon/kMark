<!-- kmark { page(size:A4) -->

**IT-26-040 v2.0 / Reading room reservations / 01 — 03**

# Requirements specification

12 June 2026 · Example / **Owner** June

**OBJECTIVE**\
Prevent double bookings across three desks and show all free seats on one screen.

## 01　Roles and responsibilities

| Role | Responsibilities | Reviewer |
| --- | --- | --- |
| Desk staff | Find, book and release seats | Maya |
| Supervisor | Daily totals and exceptions | Eli |
| Operations | Set up devices and test recovery | June |

## 02　Scope

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
**In scope**\
Same-day use, 40 seats, three desks, booking IDs

**Out of scope**\
Advance bookings, payments and member registration
<!-- kmark } -->

## 03　Assumptions

Seats run from A01 to D10. Each has a morning and an afternoon slot. All desks share one register.

<!-- --- -->

**IT-26-040 v2.0 / Reading room reservations / 02 — 03**

# Functional requirements

## 04　Desk workflow

1. Find a seat
2. Book
3. Issue ID

## 05　Functions

<!-- kmark ratio:2:4:8 -->
| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| F-01 | Availability | List only free seats for the chosen slot, in seat order. |
| F-02 | Booking | Two simultaneous requests for the same seat and slot yield one booking. |
| F-03 | Cancellation | Cancel by ID to make the slot available again. |
| F-04 | Daily counts | Report bookings and free seats for each slot. |

## 06　Handling a conflict

Keep the first confirmed booking. Show “Already booked” at the other desk with an updated list of free seats.

## 07　Record fields

Booking ID, date, slot, seat, status and update time. Omit names and contact details.

<!-- --- -->

**IT-26-040 v2.0 / Reading room reservations / 03 — 03**

# Quality and acceptance

## 08　Quality targets

<!-- kmark ratio:2:4:8 -->
| ID | Requirement | Method and target |
| --- | --- | --- |
| Q-01 | Response time | At least 95 of 100 searches across three desks finish within 2 seconds. |
| Q-02 | Recovery | After a test restart, verify all 10 confirmed bookings. |

## 09　Acceptance tests

| ID | Covers | Check | Owner |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | Free seats and timing | Maya |
| T-02 | F-02 / Q-02 | Booking race and restart | June |
| T-03 | F-03 / F-04 | Daily totals after cancellation | Eli |

**APPROVAL GATE**\
Release after all three tests pass and the desk supervisor reviews the results.

---

**Service owner**　 ＿＿＿＿＿＿　　　 **Operations**　 ＿＿＿＿＿＿\
**Approval date**　 2026 / ＿ ＿ / ＿ ＿

<!-- kmark } -->
