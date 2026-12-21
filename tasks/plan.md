# analytics 迭代规划：质量闭环与能力纵深

> 依据 2026-12-21 产品评审结论制定（四应用逐个过：analytics → ppt → video → design，
> 本文档是第一份，其余应用待各自评审后另立文档或并入）。
> 核心判断：analytics 的取数→分析→看板主链路与产物域四件套设计健康，
> 短板在「质量闭环靠人眼」与「产物是资产但缺少感知/联动」——本方案把评审
> 发现的迭代方向逐条转译为可验收任务。

## Overview

**产品定位**：深度数据分析应用 + 平台看板 REST 宿主（唯一 `dashboardToolbar`
声明者）。用户配置数据源后，以方法学引导完成「探查/确认 → 看板产出 → 产物
复用」闭环；看板是可沉淀资产（收藏 / 物化重放 / 模板 / 活看板刷新全自持）。

**业务流程现状**（代码实测链路）：

```text
配置数据源（cross-source-map.json 可选跨源映射）
  → 提问 → 方法卡引导（10 张卡 + presetQuery 合集推荐）
  → 双模式分流（prompt.ts 三套系统提示词）
     ├─ direct：流式生成 ```ginkgo DSL → schema 解析 → Canvas 渲染
     └─ plan：探查 → PlanReviewCard 确认 → 按已确认思路执行
  → 看板产物域四件套（收藏 CRUD / 物化重放 / templateRetarget / 活看板刷新）
```

**迭代主题**（对应任务）：① 质量闭环自动化（P0）；② 产物资产的用户感知
（P0）；③ 分析纵深与跨应用联动（P1）；④ 展示丰富度与流程体验（P1，
2026-12-21 补充评审）；⑤ 平台演进与规模面（P2）。

## 规划原则

1. **守卫优先于功能**：延续本仓「契约靠机器强制」的方法论——质量基线先于
   新特性，评估断言建不好不铺能力面。
2. **降级语义不破坏**：dashboardRefresh 的 replay-failed / spec-only 幻觉
   字段整体降级是数据正确性基石，任何新链路不得绕过（新增字段只增不改语义）。
3. **跨应用联动走契约**：analytics ↔ ppt 联动以收藏库 REST 为唯一数据接口，
   不引入应用间直接依赖；ppt 侧消费契约待 ppt 评审后对齐，本方案先落
   analytics 侧供给面。
4. **每任务全绿交付**：`pnpm build` + `pnpm test` 全绿跨任务存活，延续治理
   方案的铁律。

---

## Task List

### Phase 1 — P0 质量闭环（先建护栏再铺功能）

#### Task 1: Tier-B 评估从「人工审阅」升级为分层断言 + 夜间定时

**Description**：当前 `src/evals/tier-b.real-model.test.ts` 硬断言只锁「能解析
出看板」（结构成功），任务成功率 / token / 步数漂移仅打印对比靠人眼。prompt
或模型变更是否劣化全凭自觉跑——质量回归无门禁。本任务把评估升级为：分层
基线断言（结构成功必须全绿 + 任务成功率不低于基线减容差）+ GitHub Actions
夜间定时跑（有 Key 的 secret 才启用）+ 基线更新流程文档化。

**Acceptance criteria**：
- [ ] 任务成功率断言：固定问题集成功率 ≥ 基线记录值 − 10 个百分点容差
      （容差常量显式命名，避免脆弱抖动误报）
- [ ] 结构成功保持硬断言（现状不回退）；轨迹漂移仍打印但新增「超容差即红」
- [ ] `.github/workflows/eval-nightly.yml`：cron 夜间跑，无 `LLM_API_KEY`
      secret 时 job 显式 skip（不红）
- [ ] README / evals 文件头注明基线更新流程：何种改动允许 `-u` 重录、需附
      对比说明（对齐 prompt 快照的评审纪律）

**Verification**：
- [ ] 无 Key 环境 `pnpm --filter @ginkgolab/app-analytics test` 全绿（evals
      自动跳过路径不变）
- [ ] 有 Key 手动跑一次：断言生效；人为注入劣化 prompt（删认证段）→ 红Expected
- [ ] workflow 语法 `act lint` 或 dry-run 验证

**Dependencies**: None
**Files likely touched**: `src/evals/tier-b.real-model.test.ts`、
`src/evals/baselines/tier-b-baseline.json`、`.github/workflows/eval-nightly.yml`（新）、
`apps/analytics/README.md`
**Estimated scope**: M（3-5 文件）

---

#### Task 2: 活看板刷新失败的用户感知链路

**Description**：`dashboardRefresh` 降级语义数据面完备（spec-only 幻觉字段
物化失败整体 replay-failed、无新数据不落盘），但**用户无感知**——看板显示
旧数据却无任何标记，是最危险的静默失败。本任务打通「刷新状态 → 存储 →
REST → 客户端可见标记」链路。

**Acceptance criteria**：
- [x] 刷新状态记录：~~看板记录新增字段~~ **实跑修正（2026-12-21）**——
      `DashboardRecord` 是平台契约类型（@ginkgolab/components/dashboard），
      本仓自治原则不动基座；改为**旁路状态存储**（`refresh-state.json`，
      id → ok/partial/failed），REST 投影层合并输出，记录文件零改动、
      旧记录零迁移
- [x] REST 投影：list / get / refresh 响应均携带 refreshStatus（失败路径
      502 响应体也带，只增不改既有语义）
- [x] 客户端可见标记：画布头部徽标 + tooltip（OQ2 拍板最小面；收藏库
      列表角标二期）
- [x] 全链路集成测试：重放失败 → 状态落盘 → REST 可查 → 徽标数据源可达
      （含请求层失败不写状态、部分 stale 不碰 dataUpdatedAt 两条边界）

**Verification**：
- [x] `pnpm --filter @ginkgolab/app-analytics test` 全绿（271 例，含 7 例
      状态存储单测 + 4 例集成用例）
- [ ] dev-link 手动验证：制造一个重放失败的看板 → 界面出现 stale 标记
      （待本地 dev-link 环境验证）

**Dependencies**: None
**Files likely touched**: `src/server/dashboardStore.ts`、
`src/server/dashboardRefresh.ts`、`src/server/dashboardRoutes.ts`、
`src/client/AnalysisCanvas.tsx`
**Estimated scope**: M（3-5 文件）

### Checkpoint: Phase 1 ✅ 门槛
- [ ] 全仓 build + test 全绿
- [ ] 质量回归有门禁（夜间 eval 红 = prompt 劣化可发现）
- [ ] 静默失败有感知（stale 标记全链路可验证）

---

### Phase 2 — P1 能力纵深

#### Task 3: plan 模式追问链——服务端协议与上下文传递

**Description**：plan 模式现在是「确认一次 → 执行一次」，深度分析的自然形态
是追问链：确认思路执行后，用户继续追钻（换维度 / 下钻明细 / 对比切片），
无需重走探查。本任务落服务端侧：已确认思路 + 既有看板 DSL 作为增量上下文
进入后续请求的协议设计（prompt 增量约束段 + 请求 payload 扩展），先打通
单轮追问。

**Acceptance criteria**：
- [x] 请求协议新增追问语义：actionPayload.followupOf（客户端「继续分析」按钮
      携带原看板 id）；向后兼容（无载荷 = prompt 逐字节不变，接线测试锁定）。
      **协议边界（决策记录 #4 保存面隔离）**：① 载荷不持久化是 SDK 契约，
      不进保存面；② 追问产出 = 完整自包含新看板 DSL（可独立收藏，新
      origin.messageId → 新记录），原看板不被就地改写；③ 原看板数据更新
      语义属既有 refresh 通道，与追问互不混用
- [x] ~~getConfirmedExecutionPrompt 扩展增量约束段~~ **实跑修正**：改为独立
      `followup.ts`（readFollowupOf / buildFollowupContext /
      renderFollowupSection）在 buildSystemPrompt 接线点追加——与
      renderActionPayloadSection 同款先例（DATA only + 字段截断 + JSON 转义），
      两个 build 分支（confirm/普通）均注入，plan 分支不注入
- [x] 上下文裁剪：思路摘要而非全文（组件去重清单 ≤8 / 原 prompt 截 200 /
      取数面规模），token 纪律
- [x] followupOf 安全面：短字符串 id（≤64）+ dashboardStore.get 回查存在，
      无效引用静默跳过（console.warn 留痕）
- [ ] Tier-B 问题集补 2 个追问型用例入基线（依赖有 Key 环境实跑，与 T1 补跑
      一并）

**Verification**：
- [x] 全量测试全绿（followup 8 例 + analyticsServer 接线 4 例：有效引用 /
      不存在静默 / 向后兼容 / plan 分支不注入）
- [ ] 有 Key 手动跑追问用例：产出看板与上一版结构相关（非从零重造，待 Key）

**Dependencies**: Task 1（评估框架先行）
**Files likely touched**: `src/server/prompt.ts`、`src/server/index.ts`、
`src/evals/`、`src/server/prompt.test.ts`（快照）
**Estimated scope**: M（3-5 文件）

#### Task 4: plan 模式追问链——客户端追问交互

**Description**：Task 3 的客户端面：AnalysisCanvas / PlanReviewCard 支持
「继续追问」输入，追问请求携带 Task 3 协议字段；交互上明确「新分析 vs
追问」两种入口，避免用户困惑。

**Acceptance criteria**：
- [x] 看板产出后提供追问入口：画布头部「继续分析」按钮（Sparkles 图标，无
      data.id 不渲染）→ 点开展开面板：占位示例 chips（「换一个维度」「下钻
      Top 贡献」点击填充）+ 输入框 + 发送/取消——OQ3 拍板形态，不常驻
- [x] 追问请求走 Task 3 协议：onAction({ prompt, params.followupOf })，type
      缺省 = 普通消息（无模式迁移副作用）；params 走 actionPayload（不持久化，
      不进保存面）
- [x] 组件测试覆盖追问 / 新提问两条路径（5 例：面板展开 / 发送载荷精确匹配
      + 面板关闭 / chip 填充 + Enter 路径 + 空文本禁用 / 取消不发送 / 空态无入口）
- [x] 样式遵循本仓约定：语义 token 色彩类 + 关键尺寸内联（minWidth: 0），
      全部复用宿主已覆盖类

**Verification**：
- [x] 全量测试全绿（AnalysisCanvas 9 例）
- [ ] dev-link 手动走通：direct 出看板 → 继续分析 → 追问 → 看板迭代（待本地环境）

**Dependencies**: Task 3
**Files likely touched**: `src/client/AnalysisCanvas.tsx`、
`src/client/MethodologyModal.tsx`（入口复用评估）、新增追问输入组件
**Estimated scope**: S-M（1-3 文件）

#### Task 5: 方法卡生态化——卡定义数据化外置

**Description**：新增方法卡现在要动 `cards.ts` + 两个测试文件；registry 运行
时注册能力已验证（custom-x）但无数据面入口。本任务把卡定义转为数据驱动
（JSON/配置形态），cards.ts 退化为默认内置集 + 校验加载器，降低卡生态扩展
成本，为未来「自定义卡」预留配置化入口。

**Acceptance criteria**：
- [x] 卡定义外置为数据文件：`src/methodology/cards.data.json`（10 张内置卡
      忠实提取，roundtrip 逐字比对验证）+ `loadBuiltinCards` 严格校验加载器
      （缺字段/id 不合规/重复 id/空集显式报错，消息带 cards.data.json[i] 定位）
- [x] 内置 10 卡行为不变：现有 cards/registry/presets 测试零改动通过
      （cards.test 原有断言即零漂移验证器）
- [x] README「数据源与方法卡零硬编码」节补配置说明（内置卡 fail-fast /
      用户卡宽容跳过的容错语义刻意区分，已注明理由）
- [x] docsContract / gen:docs 链路不受影响（方法卡不进 manifest 契约区块；
      methodology 包导出面零变化）
- [x] 负例实验：注入缺字段/坏 id/重复 id/非数组/空集 → 加载器全部显式报错
      （8 例锁定）

**Verification**：
- [x] 全量测试全绿（cards 13 例含加载器 8 例；render/registry/presets 零改动通过）
- [x] 负例：注入 schema 不合的卡 → 加载显式报错（见上方负例实验）

**Dependencies**: None
**Files likely touched**: `src/methodology/cards.ts`、`src/methodology/loader.ts`（新）、
卡数据文件（新）、`README.md`
**Estimated scope**: M（3-5 文件）

#### Task 6: 分析→汇报联动——analytics 侧供给面（ppt 消费契约待其对齐）

**Description**：本仓自带 ppt 应用，看板收藏库是最自然的接缝：分析产出一键
进入演示工坊。ppt 侧消费能力待 ppt 评审后规划；本任务先落 analytics 供给侧
最小面——看板 REST 支持按 id 批量导出规范化快照（含 DSL + 物化数据引用 +
元信息），作为跨应用契约草案提交评审。

**Acceptance criteria**：
- [x] REST 导出端点：~~GET ?ids=~~ **实跑修正**：`POST dashboards/export`
      （body { ids }，去重后上限 20，缺失归入 missing）——POST 避免 GET 形态
      与 `dashboards/:id` 路由捕获歧义且载荷上限可控（与既有 POST 家族
      preview-query/from-template 同形）
- [x] 规范化快照：`{ contractVersion: 1, sourceApp, exportedAt, dashboards:
      [{ id/title/kind?/prompt?/dataUpdatedAt?/charts[]/dsl }], missing }`——
      charts = 有行数据的组件事实（statementId/component/title/chartType/rows）；
      行数据截断 100 条 + truncated 标记（控制 payload）；完整 DSL 权威附带
- [x] 结构文档化进 README 契约速查（第 7 条，标注草案 + 待对齐）
- [x] 契约测试：快照结构 / 行截断 / 缺 ids 400 / ids 超上限（5 例，对齐既有
      REST 面测试风格）

**Verification**：
- [x] 全量测试全绿（dashboardExport 模块探针验证 + httpRoutes 导出 5 例）
- [x] 负例：缺失 id 归入 missing（不阻塞有效导出）；超上限静默截断（不报错）

**Dependencies**: None（ppt 侧另行立项）
**Files likely touched**: `src/server/dashboardRoutes.ts`、
`src/server/dashboardHost.test.ts`、`README.md`
**Estimated scope**: S-M（2-4 文件）

### Checkpoint: Phase 2 ✅ 门槛
- [ ] 追问链端到端走通（server 协议 + client 交互 + eval 用例）
- [ ] 方法卡新增成本：只加数据文件不改核心代码
- [ ] 跨应用契约草案就绪（ppt 评审时可当场对齐）

---

### Phase 3 — 展示与流程体验（P1，2026-12-21 补充评审）

> 评审背景：平台 serverLibrary 共 26 组件，analytics prompt 覆盖面已广
> （9 种图表类型 / 4+ 布局模板 / FilterBar 与 ReactiveSimulator 交互组件
> 已进指令段），短板不在目录面而在**使用质量与流程顺滑度**。

#### Task 9: 组件使用遥测 + few-shot 补强（数据驱动）

**Description**：prompt 主示例只完整演示 8-9 个组件，RankingList /
ActivityTimeline / CohortRetentionLayout 等仅 1-3 次提及、无完整示例——这些
组件的生成质量全靠 API 文档，使用率必然偏斜，但现状无遥测证明。本任务先
落组件级遥测（生成产物中各组件出现计数，进既有遥测面），跑一段时间后
按数据补齐低频组件的 few-shot 示例。

**Acceptance criteria**：
- [x] 生成看板中组件使用计数进入遥测（键 = 组件名，不打内容）——实跑形态：
      本仓自治计数器 `data/usage/component-usage.json` + REST 投影
      `GET usage/components`（宿主统一遥测通道就绪后可迁移，采集点不变）
- [x] README 注明遥测字段含义与查看方式
- [ ] 遥测跑通后：低频组件（待数据定，预判 RankingList / ActivityTimeline /
      CohortRetentionLayout / ComboChart）各补 1 条 few-shot 示例入
      promptExamples（解析校验测试同步补）——**待数据积累**（W2 计数面
      已上线，按执行顺序留待空档期回调）
- [x] ActionButton 评估：拍板「不适用」——动作面属宿主/平台外壳，看板生成
      的按钮只降级为悬空普通消息；已在组件指南排除（Do NOT emit + 指向
      AnalyticsFilterBar 替代），prompt.test 断言锁定

**Verification**：
- [x] 全量测试全绿（componentUsage 7 例 + usage 路由 2 例 + prompt 断言 1 例）
- [ ] dev-link 生成若干看板 → 遥测面板可见组件分布（待本地环境）

**Dependencies**: None
**Files likely touched**: `src/server/prompt.ts`、`src/server/promptExamples.test.ts`、
遥测接缝（harness TelemetrySink）、`README.md`
**Estimated scope**: M（3-5 文件）

#### Task 10: 分析模式自动路由（direct / plan 建议卡）

**Description**：direct/plan 现在靠用户手动切，首次面对复杂数据源的新手
不知道该用 plan（先探查确认再出看板）。本任务做轻量自动路由：依据数据源
画像（表数量 / schema 摘要体量 / 是否首次分析该源）在提问侧给出模式建议
（非强制——熟手可忽略），降低 plan 模式的发现成本。

**Acceptance criteria**：
- [x] 路由规则显式化（`modeSuggestion.ts` 纯函数）：行数量级合计 ≥
      100,000 或画像表数 ≥ 5 → 建议 + 原因文案（数据驱动可解释，阈值常量
      显式命名）；画像缺维度不猜测
- [x] 建议落点：SourcePicker 下拉（提问入口辅助件）画像卡下方一行纯文案
      （「该源数据量较大（N 行）——建议先用规划模式（plan）明确分析思路」），
      不打断既有 direct 直出主链路；模式切换是宿主会话能力，应用不越权
- [x] 首次分析大源 → 建议；同会话不重复建议（会话内 Set 去重，模块单测
      锁定语义；重复提问不重复打扰）；小源不建议且不占用会话一次额度
- [x] 测试覆盖建议 / 不建议 / 会话一次三条路径（modeSuggestion 6 例 +
      SourcePicker 渲染 2 例）

**Verification**：
- [x] 全量测试全绿（modeSuggestion 6 例 + SourcePicker 11 例）
- [ ] dev-link 手动：新会话选大源提问 → 出建议行；老会话不重复打扰（待本地环境）

**Dependencies**: None（与 Task 11 共享数据画像面，建议先 11 后 10）
**Files likely touched**: `src/client/AnalysisCanvas.tsx`、
`src/server/schemaDigest.ts`、`src/server/index.ts`
**Estimated scope**: M（3-5 文件）

#### Task 11: 数据画像卡 + 动态推荐问题

**Description**：配完数据源直接提问，用户看不到「数据长什么样」；推荐问题
是方法卡静态 presetQuery 合并集，与实际数据无关。本任务落数据画像卡：
启用源的关键画像（行数量级 / 时间跨度 / 关键字段分布摘要），复用既有
schemaDigest 渲染链路；推荐问题在画像基础上动态生成（数据驱动而非纯卡
模板），帮用户跨出「不知道能问什么」的第一步。

**Acceptance criteria**：
- [x] 画像卡数据面（11a）：启用源可拉取画像（行数量级 / 时间字段跨度 / 枚举
      字段 top 分布）；只读聚合下推（COUNT / MIN-MAX / GROUP BY + LIMIT，
      不拉全量行）；标识符白名单（方言无关防注入）；TTL 缓存 1h + 陈旧
      缓存回退；REST `GET profile?sourceId=`（失败 available:false 200 语义）
- [x] 推荐面（11b，本轮交付）：`GET recommendations`——画像信号推荐打头
      （引用真实表名/字段/top 值，`buildProfileRecommendations` 纯函数，
      上限 3 条：时间跨度→趋势类；枚举维度→分布对比类），方法卡静态合集
      兜底；客户端 resolvePresetQueries 三级降级链（recommendations →
      methodology → 内置卡）
- [x] 画像查询失败静默降级：子查询按项丢（degraded 说明）；源不可用回退
      陈旧缓存；无缓存才 unavailable——不阻塞提问主链路
- [x] 客户端画像卡渲染：SourcePicker 下拉内嵌（单选源画像：行数/时间跨度/
      枚举 top，失败静默不渲染）

**Verification**：
- [x] 全量测试全绿（sourceProfile 12 例含 buildProfileRecommendations 4 例 +
      profile/recommendations 路由 4 例 + methodologyPresets 三级降级 5 例 +
      SourcePicker 画像卡 1 例）
- [ ] dev-link 手动：配 CSV 源 → 看到画像卡 → 推荐问题与数据相关（待本地环境）

**Dependencies**: None
**Files likely touched**: `src/server/schemaDigest.ts`（或新 profile.ts）、
`src/server/index.ts`、`src/client/SourcePicker.tsx`、
`src/client/AnalysisCanvas.tsx`（推荐问题面）
**Estimated scope**: M-L（4-6 文件，超 5 则拆：画像数据面 / 推荐面两步交付）

#### Task 12: 单查询失败的自动重试与口径修正

**Description**：分析中途单条查询报错（字段名错 / 权限 / 超时）现状是整体
降级，用户只能重新提问。本任务给执行引擎补单查询级恢复：报错信息回灌
LLM 修正重试（限次数），仍失败才降级——减少「差一步出结果」的挫败。

**Acceptance criteria**：
- [x] **实跑修正（2026-12-21）**：原案「报错回灌 LLM 修正」与刷新链路
      compute-only 基石冲突（零 LLM 是其安全与确定性设计，引入 LLM = 成本/
      延迟/Key 依赖/重放不确定性），改为**确定性原样重试一次**（瞬时故障：
      连接抖动/超时/锁冲突，`QUERY_REPLAY_MAX_ATTEMPTS = 2` 常量显式）；
      字段名级 SQL 重写同样不做（表名提取脆弱，属基座 datasources 能力位）
- [x] 确定性失败不重试：词法违规（assertReadOnlySql）/ 白名单拒绝 / payload
      非法在重试包装之外——重试无意义且放大故障面（测试锁定）
- [x] 重试仍失败才走既有整体降级，降级语义零变化（既有 14 例刷新回归全绿；
      白名单拒绝混合查询 → stale / 单条拒绝 → replay-failed 两条边界锁定）
- [x] 重试轨迹进遥测：`data/usage/query-replay-stats.json`
      （retries/repaired/exhausted，写队列串行化防并发丢更新，不记录查询
      内容），REST `GET usage/replay-stats`
- [ ] Tier-B 补 1 个「带字段陷阱」用例入基线（待有 Key 环境与 T1 补跑一并）

**Verification**：
- [x] 全量测试全绿（dashboardRefresh 20 例含重试 5 例 + queryReplayStats 4 例
      + replay-stats 路由 1 例）
- [ ] 有 Key 手动：构造字段名错误查询 → 观察修正重试轨迹（待 Key）

**Dependencies**: Task 1（eval 框架）
**Files likely touched**: `src/server/index.ts`（执行引擎段）、
`src/evals/tier-b.real-model.test.ts`
**Estimated scope**: M（2-4 文件）

### Checkpoint: Phase 3 ✅ 门槛
- [ ] 组件使用有遥测可查，few-shot 补强有数据依据
- [ ] 新手首次分析有模式建议与画像推荐问题兜底
- [ ] 单查询失败有自愈路径，整体降级语义零变化

---

### Phase 4 — 战略项（预研性质，产出物是结论/方案而非立即实施）

#### Task 7: 平台 0.5 兼容门预研

**Description**：`engines.platform: ">=0.3.0 <0.5.0"` 的上界门临近。预研基座
0.5 的 API 变更面（app-integration-guide 演进 / harness-core 契约包 breaking
changes），产出升级清单与工作量估计——四应用共用此结论，本任务只对
analytics 做试点评估。顺带向基座提出高级可视化需求评估（sankey / treemap /
waterfall 等 chart-spec 尚无的图型——平台天花板项，本仓只能提需求）。

**Acceptance criteria**：
- [ ] 升级影响清单落档（本任务正文或独立 docs/ 笔记）：受影响 API 点 +
      预估工作量 + 是否阻塞新特性
- [ ] 高级图型需求清单提交基座（含 analytics 真实场景用例）
- [ ] 结论回填 README 平台契约速查（若有新增实测教训）

**Dependencies**: None（需基座仓协作）
**Files likely touched**: `README.md`、预研笔记
**Estimated scope**: S（调研为主）

#### Task 8: 大结果集体面——采样/聚合下推策略设计

**Description**：查询 payload 上限 64KB 是门禁不是策略。设计大结果集的
采样与聚合下推策略（行数阈值 → 服务端采样 / SQL 聚合下推 → 前端分级渲染），
产出 RFC 级方案文档；实施另立任务。Task 11 的画像查询是本策略的第一个
消费方（画像只读聚合查询应直接复用下推结论）。

**Acceptance criteria**：
- [ ] 策略文档落档：阈值分级 / 采样确定性（可复现）/ 与物化重放的交互
- [ ] 明确不做面（避免过度设计）：如实时流式数据

**Dependencies**: None（Task 11 是潜在消费方）
**Files likely touched**: 策略文档（新）
**Estimated scope**: S（纯设计）

#### Task 13: 布局渲染保障体系——Grid 动态布局基座提案 + 过渡兜底

**Description**：回归期发现追问轮切换 MonitoringLayout 后窄容器渲染错乱
（dash_93b39bb9：内容区 2 列起步 + 无 min-w-0，DataTable(7 列) 挤压溢出）。
根因是架构性的：响应式正确性依赖「每个模板作者预见所有容器上下文」。
用户拍板方向（决策记录 #5）：**不做布局家族约束，改为推动架构层根治**——
动态 Grid 原语（Row/Col + 组件最小占用声明 + 渲染期确定性降级），设计提案
已落档 [proposal-grid-layout.md](proposal-grid-layout.md) 提基座评审。

**Acceptance criteria**：
- [x] 基座设计提案落档（DSL schema / min footprint 双轨 / 降级语义五规则 /
      迁移三阶段 / 开放问题，含事故 repro）
- [ ] L2 防御审计：全布局网格类防御模式矩阵（ReportLayout 基准对比），
      产出基座修复清单随提案提交（纯分析零依赖）
- [ ] L1 快照矩阵骨架：每布局 × 3 容器宽度 × 主题 → Playwright 截图基线
      （待拍板引入 playwright-core；落地后转为基座 Grid 验收工具）
- [ ] L3 生成面标注：缺陷布局修复前在 prompt 指南标注真实适用条件（随基座节奏）

**Dependencies**: 基座评审与排期（提案先行）；L1 需 playwright 依赖拍板
**Files likely touched**: `tasks/proposal-grid-layout.md`、审计脚本、
渲染夹具页、`prompt.ts`
**Estimated scope**: L2=S；L1=M（依赖拍板）

### Checkpoint: Complete ✅ 门槛
- [ ] Phase 1/2/3 全部任务关闭，五道门全绿
- [ ] Phase 4 预研结论回填（升级清单 / RFC 就位）
- [ ] ppt / video / design 评审后：各自规划文档 + Task 6 契约对齐

---

## Risks and Mitigations

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Tier-B 断言容差拍不准（模型抖动误报/漏报） | 中 | 容差常量 + 首两周观察期只告警不阻塞，数据充分后收紧 |
| 刷新状态字段污染既有消费方 | 中 | 只增字段不改语义；REST 投影向后兼容测试先行 |
| 追问链上下文膨胀（多轮 token 失控） | 中 | Task 3 只做单轮追问；上下文带裁剪（思路摘要而非全文） |
| 方法卡外置破坏 prompt 快照 | 中 | 卡数据文件与 cards.ts 分层，快照断言锁加载产物等价 |
| ppt 联动契约单边先行返工 | 低 | 导出端点独立可测；契约草案显式标注待对齐项 |
| 平台 0.5 门突变 | 中 | 预研提前于需要；manifest 上界门是既有机制，升级是显式动作 |
| few-shot 补强反而偏置组件选择（示例多了→滥用） | 中 | 遥测先行为据；示例强调「适用条件」而非仅形态；Tier-B 对比生成质量 |
| 画像卡大表查询拖慢首屏 | 中 | 聚合下推 + LIMIT + 缓存（Task 8 策略承接）；失败静默降级 |
| 自动重试掩盖真实口径错误（越改越偏） | 中 | 重试上限 1-2 次；修正轨迹遥测可审；降级语义不变 |
| 模式自动路由打扰熟手 | 低 | 建议卡一次性、可忽略；重复问题不重复建议 |

## Open Questions（需要拍板）

1. ~~Tier-B 夜间跑的 Key 来源~~ ✅ 已拍板（2026-12-21，见决策记录 #1）
2. ~~刷新失败标记的交互形态~~ ✅ 已拍板（2026-12-21，见决策记录 #2）
3. ~~追问入口的信息架构~~ ✅ 已拍板（2026-12-21，见决策记录 #4；W3 开工，用户同时关切保存面隔离——见 Task 3 协议边界）

## 决策记录（2026-12-21 用户拍板）

| # | 决策 | 落点 |
| --- | --- | --- |
| 1 | OQ1：**断言框架先行，workflow 后补**——本机无 LLM Key，先落分层断言与无 Key 跳过路径；夜间 workflow 与 Key 方案（Secret vs 本机 crontab）待用户提供 Key 时一并定 | Task 1 范围收窄（workflow 部分移出，其余验收不变） |
| 2 | OQ2：刷新失败标记取**最小面**——看板卡片与详情内 stale 徽标 + tooltip（「数据未更新，重放失败」）；收藏库列表角标二期 | Task 2 客户端面验收细化 |
| 3 | **执行顺序**按五波次推进（见下节），单线串行为主 | 全局 |
| 4 | OQ3：追问入口**收进「继续分析」按钮**（看板产出后出现，点开显示追问输入 + 占位示例）。用户同步关切保存面隔离，已查实：操作载荷走 actionPayload（SDK 契约：不参与模式判定、**不持久化**、不进保存面）；追问产出为新记录（origin.messageId 不同），原看板不被污染 | Task 3/4；保存面隔离设计见 Task 3 协议边界 |
| 5 | **换布局是合理行为，不约束 LLM**（回归期拍板）：MonitoringLayout 窄容器渲染错乱的根因是布局模板硬编码响应式的架构缺陷，方向改为推动**动态 Grid 原语**（Row/Col + 组件最小占用声明 + 渲染期确定性降级）架构层根治；过渡期 L2 防御审计 + L1 快照矩阵兜底存量布局 | Task 13；提案见 proposal-grid-layout.md |

## 执行顺序（2026-12-21 拍板）

```text
W1  T1 eval 分层断言 ∥ T2 刷新感知      ← 两个 P0；T1 解锁 T3/T12 两路下游
W2  T9 遥测（仅计数面）+ T11 画像卡      ← 遥测尽早，数据积累决定 few-shot 补强时点
W3  T3 → T4 追问链（严格串行）∥ T12 重试
W4  T10 模式路由 + T5 方法卡外置 + T6 快照供给
空档 T9 few-shot 补强（数据驱动）/ T7、T8 预研
```

关键调整：**T9 拆两半**——遥测计数面提至 W2（数据积累越早越好），
few-shot 补强留待数据充分；否则补强会断层到计划末尾。
每任务全绿交付，单会话单任务；OQ3 在 W3 开工前拍板。

## Parallelization

- Phase 1 内 Task 1 / 2 相互独立，可两路并行；
- Task 3 → Task 4 严格串行（协议先行）；Task 5 / 6 独立，可与追问链并行；
- Phase 3 内 Task 9 / 11 / 12 相互独立；Task 10 建议在 Task 11 后（共享画像面）；
- Phase 4 两项均为预研，随时可插入空档，不占实施主线。
