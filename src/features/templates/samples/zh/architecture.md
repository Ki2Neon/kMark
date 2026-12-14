<!-- kmark { page(size:A3 direction:horizontal margin:15mm font_size:13pt) -->
<!-- kmark color:#233f6c font_size:12pt -->
**IT-26-041　　 /　　 阅览座位预约系统　　 ·　　 v2.0　　　 2026年6月12日　 ·　 示例**

<!-- kmark color:#233f6c font_size:27pt -->
# 系统架构图

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#315991 color:#ffffff font_size:12pt padding:3mm -->
**01　前台终端**

<!-- kmark width:100% block_background:#13605c color:#ffffff font_size:12pt padding:3mm -->
**02　业务服务**

<!-- kmark width:100% block_background:#975318 color:#ffffff font_size:12pt padding:3mm -->
**03　数据与汇总**
<!-- kmark } -->

<!-- kmark mermaid_theme:kmark_clean mermaid_font_size:18 width:300mm height:112mm block_align:center -->
```mermaid
flowchart LR
  A["前台 A"]
  B["前台 B"]
  C["前台 C"]
  D["预约服务"]
  E["空位查询"]
  F["预约台账"]
  G["检索索引"]
  H["每日汇总"]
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
| ID | 路径 | 处理 | 一致性检查 |
| --- | --- | --- | --- |
| 01 | 预约服务 → 预约台账 | 新增及取消 | 检查座位和时段是否重复 |
| 02 | 预约服务 → 空位查询 | 查询当日空位 | 提交时再次核对台账 |
| 03 | 预约台账 → 检索索引 | 更新检索数据 | 发布前核对全部40座 |
| 04 | 预约台账 → 每日汇总 | 闭馆后统计 | 上下午各核对40座 |

<!-- kmark color:#233f6c font_size:11pt -->
设计　方卓　　 /　　 关联文档　 IT-26-040　 ·　 F-01–04
<!-- kmark } -->
