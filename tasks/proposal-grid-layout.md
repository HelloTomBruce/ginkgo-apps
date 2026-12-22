# 基座设计提案：动态 Grid 布局原语（看板构图去模板化）

> 提案方：ginkgo-apps（analytics 首个消费方）｜2026-12-21
> 状态：草案 v1 → **基座评审完成（2026-12-21）**：采纳方向，两处修正后进入 P1
> **权威方案维护于基座仓 `docs/grid-layout-plan.md`**（含评审结论 §9/模板终态 §10 的实施版，及 **v2 归账定稿 §6**：chart-spec 与 components 的渲染库/数据捕获层迁 analytics；**Slice 3 终态见 §6.6**——收藏库编排/UI 经通用槽位整体迁 analytics（MessageBlockExtension + sidebarTabs Component），基座零看板语义，机制件（server-kit）修正回迁留守 base）；本文件保留为提案原文 + 评审镜像，后续演进以基座文档为准
> 动机案例：dash_93b39bb9（追问轮切换 MonitoringLayout 后窄容器渲染错乱，
> repro DSL 可复现，见 §2.3）

## 1. 背景与问题

### 1.1 现状架构

看板构图 = LLM 从 13 个**固定布局模板**（ReportLayout / MonitoringLayout /
FocusLayout / ComparisonLayout / CohortRetentionLayout 等）中选一并填充语义
区域（statusBanner / controls / anomalies / details）。模板内部各自硬编码
响应式网格类。

### 1.2 结构性缺陷（MonitoringLayout 事故复盘）

2026-12-21 追问轮（「换一个维度」）生成 MonitoringLayout 看板，在画布侧栏
（窄容器）渲染错乱。复盘定位：

| 缺陷 | ReportLayout（正常基准） | MonitoringLayout（事故） |
| --- | --- | --- |
| 内容区列数起步 | `grid-cols-1`（窄容器安全堆叠） | `grid-cols-2`（强制两列） |
| 子项防溢出 | `[&>*]:min-w-0` | 无（grid 子项默认 min-width:auto） |
| DataTable(7 列) 半宽渲染 | 不可能（1 列起步） | **挤压/溢出** |

根因不是某个布局作者疏忽，而是**架构性**：响应式正确性由「每个模板作者
各自预见所有容器上下文」保证——13 个模板 × N 种容器宽度，作者必然漏。
同类缺陷大概率潜伏在其他低频布局（未经审计证实，见 §6 L2）。

### 1.3 目标

构图正确性从「模板作者预见一切」转移到「**布局原语确定性兜底**」：
组件声明最小占用，Grid 原语保证任何容器宽度下渲染不破——LLM 组合出错
也被优雅吸收。

### 1.4 非目标

- 不替代语义模板的**内容语义**（MonitoringLayout 的状态徽章/告警分区仍有价值，
  见 §5 迁移：模板退化为 Grid 预设糖）
- 不覆盖 ppt/PPTX 侧（固定画布无响应式问题；如需列栅格另行评估）
- 不改变数据链路（dashboardCapture 按通用 element 树遍历，Grid 节点天然兼容，
  已验证遍历器与组件类型无关）

## 2. DSL Schema 提案

### 2.1 节点定义

```text
Grid(cols: 12, gap?: "sm"|"md"|"lg", rows: Row[])
Row(cols_in_row?: [Col...])
Col(span: 1..Grid.cols, child: ComponentNode)
```

- `Grid.cols`：12 列基准（对齐主流栅格心智）
- `Col.span`：意图宽度；渲染期受 min footprint 约束（§3）
- v1 只做**显式 Row**（确定性最强、LLM 心智最简）；自动流式 packing
  （Grafana 式）留 v2 评估

### 2.2 示例

```text
grid = Grid(cols: 12, [
  Row([Col(span: 3, k1), Col(span: 3, k2), Col(span: 3, k3), Col(span: 3, k4)]),
  Row([Col(span: 8, trendChart), Col(span: 4, insight)]),
  Row([Col(span: 12, detailTable)])
])
```

单原语单心智：LLM 无需记忆 13 套模板签名；few-shot 一例覆盖全部构图可能。

### 2.3 动机案例（repro）

追问看板 dash_93b39bb9：`MonitoringLayout(..., anomalies: [FunnelChart,
DataTable(7 列)])` 在 400px 侧栏强制两列 → DataTable 挤压溢出。同内容以
Grid 表达：`Row([Col(span: 12, incidentTable)])`——DataTable min footprint
生效，任何容器下独占整行，不可能挤压。

## 3. min footprint 注册表（组件最小占用）

### 3.1 声明位置与双轨单位

| 轨 | 单位 | 声明方 | 用途 |
| --- | --- | --- | --- |
| 静态 | `minPx`（组件定义内） | 平台组件作者 | 渲染期强制底线 |
| 动态 | 按内容推导（如 DataTable ≈ max(320, 列数×90px)） | 运行时 | 内容变化自适应（20 列表 vs 3 列表不同底线） |
| 意图 | `Col.span` | LLM | 表达构图意图 |

三轨碰撞时优先级：**minPx（或动态推导）> span**——意图让位于正确性。

### 3.2 注册表形态（随 serverLibrary 元数据导出）

```text
componentMinFootprint: {
  DataTable:  { minPx: 480, derive?: (columns) => max(320, columns*90) },
  SpecChart:  { minPx: 320 },
  MetricCard: { minPx: 160 },
  ...
}
```

标定成本一次性；未标定组件默认 `minPx: 240`（保守兜底）。

## 4. 降级语义（渲染期强制，精确规则）

按序应用（每条都确定性）：

1. **可用列数**：`usableCols = floor(containerPx / (gridPx / cols))`——容器
   不足以容纳 cols 列的物理宽度时按比例收缩列宽（列数不变，列变窄）
2. **min 侵犯**：某 Col 的预估渲染宽 < 组件 minPx → 该 Col 升级为独占整行
   （span = cols），同行后续 Col 顺延换行
3. **span 溢出**：Row 内 span 合计 > cols → 超出部分换行（auto-wrap）
4. **连锁降级**：多个组件同时触发 min → 各自独占整行堆叠 = 单列保底
   （结构上不可能破版，最多退化为纵向滚动）
5. **专家逃逸**：`Col(minPxOverride)` 允许显式小于组件默认——低于可读极限
   时仍强制（保底不可逃逸）

**校验期反馈**（与渲染期强制并行，教育 AI）：

preview/compile 返回 `layoutWarnings: [{ statementId, reason, suggestion }]`，
例：`DataTable(7 列) min 480px > 当前 span 3 预估 300px → 建议 span 12 或
拆分列`。LLM 下一轮自修——渲染期兜底 + 校验期教学双保险。

## 5. 与既有体系的关系 / 迁移三阶段

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| **P1 原语落地** | 基座发布 Grid/Row/Col 节点 + min footprint 注册表 + 校验器（serverLibrary schema） | 本仓 L1 快照矩阵（布局×容器宽度×主题）作为 Grid 交付验收工具 |
| **P2 消费切换** | analytics prompt 指南：Grid 为默认构图工具（模板保留为「精选预设」）；遥测观测 Grid 采用率与 layoutWarnings 收敛 | 使用分布 + 警告率 |
| **P3 模板糖化（可选）** | MonitoringLayout 等模板内部重构为 Grid 预设配置；存量看板 DSL 继续渲染（向后兼容不迁移） | 存量渲染回归 |

dashboardCapture 兼容性已验证：捕获器按通用 element 树遍历（与组件类型
无关），Grid 节点内的取数组件 queries/bindings 提取不受影响。

## 6. 本仓配套（提案采纳前后的过渡兜底）

| 层 | 内容 | 状态 |
| --- | --- | --- |
| L2 防御审计 | 全布局网格类防御模式矩阵（ReportLayout 基准对比），产出基座修复清单 | 待做（纯分析，零依赖） |
| L1 快照矩阵 | 每布局 × 3 容器宽度 × 主题 → Playwright 截图基线 diff（复用宿主编译 CSS 作样式上下文） | 待做（需引入 playwright-core 决策） |
| L3 生成面标注 | 缺陷布局修复前在 prompt 指南标注真实适用条件（如 MonitoringLayout「适合宽视图」）；基座 Grid 落地后随 P2 解除 | 随基座节奏 |

## 7. 开放问题（需基座拍板）

1. Row 内子项是否强制等高（align-items 默认值）？
2. `Grid.gap` 主题化（token 对齐）还是固定像素？
3. minPx 动态推导函数放组件内还是注册表统一管理？
4. PPTX 侧是否需要对应物（固定画布场景优先级存疑）
5. 老模板退役时间表（P3 是否排期）

## 8. 提案方验收承诺

- Grid P1 交付时，本仓提供：13 布局代表性 DSL 夹具集 + L1 快照矩阵跑通报告
  + dash_93b39bb9 repro 回归用例
- P2 切换后，遥测（组件使用计数 + layoutWarnings 率）季度复盘一次

## 9. 基座评审意见（2026-12-21，Ginkgo 基座）

**总判定：采纳方向，两处修正后进入 P1。** 核心论证（响应式正确性不应依赖模板作者
预见一切）在架构上成立，且被基座现状**强化**——见 §9.1 事实核验。唯一 Required 级
修正是 §9.2 的模型归一。

### 9.1 事实核验（提案主张 vs 基座代码现状）

| 提案主张（§1.2/§1.1） | 基座代码现状 | 判定 |
| --- | --- | --- |
| MonitoringLayout 内容区起步 `grid-cols-2`、无防溢出；ReportLayout 起步 `grid-cols-1` | Monitoring:98 与 Report:67 **完全相同**：`grid-cols-2 md:grid-cols-4 @sm:grid-cols-2 @md:grid-cols-4 min-w-0`（容器级 min-w-0 与容器查询降级**均已存在**）；差异仅在 Report detail 区有 `[&>*]:min-w-0` 子项防护、Monitoring anomalies 区缺失 | **证据表失真**（描述为事故时点/旧代码状态，§9.1.1 按现状修订） |
| 事故机理 | Tailwind 内建 `@sm` = 24rem = **384px** → 400px 侧栏触发 `@sm:grid-cols-2` → 两列各 ~190px → 7 列 DataTable 溢出 | 机理成立，且容器查询对「内容需要多宽」无感知——CQ 硬编码正是旧范式的证据，**核心论证被现状强化** |
| 13 个固定布局模板 | 基座 `src/layout/` 实际 7 文件 / 10 导出（5 具名模板 + MetricGrid + Root） | 数字不符（修正 §1.1 表述） |
| dashboardCapture 通用遍历 | `collectComponentNodes` 按声明式 element 树递归（SpecChart 特判在位），与组件类型无关 | ✅ 成立 |
| min footprint 落点（serverLibrary 元数据导出） | `props/layout.ts` 为模板 props 零 React 依赖单源（React 面 + serverLibrary schema 面共用） | ✅ 落点判断正确 |

#### 9.1.1 事故根因修订表述（替换 §1.2 表格）

根因不是「ReportLayout cols-1 vs Monitoring cols-2」的模板间差异——两模板内容区
起步**相同**（cols-2 + @sm/@md CQ 降级 + 容器级 min-w-0）。真实差异与根因：

1. **子项级防护缺口**：Report detail 区有 `[&>*]:min-w-0`（子项防溢出），
   Monitoring anomalies 区没有——grid 子项默认 `min-width:auto`，DataTable(7 列)
   在 ~190px 子项内必然溢出；
2. **CQ 断点与内容无关联**：`@sm`(384px) 对「内容需要多宽」（7 列表 ≈ 480px+）
   无感知——容器查询只看容器不看内容，这正是提案论证的「作者预见宽度」范式缺陷
   的直接证据：**基座已经用 CQ 做过一轮模板级加固，仍漏**。

### 9.2 Required 修正：复用 DashboardSpec 2.0 既有 Grid 模型（模型归一）

基座 `chart-spec/dashboardSpec.ts` 的 **DashboardSpec 2.0 已有与本提案同构的
Grid 数据模型**，且 components 内无消费方（数据层先行、渲染未落地）：

| 提案节点 | DashboardSpec 2.0 既有 | 差距 |
| --- | --- | --- |
| `Grid(cols: 12, gap)` | `DashboardLayoutSchema { columns ≤24 默认 12, gap, rows }` | 无 |
| `Row` | `LayoutRowSchema { id, widgets }` | 无 |
| `Col(span: 1..cols)` | `LayoutGridItemSchema { id, colSpan 1..12, rowSpan? }` | 无 |
| min footprint 注册表 / 降级渲染器 / layoutWarnings | 不存在 | **真缺口** |

若按 §2 另起 Grid/Row/Col 新节点，将出现**两套 Grid 事实来源**，违反基座
「契约唯一事实来源」铁律。**修正后的 P1**：

- `chart-spec`：现有 schema 增补（min footprint 引用/降级声明位），**不新增
  Grid/Row/Col 节点**；
- `components`：Grid 降级渲染器（消费 DashboardLayout）+ `componentMinFootprint`
  注册表（挂 serverLibrary 元数据导出，§3.2 落点判断保留）+ layoutWarnings 校验；
- `props/layout.ts` 同源模式沿用：模板→Grid 预设映射（P3）落此处；
- 文档：`docs/ui-spec-rendering-spec.md` 增 Grid 章（渲染规范唯一事实来源）。

提案方动作：§2/§3 示例 DSL 改写为 DashboardLayout 表达（改动很小：
`Row([Col(span:3,k1)…])` ≈ `rows:[{widgets:[{id, colSpan:3}]}]` + footprint 引用）。

### 9.3 降级规则（§4）补充

五条规则确定性成立。补三点：

1. **第 0 步（首帧/SSR）**：min 侵犯判定需容器实测宽度（客户端测量）——首帧按
   minPx 保守假设渲染、测量后校正（一帧 shift，可接受）；写进规则文档；
2. **嵌套未定义**：`Col.child` 是否允许再嵌 Grid？v1 必须显式拍板（建议「允许
   一层嵌套、内层按独立容器降级」或「v1 禁止嵌套」）——不写清必出隐性 bug；
3. 打印/PDF 导出宽度天然进入降级计算 ✅，纳入快照矩阵。

### 9.4 开放问题拍板（§7）

| # | 基座拍板 |
| --- | --- |
| 1 Row 等高 | 默认 `align-items: stretch`；Row 级覆写留 v2 |
| 2 gap | **主题化**：sm/md/lg 映射 theme.css spacing token（像素字面量会撞 theme-contract 守卫） |
| 3 derive 位置 | **注册表统一管理**（单文件可审计）；组件内只留默认值常量 |
| 4 PPTX | deferred ✅；触发条件 = ppt 出现多卡片响应式排版需求 |
| 5 退役 | 遥测驱动（使用率≈0 连续两季度）；P3 默认不排期 |

### 9.5 基座侧遗漏项补清单

1. **编译/校验双面**：Grid 同时进 serverLibrary schema 面与浏览器渲染面
   （components 出口分层纪律，layering-guard 盯防）；
2. **流式渐进容错**：围栏流式期间 Grid 半成品（row 未闭合）——渲染器容错，
   与 UiSpecRenderer 容错三道防线衔接；
3. **docGenerator/componentDemos**：Grid 进 Prompt 组件文档与 demos 测试
   （props/layout.ts 单源自动覆盖 description 面）；
4. **快照矩阵基建更正**：playwright-core 已随 dsh-browser 在 HEAVY_DEP 链上——
   §6「引入 playwright-core 决策」**不存在**，L1 直接复用；
5. **主题守卫**：Grid 渲染器一律语义 token，禁任意值（ui-contract/theme-contract 拦截）。

### 9.6 评审侧已修与状态

评审过程中基座已确认/修复（与本提案相关的现状事实基线）：Monitoring 现状含
CQ 降级与容器级 min-w-0（§9.1）；Report detail 区子项防护为两模板唯一差异点；
`@sm` 断点 384px 与 400px 侧栏的触发链已实测核对。

### 9.7 验收对齐

- 修正后基座 P1 估 **3–5 天**（模型归一改动小，渲染器/注册表/校验为主），
  与 §8 承诺的夹具集 + 快照矩阵报告 + dash_93b39bb9 回归用例交付对齐；
- P2/P3 按本节节奏，基座无阻塞。

## 10. 基座附加评估：固定布局模板的必要性（回答「Grid 之后模板还要不要」）

**结论：有必要保留，但定位必须变——从「渲染组件」退为「语义预设糖」。**
且该评估反向修正本提案：**§5 的 P3 不能标「可选」**——采纳 Grid 后，模板只有
两个终态：糖化（P3）或退役，**原地保留模板组件不可选**（其硬编码响应式就是
永续缺陷面，这正是 §1.2 的教训）。

### 10.1 模板承载的四条价值（退役的代价）

1. **Token/输出效率**：`ReportLayout(title, kpis:[m1..m4], charts:[c1,c2],
   detail:[t1], insights:[i1])` ≈ 40 tokens 结构；等价 Grid 展开需每个元素包
   Col + 决策 span ≈ 90–110 tokens——20 组件监控看板差距更大；
2. **首代正确率**：span 决策从「模板设计者预先做对」变为「模型每次生成时决定」。
   min footprint 保证**不破版**，但兜底 ≠ 设计——降级到单列丢失构图意图；
   layoutWarnings 教学回路 = 额外返工轮次。模板糖是主动正确，警告是被动纠正；
3. **视觉一致性**：模板给同租户看板统一「房客风格」；纯 Grid 自由构图跨看板
   一致性退化；
4. **构图知识载体**：props/layout.ts 的 description（「周期性综合复盘用本模板/
   单主题深钻用 Root」）直接进 Prompt 组件文档——退役模板 = 构图知识要么塞
   few-shot（token 成本）要么丢失。

### 10.2 终态架构（双入口长期共存）

```text
LLM 围栏 DSL（双入口）
  ├─ 语义预设糖：ReportLayout(anomalies:[...]) …（构图知识载体，token 高效）
  └─ 自由构图：Grid/DashboardLayout 原语（非标准组合形态）
        ↓ 编译（语义区域 → span 映射表，落 props/layout.ts 同源模式）
DashboardLayout 唯一渲染事实（chart-spec 既有模型）
        ↓ 降级渲染器 + min footprint（minPx > span）
任何容器宽度不破版
```

P2 prompt 指南话术相应调整：「常规场景用精选预设（模板糖），非标准组合用 Grid
自由构图」——与提案 P2 方向一致，明确双入口长期共存。

### 10.3 退役判据与路径

- 遥测增加对比指标：**糖 vs 原生 Grid 的首代警告率/返工率**（§8 季度复盘范围
  扩大）——这是「是否退役某个模板」的唯一判据；
- Root（自由平铺容器）永远保留——它是 Grid 的退化形态入口；
- 逐模板独立判定，不做整体退役。

### 10.4 对本提案的修订影响汇总

1. §5 P3：「可选」→「**必要终态**（与退役二选一）」；
2. §1.4 非目标补一条：「不退役语义预设糖——构图知识载体与 token 效率依赖它」；
3. §8 验收补：P3 糖化后「糖编译产物 = 手写等价 Grid」的编译一致性测试；
4. §8 遥测项扩大：糖/Grid 生成质量对比纳入季度复盘。
