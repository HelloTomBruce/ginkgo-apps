# analytics 工作台激活规划（工具化 · 文件真源版）

> 2026-12-23 修订版（取代 2026-12-22 消息自提取方案）。对齐裁决：**看板是落盘的
> 具体文件，看板的增删改以工具暴露给基座**——与 design/ppt/video 的产物形态同构
> （ppt: `decks/deck.spec.json`；video: 工程文件；本应用此前唯一没有产物文件的应用）。

## 0. 为什么是工具 + 文件（对比被否决的消息自提取）

| 维度 | 消息自提取（已否决） | 工具 + 文件（本方案） |
|---|---|---|
| 真源 | 对话消息文本（脆弱，依赖围栏正则） | workspace 文件（可 diff、可 git、可重放） |
| 编辑 | 每次修改=重新输出整段围栏 | `dashboard_update` 增量修改，工作台实时反映 |
| 跨会话 | 消息归档后需重新提取 | 文件天然持久，重进会话即在工作台 |
| 平台一致性 | analytics 私有兜底 | 与兄弟应用产物形态完全同构（标杆一致性） |
| 交互 | 只读渲染 | LLM 可编程：改标题、换图型、增删区块都是工具调用 |

既有诊断仍然成立：画布空态的根因是 `AppWorkspaceProps` 无内容通道；本方案下
**文件就是内容源**，画布读文件渲染，不再需要宿主塞数据。

## 1. 文件真源设计

**落盘位置**：`<sandboxDir>/dashboards/`（git 仓库时随工程版本化）。

**单文件形态**（推荐）：`dashboards/<id>.dash.json`——与 isomorphic
`DashboardRecord` 直接同构（id/title/dsl/queries/bindings/transforms/
origin/dataUpdatedAt/createdAt/updatedAt），一个文件自描述：

```json
{
  "id": "dash_1a2b3c4d",
  "title": "Q3 渠道复盘",
  "dsl": "root = Root([...]) ...",
  "queries": [{ "id": "q_x", "sourceId": "mysql-orders", "kind": "sql", "payload": "SELECT ..." }],
  "bindings": { "grid": "q_x" },
  "dataUpdatedAt": 1766450000000,
  "origin": { "messageId": "msg_9f" }
}
```

- DSL 与取数定义同文件 → 活看板刷新（queries/bindings 重放）与收藏沉淀的
  输入一次到位，无需 companion 文件
- 写入策略：整体替换（不可变值对象，与现有 dashboardStore 同哲学），原子写
  （tmp + rename）
- 校验：写入前过 `validateDashboardFields` 同源规则（dsl ≤2MB 等），
  传 `@ginkgolab/app-analytics/isomorphic` 的形状守卫
- 目录内坏文件静默跳过（沿用 config.ts 容错哲学）

**与 REST 收藏的关系（双轨）**：
- **文件 = 会话工作集**：工作台画布的真源，增删改全走工具
- **REST 收藏（既有 dashboardStore）= 沉淀资产**：跨会话/跨应用可见；
  「收藏」动作 = 文件 → REST upsert（queries/bindings 直接取自文件，
  不再依赖 captureDashboardQueries 从消息提取）
- 模板/物化预览/刷新引擎全部照旧作用于文件副本

## 2. 写入通道：基座沙箱工具（修订裁决）

**所有文件写入由基座完成**——应用不自带 fs 写工具。基座 `@ginkgolab/sandbox`
的 `createSandboxTools` 已提供权限档控的文件工具面（`write_file` / `edit_file` /
`read_file` / `list_dir` / `run_command`，readonly 档写工具缺席），ppt 同款装配。

应用侧职责收敛为 **prompt 纪律段**（`dashboardToolsSection`，build/confirmed 档
注入、按 `ctx.workspace?.sandboxDir` 同源判定）：路径约定
`dashboards/dash_<8hex>.dash.json`、单 JSON 形状（id/title/dsl/queries/bindings/
prompt/createdAt/updatedAt）、围栏展示 + 必须落盘、修改先 read_file 再整份写回、
list_dir 防重复、queries 行 verbatim。

（原自研 dashboard_* 五工具方案已撤销：应用不写 fs，写入面 = 基座沙箱工具。）

## 2b. 工具面（getTools 增量装配，模式对齐 ppt）——已撤销，留档

`createAnalyticsServer` 的 `getTools` 增加 dashboard 工具组
（`ctx.workspace.sandboxDir` 已在 AppServerContext，ppt 同款取法）：

| 工具 | 入参 | 语义 |
|---|---|---|
| `dashboard_create` | title, dsl, prompt?, queries?, bindings? | 新建 `.dash.json`（id 服务端生成），返回 id + 文件相对路径 |
| `dashboard_update` | id, {title?/dsl?/queries?/bindings?...} | 局部更新（活看板字段合并语义复用 `mergeLiveFields`）；dsl/queries 变更自动回填 dataUpdatedAt |
| `dashboard_delete` | id | 删除文件 |
| `dashboard_list` | — | 摘要列表（不含 dsl 全文，updatedAt 降序） |
| `dashboard_get` | id | 详情（DSL 全文，供模型增量修改前读取） |

工具描述要点（防幻觉锚点）：dsl 必须是合法 ginkgo-lang（root = Root(...) 起始）；
queries/bindings 必须来自真实工具结果行；创建前先 `dashboard_list` 防重复。

**prompt 协同**（`prompt/sections/` 新增 dashboardToolsSection）：
- build/confirmed 档：生成看板后**必须调 `dashboard_create` 落盘**（围栏照常输出
  供消息内即时渲染——围栏是"展示"，文件是"资产"）
- 修改既有看板：调 `dashboard_update`，禁止重新输出整段围栏（工作台实时反映，
  消息流不被重生成噪音淹没）
- 输出语言指令等既有段落不动；golden 基线按评审后刷新

## 3. 工作台画布改造（读文件渲染）

| # | 任务 | 内容 |
|---|---|---|
| W1 | 文件读取通道 | 画布经宿主工作区文件 API 读 `dashboards/` 目录（`workspace.sandboxDir` 已在 props；宿主 /api/workspace 已有文件通道，缺通用读则列 P3 提案）；短期兜底：应用 REST 增只读端点 `GET dashboards/workspace`（server ctx 同样持有 workspace） |
| W2 | 内容源改造 | `AnalysisCanvas`：`data` → 工作集文件列表（切换器）→ 选中文件渲染；`onRefresh`/轮询感知工具落盘后的变更；`isStreaming` 期间尾随"生成中"占位 |
| W3 | 工作集切换器 | 见 §3.1 多看板切换设计（数据流 / 自动跟随策略 / 筛选隔离 / 边界） |
| W4 | 收藏/刷新进画布 | 工具栏「收藏」= 文件 → REST upsert；「刷新」= 文件 queries 重放回填（复用 dashboardRefresh 引擎，写回文件），失败走 RefreshBadge 感知链路 |
| W5 | 交互闭环（原 P2 保留） | filterBus 筛选注入追问、点图追问模板、前后版本对比——追问 `followupOf` 改指向文件 id |

### 3.1 多看板切换设计（工作会话必然产生 N 个看板）

**数据流**：`dashboards/` 目录即工作集（文件天然多实例）。画布维护
`{ list: DashboardFileSummary[], activeId: string }`：

```
工具落盘（dashboard_create/update）→ 文件变更（onRefresh / 轮询 2s，仅 isStreaming 期间）
  → 画布重扫目录 → list 增量合并 → 按 §切换策略决定 activeId → DashboardScopeProvider(scopeId=activeId) 重挂
```

**UI 形态**：画布头部工具栏下方加工作集条——横向 tabs（≤5 个）+ 溢出下拉：
每项显示标题（meta.title）+ 相对时间（`formatRelativeTime` 既有）；当前项高亮；
收藏过的看板带 ★ 角标（查 REST 收藏列表的 origin/messageId 比对）。

**切换策略（关键产品决策）**：
1. **初始打开**：localStorage `analytics.canvas.active.<sessionId>` 有值且文件仍存在
   → 恢复；否则取 `updatedAt` 最新
2. **自动跟随**：`isStreaming` 期间扫描发现**新文件** → 显示
   「📊 新看板《title》已生成 · 切换查看」的轻提示条，**默认自动切换**
   （刚生成就想看是主流意图）
3. **手动优先**：用户一旦手动点击某个 tab，本次会话关闭自动跟随（提示条仍出现，
   改为点击式）；新会话重置
4. **流式防抖**：LLM 连续 `dashboard_update` 同一 id 时不重挂载渲染器
   （scopeId 不变，`UiSpecRenderer content` 原地更新），避免筛选状态丢失

**筛选与追问的作用域绑定 activeId**：
- `DashboardScopeProvider scopeId={activeId}`（现实现已是 id 驱动，切换天然隔离
  各看板的筛选状态，互不串扰）
- FollowupPanel 的 `followupOf: activeId`——追问永远指向"正在看的那块"，
  切换后追问上下文随之切换（服务端 followupSection 读对应文件的
  queries/bindings 摘要）
- 「与上一版对比」：同 sourceId 相邻两文件并排（activeId 与其前一个）

**边界处理**：
- activeId 指向的文件被 `dashboard_delete` 删除 → 回落最新文件 + toast 告知
- 目录为空 → 引导空态（三条卡：发起分析 / 打开收藏 / 查看组件目录）
- 文件数上限：>50 个时列表按 updatedAt 截断并提示（工作集是会话级，历史沉淀
  走收藏）

## 4. 既有链路的归并

| 既有机制 | 处置 |
|---|---|
| 消息围栏收藏（DashboardBlockExtension） | 保留：从围栏直接收藏走 REST（无文件，纯快照语义）；画布收藏走文件→REST（全量语义） |
| dashboardCapture（消息→queryRows 提取） | 收藏主路径改读文件后降级为围栏收藏的兜底 |
| REST dashboardStore（收藏/模板/刷新） | 不动，继续作沉淀资产层；文件→收藏为单向晋升 |
| specRefresh / 活看板刷新 | 输入从 REST record 扩展为"文件或 record"，引擎零改动 |

## 5. 排期

| 里程碑 | 内容 | 预估 |
|---|---|---|
| M1 | 文件存储层（schema 复用 + 原子写 + 目录扫描）+ 5 工具装配 + 单测 | 2 天 |
| M2 | prompt 协同段 + golden 刷新 | 0.5 天 |
| M3 | 画布改造 W1-W4（读文件/切换器/收藏/刷新） | 3 天 |
| M4 | 交互闭环 W5 + 全链路走查（生成→落盘→画布渲染→修改→收藏→刷新） | 2 天 |

验收红线：599 测试不回退；工具面有无 workspace 两种 ctx 下降级不崩（无沙箱会话
工具缺席 + prompt 段不宣称，对齐 ppt 的 diagram_* 装配失败留痕模式）；
文件写全部经 safe path 解析（防路径穿越，对齐宿主 resolveSafeWorkspacePath）。

## 6. P3 平台提案（标杆前瞻，另行立项）

1. 工作区产物文件 → 工作台画布的变更推送通道（现阶段 onRefresh/轮询兜底）
2. `AppWorkspaceProps` 产物通道正式化：应用声明产物目录，宿主统一提供
   文件读 API 与变更事件——本应用落地后即成为该 RFC 的参考实现


---

## 实施完成记录（2026-12-22/23）

M1-M4 全部落地（M1 按修订裁决撤销自研 fs 工具，写入走基座沙箱 write_file）。
最终验证：tsc 0 错 · 608 测试全绿 · golden 双态基线一致 · build + IIFE 冒烟通过。

| 里程碑 | 交付 |
|---|---|
| M1 | ~~5 工具~~ → 撤销；写入面 = 基座 write_file（prompt 纪律段锁路径/形状） |
| M2 | dashboardToolsSection（build/confirmed 注入、sandboxDir 同源判定、空段字节中性、golden 双态锁定） |
| M3 | dashboardWorkset 客户端 + useDashboardWorkset（§3.1 切换策略）+ AnalysisCanvas 改造（切换条/收藏/流式占位/内容源兜底链） |
| M4 | W2.1 筛选→追问上下文（DATA-only 尾注 + 面板展示 + 筛选模板 chip）；W2.2 initialText 预填通道（点图追问的挂点已备） |

遗留（后续迭代）：
- W2.3 指标卡阈值越界追问入口（MetricCard 层挂 initialText 通道即可）
- W2.4 前后版本对比视图
- P3 平台提案：工作区产物文件 → 画布变更推送（现阶段轮询兜底）；AppWorkspaceProps 产物通道正式化

## 评审（code-review-and-quality，双代理 + 横切）后状态（2026-12-23）

1 Critical（轮询缺 hasRequest 依赖）+ 9 Required + 全部 Consider 已闭环：
- 客户端：C1 轮询依赖 / R1 scan·rescan catch / R2 useAsyncResource 序号作废契约 / R3 死代码删除 / R4 筛选值清洗（剥离控制字符 + 120 上限，展示与上送同口径）
- 服务端：F1 UPDATE_GOLDEN 精确匹配 + 写后回读 / F2 网关类型收窄 / F3 注释收敛 / F4 配置根容错 / N1-N4
- Consider：Co1 流式期跳过标题水合（热路径零成本，流束后补齐）/ Co2 pendingNewIds 聚合 / Co5 定时器清理 / F5 构建期数据口径注释 / 类型出口收敛 dashboardStore 单点
- 35 个 def 拆分残留 unused-import 清零（eslint 0）
验证链：tsc 0 错 · 609 测试全绿 · golden 双态一致 · eslint 0 · build + IIFE 冒烟。
