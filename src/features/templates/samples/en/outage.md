<!-- kmark { page(size:16:9 font_size:15pt) -->

**IT-26-042 / SEV 2 · 2026.06.12 / 01 IMPACT**

# Incident review · Seat search outage

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
**14 min**\
Search unavailable

**3 / 3**\
Desks affected

**0**\
Bookings lost
<!-- kmark } -->

---

**09:10–09:24 / Restored by reverting to the previous index · Example**

<!-- --- -->

**IT-26-042 / SEV 2 · 2026.06.12 / 02 TIMELINE**

# From detection to recovery

| JST | Event | Action and evidence |
| --- | --- | --- |
| 09:10 | Desk calls in | All desks show zero results despite free seats in the register. |
| 09:13 | Manual service | One supervisor checks the register for all desks. |
| 09:16 | Index reverted | Switch back to the last complete index. |
| 09:24 | Service restored | All 40 seat states match the register at each desk. |

**Recovery gate / All desks match the register · 14 minutes to restore**

<!-- --- -->

**IT-26-042 / SEV 2 · 2026.06.12 / 03 CAUSE**

# An unfinished index went live

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
**01　Build**\
New index created

**02　Publish**\
Switched before import

**03　Result**\
No seats returned
<!-- kmark } -->

---

**Monitoring covered response time only. No check compared index counts with the register.**

<!-- --- -->

**IT-26-042 / SEV 2 · 2026.06.12 / 04 FOLLOW-UP**

# How we verify each fix

| Action | Completion test | Owner | Due |
| --- | --- | --- | --- |
| Before publishing | Reject a 39-seat index and retain the previous one | June | Jun 18 |
| Monitoring | Report mismatches within a minute | Eli | Jun 20 |
| Recovery drill | Check all three desks and save results | Maya | Jun 24 |

**Review evidence together on 25 June**

<!-- kmark } -->
