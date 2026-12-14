<!-- kmark { page(size:16:9 direction:horizontal margin:14mm font_size:15pt) -->
<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 01　 IMPACT**

<!-- kmark color:#292b3a font_size:33pt -->
# Incident review · Seat search outage

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**14 min**\
Search unavailable

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**3 / 3**\
Desks affected

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**0**\
Bookings lost
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**09:10–09:24　　 /　　 Restored by reverting to the previous index　　 ·　　 Example**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 02　 TIMELINE**

<!-- kmark color:#292b3a font_size:32pt -->
# From detection to recovery

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:3.6mm) font_size:15pt -->
| JST | Event | Action and evidence |
| --- | --- | --- |
| 09:10 | Desk calls in | All desks show zero results despite free seats in the register. |
| 09:13 | Manual service | One supervisor checks the register for all desks. |
| 09:16 | Index reverted | Switch back to the last complete index. |
| 09:24 | Service restored | All 40 seat states match the register at each desk. |

<!-- kmark page_valign:bottom width:100% block_background:#292b3a color:#ffffff font_size:15pt padding:5mm -->
**Recovery gate　 /　 All desks match the register　　 ·　　 14 minutes to restore**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 03　 CAUSE**

<!-- kmark color:#292b3a font_size:32pt -->
# An unfinished index went live

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**01　Build**\
New index created

<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**02　Publish**\
Switched before import

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**03　Result**\
No seats returned
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**Monitoring covered response time only. No check compared index counts with the register.**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 04　 FOLLOW-UP**

<!-- kmark color:#292b3a font_size:32pt -->
# How we verify each fix

<!-- kmark width:100% ratio:4:7:2:2 table(layout:fixed fit:shrink cell_padding:3.5mm) font_size:14.5pt -->
| Action | Completion test | Owner | Due |
| --- | --- | --- | --- |
| Before publishing | Reject a 39-seat index and retain the previous one | June | Jun 18 |
| Monitoring | Report mismatches within a minute | Eli | Jun 20 |
| Recovery drill | Check all three desks and save results | Maya | Jun 24 |

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**Review evidence together on 25 June**
<!-- kmark } -->
