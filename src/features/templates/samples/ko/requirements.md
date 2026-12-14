<!-- kmark { page(size:A4 direction:vertical margin:17mm font_size:11pt) -->
<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 열람석 예약 시스템　　 /　　 01  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 요구 사항 정의서

<!-- kmark color:#5e448c font_size:10pt -->
2026년 6월 12일　 ·　 작성 예시　　 /　　 **담당**　 김도윤

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:13pt padding:5mm -->
**목표**\
창구 세 곳에서 같은 자리를 배정하는 일을 막고 한 화면에서 빈자리를 확인한다.

<!-- kmark color:#5e448c font_size:14pt -->
## 01　사용자와 역할

<!-- kmark width:100% ratio:3:6:4 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| 역할 | 담당 업무 | 검토자 |
| --- | --- | --- |
| 접수 | 조회, 예약, 취소 | 이서현 |
| 책임자 | 일일 집계와 예외 처리 | 박지우 |
| 운영 | 기기 등록과 복구 훈련 | 김도윤 |

<!-- kmark color:#5e448c font_size:14pt -->
## 02　범위

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:11pt padding:4mm -->
**포함**\
당일 이용, 40석, 창구 3곳, 예약 번호 발급

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
**제외**\
사전 예약, 결제, 회원 가입
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 03　전제 조건

좌석 번호는 A01부터 D10까지다. 오전과 오후 두 시간대를 운영하고 모든 창구는 같은 예약 대장을 사용한다.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 열람석 예약 시스템　　 /　　 02  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 기능과 업무 규칙

<!-- kmark color:#5e448c font_size:14pt -->
## 04　접수 흐름

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**01　빈자리 조회**

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10.5pt padding:3mm -->
**02　예약 확정**

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**03　번호 발급**
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 05　기능 목록

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 요구 사항 | 인수 조건 |
| --- | --- | --- |
| F-01 | 빈자리 조회 | 선택한 시간대의 빈자리만 번호순으로 표시한다. |
| F-02 | 예약 등록 | 같은 자리와 시간대에 동시 요청하면 한 건만 성공한다. |
| F-03 | 예약 취소 | 번호로 취소하면 해당 자리를 다시 예약할 수 있다. |
| F-04 | 일일 집계 | 오전과 오후별로 예약 수와 빈자리 수를 집계한다. |

<!-- kmark color:#5e448c font_size:14pt -->
## 06　중복 요청 처리

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
먼저 확정된 예약을 유지한다. 나중에 요청한 창구에는 ‘예약 완료된 좌석’과 최신 빈자리 목록을 표시한다.

<!-- kmark color:#5e448c font_size:14pt -->
## 07　저장 항목

예약 번호, 이용일, 시간대, 좌석 번호, 상태, 변경 시각을 기록한다. 이름과 연락처는 수집하지 않는다.

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 열람석 예약 시스템　　 /　　 03  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 품질과 인수 판정

<!-- kmark color:#5e448c font_size:14pt -->
## 08　측정 기준

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 요구 사항 | 측정 방법과 목표 |
| --- | --- | --- |
| Q-01 | 응답 시간 | 기기 3대로 총 100회 검색 시 95회 이상 2초 이내. |
| Q-02 | 복구 | 시험 환경을 재시작한 후 확정 예약 10건 모두 대조. |

<!-- kmark color:#5e448c font_size:14pt -->
## 09　인수 시험

<!-- kmark width:100% ratio:2:4:6:2 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 관련 요건 | 확인 사항 | 담당 |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | 빈자리 및 응답 시간 | 이서현 |
| T-02 | F-02 / Q-02 | 동시 예약 및 재시작 | 김도윤 |
| T-03 | F-03 / F-04 | 취소 후 일일 집계 | 박지우 |

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:12pt padding:4mm -->
**승인 조건**\
시험 세 건이 모두 통과하고 접수 책임자가 결과를 확인한 뒤 배포한다.

---

**업무 책임자**　 ＿＿＿＿＿＿　　　 **운영 책임자**　 ＿＿＿＿＿＿\
**승인일**　 2026 / ＿ ＿ / ＿ ＿
<!-- kmark } -->
