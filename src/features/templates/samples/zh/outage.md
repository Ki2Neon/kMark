<!-- kmark { page(size:16:9 direction:horizontal margin:14mm font_size:15pt) -->
<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 01　 影响**

<!-- kmark color:#292b3a font_size:33pt -->
# 故障复盘　空位查询中断

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**14 min**\
服务中断

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**3 / 3**\
受影响的终端

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**0**\
丢失预约
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**09:10–09:24　　 /　　 回退至上一版索引后恢复　　 ·　　 示例**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 02　 事件经过**

<!-- kmark color:#292b3a font_size:32pt -->
# 从发现到恢复

<!-- kmark width:100% ratio:2:4:8 table(layout:fixed fit:shrink cell_padding:3.6mm) font_size:15pt -->
| JST | 事件 | 响应与依据 |
| --- | --- | --- |
| 09:10 | 前台报告异常 | 三台终端均显示零空位，台账仍有空位。 |
| 09:13 | 转为人工服务 | 由主管统一核对预约台账。 |
| 09:16 | 回退索引 | 恢复到上一个完整版本。 |
| 09:24 | 确认恢复 | 所有终端的40个座位状态与台账一致。 |

<!-- kmark page_valign:bottom width:100% block_background:#292b3a color:#ffffff font_size:15pt padding:5mm -->
**恢复条件　 /　 所有终端与台账一致　　 ·　　 用时 14 分钟**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 03　 原因**

<!-- kmark color:#292b3a font_size:32pt -->
# 未完成的索引被提前发布

<!-- kmark { layout:row ratio:1:1:1 gap:4mm -->
<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**01　更新**\
新建索引

<!-- kmark width:100% block_background:#ffda76 color:#292b3a font_size:18pt padding:9mm -->
**02　发布**\
导入前切换

<!-- kmark width:100% block_background:#f7edf0 color:#292b3a font_size:18pt padding:9mm -->
**03　结果**\
查询结果为空
<!-- kmark } -->

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**监控只检查响应时间，未对照台账核实索引条数。**

<!-- --- -->

<!-- kmark color:#7f2641 font_size:15pt -->
**IT-26-042　 /　 SEV 2　　 ·　　 2026.06.12　　 /　　 04　 改进措施**

<!-- kmark color:#292b3a font_size:32pt -->
# 明确完成标准

<!-- kmark width:100% ratio:4:7:2:2 table(layout:fixed fit:shrink cell_padding:3.5mm) font_size:14.5pt -->
| 措施 | 完成标准 | 负责人 | 截止日期 |
| --- | --- | --- | --- |
| 发布前检查 | 拒绝仅含39座的索引并保留旧版 | 方卓 | 6月18日 |
| 增加监控 | 一分钟内报告不一致 | 周宁 | 6月20日 |
| 恢复演练 | 核对全部三台终端并保存结果 | 林悦 | 6月24日 |

<!-- kmark width:100% block_background:#292b3a color:#ffffff font_size:17pt padding:5mm page_valign:bottom -->
**6月25日全员复核验证记录**
<!-- kmark } -->
