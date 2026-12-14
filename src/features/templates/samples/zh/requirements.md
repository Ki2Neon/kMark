<!-- kmark { page(size:A4 direction:vertical margin:17mm font_size:11pt) -->
<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 阅览座位预约系统　　 /　　 01  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 需求规格说明书

<!-- kmark color:#5e448c font_size:10pt -->
2026年6月12日　 ·　 示例　　 /　　 **负责人**　 方卓

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:13pt padding:5mm -->
**目标**\
避免三个服务台重复分配同一座位，在一个界面完成空位查询。

<!-- kmark color:#5e448c font_size:14pt -->
## 01　用户与职责

<!-- kmark width:100% ratio:3:6:4 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| 角色 | 职责 | 确认人 |
| --- | --- | --- |
| 前台 | 查询、预约及取消 | 林悦 |
| 主管 | 每日汇总与例外处理 | 周宁 |
| 运维 | 设备登记与恢复演练 | 方卓 |

<!-- kmark color:#5e448c font_size:14pt -->
## 02　范围

<!-- kmark { layout:row ratio:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:11pt padding:4mm -->
**包含**\
当日使用、40座、3个服务台、发放预约号

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
**不含**\
跨日预约、支付和会员注册
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 03　前提

座位编号从 A01 到 D10，分上午和下午两个时段。各服务台共用一份预约台账。

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 阅览座位预约系统　　 /　　 02  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 功能与业务规则

<!-- kmark color:#5e448c font_size:14pt -->
## 04　前台流程

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**01　查空位**

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10.5pt padding:3mm -->
**02　确认预约**

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:10.5pt padding:3mm -->
**03　发放号码**
<!-- kmark } -->

<!-- kmark color:#5e448c font_size:14pt -->
## 05　功能清单

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 需求 | 验收条件 |
| --- | --- | --- |
| F-01 | 查询空位 | 仅按座位号顺序显示所选时段的空位。 |
| F-02 | 登记预约 | 同时提交相同座位和时段的预约，只成功一笔。 |
| F-03 | 取消预约 | 按预约号取消后，该时段恢复为可预约。 |
| F-04 | 每日汇总 | 分上午、下午汇总已订和空闲座位数。 |

<!-- kmark color:#5e448c font_size:14pt -->
## 06　冲突处理

<!-- kmark width:100% block_background:#f1edfa color:#5e448c font_size:11pt padding:4mm -->
保留先确认的预约。另一台终端显示“已预约”，并刷新空位列表。

<!-- kmark color:#5e448c font_size:14pt -->
## 07　记录字段

预约号、日期、时段、座位号、状态及更新时间。无需采集姓名或联系方式。

<!-- --- -->

<!-- kmark width:100% block_background:#233f6c color:#ffffff font_size:10pt padding:3mm -->
**IT-26-040　　 v2.0　　 /　　 阅览座位预约系统　　 /　　 03  —  03**

<!-- kmark color:#233f6c font_size:22pt -->
# 质量与验收

<!-- kmark color:#5e448c font_size:14pt -->
## 08　测量标准

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 需求 | 测量方法及目标 |
| --- | --- | --- |
| Q-01 | 响应时间 | 3台终端共查询100次，至少95次在2秒内完成。 |
| Q-02 | 恢复 | 在演练环境重启，逐一核对10笔已确认预约。 |

<!-- kmark color:#5e448c font_size:14pt -->
## 09　验收测试

<!-- kmark width:100% ratio:2:4:6:2 table(layout:fixed fit:shrink cell_padding:2.1mm) font_size:10.5pt -->
| ID | 对应需求 | 验证项 | 负责人 |
| --- | --- | --- | --- |
| T-01 | F-01 / Q-01 | 空位列表及耗时 | 林悦 |
| T-02 | F-02 / Q-02 | 并发预约与重启 | 方卓 |
| T-03 | F-03 / F-04 | 取消后的日汇总 | 周宁 |

<!-- kmark width:100% block_background:#e7f1ff color:#233f6c font_size:12pt padding:4mm -->
**批准条件**\
全部三项测试通过并由前台主管复核后上线。

---

**业务负责人**　 ＿＿＿＿＿＿　　　 **运维负责人**　 ＿＿＿＿＿＿\
**批准日期**　 2026 / ＿ ＿ / ＿ ＿
<!-- kmark } -->
