<!-- kmark { page(size:A3 direction:horizontal margin:15mm font_size:13pt) -->
<!-- kmark color:#233f6c font_size:12pt -->
**IT-26-041　　 /　　 열람석 예약 시스템　　 ·　　 v2.0　　　 2026년 6월 12일　 ·　 작성 예시**

<!-- kmark color:#233f6c font_size:27pt -->
# 시스템 구성도

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#315991 color:#ffffff font_size:12pt padding:3mm -->
**01　접수 기기**

<!-- kmark width:100% block_background:#13605c color:#ffffff font_size:12pt padding:3mm -->
**02　업무 처리**

<!-- kmark width:100% block_background:#975318 color:#ffffff font_size:12pt padding:3mm -->
**03　저장 및 집계**
<!-- kmark } -->

<!-- kmark mermaid_theme:kmark_clean mermaid_font_size:18 width:300mm height:112mm block_align:center -->
```mermaid
flowchart LR
  A["창구 A"]
  B["창구 B"]
  C["창구 C"]
  D["예약 서비스"]
  E["빈자리 조회"]
  F["예약 대장"]
  G["검색 색인"]
  H["일일 집계"]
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
| ID | 경로 | 처리 | 정합성 확인 |
| --- | --- | --- | --- |
| 01 | 예약 서비스 → 예약 대장 | 등록 및 취소 | 시간대별 중복 좌석 확인 |
| 02 | 예약 서비스 → 빈자리 조회 | 당일 빈자리 조회 | 확정 전 대장 재확인 |
| 03 | 예약 대장 → 검색 색인 | 검색 자료 갱신 | 반영 전 40석 모두 대조 |
| 04 | 예약 대장 → 일일 집계 | 폐관 후 집계 | 오전과 오후 각각 40석 확인 |

<!-- kmark color:#233f6c font_size:11pt -->
설계　김도윤　　 /　　 관련 자료　 IT-26-040　 ·　 F-01–04
<!-- kmark } -->
