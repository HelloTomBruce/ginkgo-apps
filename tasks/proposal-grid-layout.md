# 基座设计提案：动态 Grid 布局原语（看板构图去模板化）

> 提案方：ginkgo-apps（analytics 首个消费方）｜2026-12-21
> 状态：草案 v1，待基座评审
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
