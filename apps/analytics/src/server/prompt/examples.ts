/**
 * Prompt 中的 few-shot 示例。导出以便测试校验其与 serverLibrary schema 的一致性
 * （见 promptExamples.test.ts——示例代码会被 createParser 全量解析校验）。
 */
export const promptExample = `root = Root([gauge, grid, funnel, heatmap, radar, action_plan, table, insight])
gauge = GaugeProgress("Sprint 24 迭代进度达成度", "目标交付 38 个任务", 31, 38, "个", "达成率 81.6%")
c1 = MetricCard("未关闭 Bug", "23", "-34.3%", "down", "严重 Bug 仅剩 2 个")
c2 = MetricCard("人均工时饱和度", "86%", "+6.2%", "up", "整体负载健康")
grid = MetricGrid(2, [c1, c2])
funnel = FunnelChart("迭代缺陷收敛漏斗", "从发现到关闭的 Bug 生命周期", [{"name":"新增 Bug","value":57,"conversion":"100%"},{"name":"已确认","value":49,"conversion":"86.0%"},{"name":"已解决","value":38,"conversion":"77.6%"},{"name":"已关闭","value":34,"conversion":"89.5%"}], "个")
heatmap = ContributionHeatmap("核心仓库提交活跃度热力图", "近 12 周 commit 分布", [{"date":"2026-09-28","count":12},{"date":"2026-09-29","count":5},{"date":"2026-09-30","count":18}], "blue")
radar = RadarChart("团队成员负载与能力画像", "任务量/工时/缺陷修复/代码评审维度", [{"member":"张伟","workload":82,"quality":90},{"member":"李娜","workload":76,"quality":85}], "member", [{"key":"workload","name":"工时负载","color":"#3b82f6"},{"key":"quality","name":"交付质量","color":"#10b981"}])
action_plan = ActionPlanCard("迭代风险干预建议", "基于 Bug 收敛速度与工时分布测算", [{"title":"为张伟分流 2 个 P3 任务给王强","priority":"high","impact":"预计消除张伟 120% 超载风险","owner":"项目经理"},{"title":"对 2 个严重 Bug 安排今日专项修复","priority":"high","impact":"保障迭代按期关闭","owner":"后端组"}])
table = DataTable("未关闭 Bug 明细", [{"key":"id","header":"编号"},{"key":"title","header":"标题"},{"key":"severity","header":"严重度"},{"key":"assignedTo","header":"负责人"},{"key":"status","header":"状态"}], [{"id":"BUG-1024","title":"看板图表导出乱码","severity":"严重","assignedTo":"张伟","status":"处理中"},{"id":"BUG-1031","title":"工时统计口径不一致","severity":"一般","assignedTo":"李娜","status":"已确认"}])
insight = InsightBox("tip", "迭代健康度总结", "Bug 收敛速度高于新增速度，工时分布总体健康，建议优先拦截严重 Bug 并平衡张伟的任务负载。")`;

/**
 * 布局模板 few-shot：周期性综合复盘 → ReportLayout 报表模板（区块化布局）。
 * 与 promptExample 一样受 promptExamples.test.ts 全量解析校验守护。
 */
export const reportLayoutExample = `root = Root([report])
report = ReportLayout("Q3 获客渠道复盘", "2026 Q3 · 全渠道 · 数据截至 10-08", [k1, k2, k3, k4], [funnel, chart], [table], [insight])
k1 = MetricCard("总线索数", "12,480", "+18.2%", "up", "环比 Q2")
k2 = MetricCard("平均 CAC", "$19.87", "-11.4%", "down", "投放效率提升")
k3 = MetricCard("线索转化率", "14.6%", "+2.1pp", "up", "线索→成交")
k4 = MetricCard("营销 ROI", "3.2x", "+0.4", "up", "营收/预算")
funnel = FunnelChart("Q3 获客转化漏斗", "曝光→线索→商机→成交", [{"name":"曝光","value":128000},{"name":"线索","value":12480,"conversion":"9.8%"},{"name":"商机","value":3120,"conversion":"25.0%"},{"name":"成交","value":456,"conversion":"14.6%"}], "个")
chart = AnalyticsChart("bar", "各渠道成交分布", "Q4 预算分配依据", "channel", [{"channel":"TikTok Ads","deals":186},{"channel":"Google Ads","deals":152},{"channel":"线下展会","deals":118}], [{"key":"deals","label":"成交数"}])
specChart = SpecChart("渠道帕累托", {"dims":[{"field":"channel"}],"meas":[{"field":"deals","agg":"sum","label":"成交数"},{"field":"cum_share","agg":"sum","label":"累计占比"}],"chartType":"combo","sourceId":"postgres-marketing","table":"marketing.deals","data":[{"channel":"TikTok Ads","deals":186,"cum_share":39.6},{"channel":"Google Ads","deals":152,"cum_share":71.9},{"channel":"线下展会","deals":118,"cum_share":97.0}]})
table = DataTable("渠道明细", [{"key":"channel","header":"渠道"},{"key":"leads","header":"线索数"},{"key":"deals","header":"成交数"},{"key":"cac","header":"CAC ($)","align":"right"}], [{"channel":"TikTok Ads","leads":4200,"deals":186,"cac":16.2},{"channel":"Google Ads","leads":3800,"deals":152,"cac":19.5},{"channel":"线下展会","leads":1100,"deals":118,"cac":28.4}])
insight = InsightBox("tip", "Q4 预算再分配建议", "TikTok Ads 的 CAC 最低且转化率最高，建议追加 15% 预算；线下展会 ROI 临界，建议压缩并改投内容营销。")`;

/**
 * 深钻归因 few-shot：单一主题根因分析 → FocusLayout（主图 + 侧栏洞察 + 底部明细）。
 */
export const focusLayoutExample = `root = Root([focus])
focus = FocusLayout("为什么 Q3 CAC 上升", "TikTok Ads 单渠道归因", [chart], [gauge, insight], [plan, table])
chart = AnalyticsChart("line", "CAC 周趋势", "Q3 逐周 CAC 变化", "week", [{"week":"W27","cac":16.1},{"week":"W31","cac":17.8},{"week":"W35","cac":19.9},{"week":"W39","cac":21.4}], [{"key":"cac","label":"CAC ($)","color":"#3b82f6"}])
gauge = GaugeProgress("Q4 CAC 控制目标", "目标压回 $18 以下", 21.4, 18, "$", "当前超标 19%")
insight = InsightBox("warning", "归因结论", "素材疲劳是主因：CTR 由 2.1% 降至 1.4%，CPM 未涨，量级放大 2.4 倍摊薄了精准度。")
plan = ActionPlanCard("CAC 优化动作", "按影响排序", [{"title":"更换 3 组疲劳素材并 A/B 测试","priority":"high","impact":"预计 CAC -8%","owner":"投放组"},{"title":"收紧相似受众扩量","priority":"medium","impact":"减少低质流量","owner":"投放组"}])
table = DataTable("高成本低效计划明细", [{"key":"plan","header":"计划"},{"key":"cac","header":"CAC ($)","align":"right"},{"key":"roas","header":"ROAS","align":"right"}], [{"plan":"SP-秋季新品-泛词","cac":27.3,"roas":1.8},{"plan":"SP-竞品截流","cac":24.1,"roas":2.0}])`;

/**
 * 左右对比 few-shot：两实体横向对比 → ComparisonLayout（带标签双栏 + 底部结论）。
 */
export const comparisonLayoutExample = `root = Root([compare])
compare = ComparisonLayout("TikTok vs Google 渠道效率对比", "2026 Q3 · 获客", "TikTok Ads", [c1, chart1], "Google Ads", [c2, chart2], [verdict])
c1 = MetricCard("TikTok CAC", "$16.2", "-11.4%", "down", "线索 4,200")
chart1 = AnalyticsChart("bar", "TikTok 逐月成交", "7-9 月", "month", [{"month":"7月","deals":48},{"month":"8月","deals":61},{"month":"9月","deals":77}], [{"key":"deals","label":"成交数"}])
c2 = MetricCard("Google CAC", "$19.5", "+4.8%", "up", "线索 3,800")
chart2 = AnalyticsChart("bar", "Google 逐月成交", "7-9 月", "month", [{"month":"7月","deals":52},{"month":"8月","deals":50},{"month":"9月","deals":50}], [{"key":"deals","label":"成交数"}])
verdict = InsightBox("tip", "对比结论", "TikTok CAC 更低且增速更快（+60% vs -4%），建议 Q4 预算向 TikTok 倾斜 10-15%；Google 保持品牌词防守。")`;

/**
 * 规划模式 few-shot：探查数据结构后输出思路确认卡（PlanReviewCard），不产出看板。
 * 与其他示例一样受 promptExamples.test.ts 全量解析校验守护。
 */
export const planExample = `root = Root([plan])
plan = PlanReviewCard("渠道 CAC 分析思路确认（方法：pareto + ranking）", "各渠道获客成本对比与预算优化建议", ["postgres: marketing.leads / marketing.deals", "采样验证: leads.status 枚举值"], [{"title":"拉取近 90 天各渠道线索与成交明细","detail":"方法 ranking：按渠道聚合花费/线索/成交数并排序","chart":"DataTable"},{"title":"计算各渠道 CAC、转化率与环比变化","chart":"MetricCard + AnalyticsChart(bar)"},{"title":"方法 pareto：定位贡献 80% 的头部渠道并给出预算再分配建议","chart":"ComparisonLayout + ActionPlanCard + ReactiveSimulator"}], [{"question":"CAC 口径是否包含人力成本？","options":["仅投放花费","投放+人力成本"],"default":"仅投放花费"},{"question":"分析周期以哪个为准？","options":["近 90 天","本季度"],"default":"近 90 天"}], "按此思路开始分析", ["pareto", "ranking"])`;
