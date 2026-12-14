<!-- kmark { page(size:16:9 direction:horizontal margin:14mm font_size:15pt) -->
<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 01　 영향**

<!-- kmark color:#292b3a font_size:33pt -->
# 장애 회고　빈자리 조회 중단

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**14 min**\
조회 중단

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**3 / 3**\
영향받은 창구

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**0**\
유실된 예약
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**09:10–09:24　　 /　　 이전 색인으로 복귀해 정상화　　 ·　　 작성 예시**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 02　 경과**

<!-- kmark color:#292b3a font_size:32pt -->
# 발견부터 복구까지

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:3.6mm) font_size:15pt -->
| JST | 상황 | 대응 및 근거 |
| --- | --- | --- |
| 09:10 | 창구 이상 신고 | 조회 결과는 모두 0건이나 대장에는 빈자리 존재. |
| 09:13 | 수기 접수 전환 | 책임자가 대장을 일괄 확인. |
| 09:16 | 색인 복귀 | 직전의 완전한 색인으로 전환. |
| 09:24 | 복구 확인 | 모든 창구의 40개 좌석 상태가 대장과 일치. |

<!-- kmark page_valign:bottom width:100% block_background:#292b3a color:#ffffff font_size:15pt padding:5mm -->
**복구 기준　 /　 모든 단말기와 대장 일치　　 ·　　 복구까지 14분**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 03　 원인**

<!-- kmark color:#292b3a font_size:32pt -->
# 미완성 색인이 반영됐습니다

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**01　갱신**\
새 색인 생성

<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**02　반영**\
적재 전 전환

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**03　결과**\
검색 결과 0건
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**응답 시간만 감시했고 색인 건수와 대장을 대조하는 절차가 없었다.**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 04　 재발 방지**

<!-- kmark color:#292b3a font_size:32pt -->
# 완료 기준과 담당자

<!-- kmark width:100% ratio:4:7:2:2 table(layout:fixed fit:shrink cell_padding:3.5mm) font_size:14.5pt -->
| 대책 | 완료 조건 | 담당 | 기한 |
| --- | --- | --- | --- |
| 반영 전 검사 | 39석 색인을 거부하고 이전 버전 유지 | 김도윤 | 6월 18일 |
| 감시 추가 | 1분 이내 불일치 알림 | 박지우 | 6월 20일 |
| 복구 훈련 | 창구 3곳 대조 후 결과 보관 | 이서현 | 6월 24일 |

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**6월 25일 전체 검증 자료 검토**
<!-- kmark } -->
