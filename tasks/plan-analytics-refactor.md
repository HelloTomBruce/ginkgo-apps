# analytics 应用架构优化实施方案

> 2026-12-22 评审版。范围：`apps/analytics`（@ginkgolab/app-analytics v0.4.6）。
> 基线事实：src 18,089 行 / test 10,771 行；最大文件 `server/dashboardStore.ts` 814 行、
> `dashboard-lib/charts/registry.tsx` 618 行、`server/index.ts` 573 行（26 处横向 import）。

## 0. 目标与不做什么

**目标**（按优先序）：
1. server 侧建立包内分层与组合根，收敛单例网络，恢复可测试性与演进空间
2. prompt 域段落化 + 数据化外置（解除 README P1「few-shot 数据驱动补强」的结构性阻塞）
3. 封装边界从注释纪律升级为模块系统强制（出口收窄 + lint 规则）
4. 把已验证良好的「方法卡注册表模式」推广到布局 / prompt / 路由组域，统一扩展范式

**不做**：不改业务行为、不改 REST/动作网关对外契约、不动 manifest/install 双通道 parity 语义、
不迁移存储格式（`data/dashboards/*.json` 保持）。所有阶段验收标准均为：**全量测试绿 +
`pnpm build`（含 verify-pack / verify-client-runtime）绿 + dev/install 两通道 prompt 逐字节一致**。

> **标杆前瞻（非本期交付物）**：本应用定位是未来 ginkgo 平台应用的参考实现。
> 本期重构不产出平台级文档/脚手架，但所有设计决策须满足一条约束——
> **可提炼性**：范式（注册表/接缝/双通道 parity）在包内自洽成体系、命名与目录自解释、
> 范式间不互相纠缠，未来向上提炼为平台规范或 SDK 基建时只需"抽出"而无须"解耦"。
> 具体落点见 §1 原则与各任务验收注记；扩展决策树等平台化产出明确留待后续。

## 1. 总体原则

- **沿现有依赖方向做包内再分层**，不推倒重来；每步独立可回滚
- **先移动后改造**：P0 全部是纯移动 + 改 import（行为零变化），P1 起才动逻辑
- **好样板即范式**：方法卡（validate + 覆盖合并 + warnings 容错 + 来源可追溯）是本仓库的
  参考实现，其余域向它对齐，不发明第二套机制
- **可提炼性**（标杆前瞻约束）：每个范式独立自洽、可在包边界上整体抽出——
  注册表模式不绑定具体域、接缝模式不感知宿主实现、目录命名即文档。
  本期不产出任何平台级文档/脚手架，重构完成后的提炼工作另行规划
- 每阶段结束跑一次 `pnpm --filter @ginkgolab/app-analytics build && pnpm --filter @ginkgolab/app-analytics test`

---

## 2. 分阶段任务

### Phase 0 — 基线锚定（半天）

| # | 任务 | 验收 |
|---|---|---|
| T0.1 | 跑 `pnpm build` + `pnpm test` 全绿，记录基线；对三模式 system prompt 做逐字节快照（plan/build/confirmed 各取一条样例消息生成），存为 `prompt.golden.md` | 基线快照入库，后续任何 prompt 改动必须 diff 为零或评审通过 |
| T0.2 | 盘点 `dashboard-lib/index.ts` 当前公共出口的**实际消费方**（grep 全仓），产出「允许深引清单」供 Phase 3 收窄用 | 清单入库 tasks/ 或 PR 描述 |

### Phase 1 — server 分层与组合根（约 1 周，纯移动）

| # | 任务 | 内容 | 验收 |
|---|---|---|---|
| T1.1 | 拆 `createAnalyticsServer` | 拆为 `server/composition/` 下 5 个纯函数模块：`buildTools` / `buildSystemPrompt` / `buildTaskHooks` / `buildArtifactProtocol` / `buildActionGateway`；`composition/index.ts` 只做装配（≤50 行） | `server/index.ts` 变薄壳（≤150 行，只留 re-export）；analyticsServer.test 原断言全绿 |
| T1.2 | 独立导出各归各域 | `analyticsDeliverable` / `analyticsNoApiKeyMessage` / `buildAnalyticsSummaryPrompt` / `AnalyticsDashboardRecordLike` 迁入对应域文件，index 仅 re-export 保出口稳定 | 出口集合不变（契约守卫不破） |
| T1.3 | `dashboardStore.ts` 三拆 | `dashboardSchema.ts`（常量 + `validateDashboardFields` + `deriveDashboardTitle`，纯函数零 IO）→ `dashboardFsStore.ts`（`createDashboardStore` IO 实现）→ `dashboardStore.ts`（仅单例一行 + re-export） | 校验纯函数可脱离 fs 单测；现有 store 测试不改断言 |
| T1.4 | 单例依赖注入收口 | `dashboardStore` / `getDefaultCrossSourceRegistry` / `resolveAnalyticsStorageDirs` 不再被模块顶层 import 单例——一律经 deps 传入（工厂已有，改调用方） | grep 顶层单例 import 归零；`httpRoutes`/`dispatchAction` 经 deps 拿 store |

**目录目标**：
```
src/server/
  composition/        # createAnalyticsServer 装配（唯一组合根）
  prompt/             # Phase 2 展开
  dashboards/         # store/refresh/materialize/retarget/routes（产物域）
  analytics/          # tools/crossSource/schemaDigest/followup/sourceProfile（编排域）
  observability/      # componentUsage/queryReplayStats
  http/               # httpRoutes 组装 + 动作网关
```

### Phase 2 — prompt 域段落化与数据化（约 1 周）

| # | 任务 | 内容 | 验收 |
|---|---|---|---|
| T2.1 | prompt 段落模块化 | `server/prompt/sections/`：每个可复用段落一个导出函数（`sourceSection(summaries)`、`certifiedSection(matches)`、`layoutExamplesSection(examples)`、`methodIndexSection`…）；`assembler.ts` 按三模式纯组合 | 与 `prompt.golden.md` 逐字节一致（diff 零）；`prompt.ts` 原文件删除，出口由 `prompt/index.ts` 承接 |
| T2.2 | 守卫降本 | prompt 快照测试从整段快照改为**段落级快照**（每 section 一 snapshot）；三模式组装只测「段落清单顺序」 | 新增段落/调整单段落只需更新对应 snapshot |
| T2.3 | 布局域改造为「布局卡」注册表 | `layoutRouter` 的 `LAYOUT_KEYWORDS` + 范例外置为 `config/layout-examples.json`（schema：id/keywords/example/priority），复用 `validateCards` 的 validate+warnings 模式；热加载沿用 `methodologyLoader` 先例；TS 内置一组兜底 | 选择函数纯函数签名不变；`layoutRouter` 不再 import `prompt.ts`（反向依赖解除）；JSON 坏文件跳过 + warn |
| T2.4 | 动作名常量化 | `AnalyticsAction` 类型联合 + `ANALYTICS_ACTIONS` 常量表，`dispatchAction` case 与客户端发起共用 | 魔法字符串归零；新增动作有编译期保护 |

### Phase 3 — dashboard-lib 边界收紧（约 3-4 天）

| # | 任务 | 内容 | 验收 |
|---|---|---|---|
| T3.1 | `serverLibrary.ts` / `docGenerator.ts` 迁出 dashboard-lib | 迁至 `server/`（或独立 `dashboard-server/`）；消费方改 import | 新增 lint 规则：`dashboard-lib/**` 禁 import `node:*`（eslint no-restricted-imports），CI 生效 |
| T3.2 | 公共出口收窄 | `dashboard-lib/index.ts` 只留三类出口：①组件 + Def ②`analyticsLibrary`/`chartRegistry` ③公共类型；`filterBus` 原语、`parseProp`、CSV 工具改深引（仅 SpecChart/FilterBar/AnalysisCanvas 等内部消费） | 按 T0.2 清单逐个改消费方；出口集合与清单一致；打包体积（client-runtime IIFE）不增 |
| T3.3 | 图表组件三职责分离 | 每个图表目录：`XxxChart.tsx`（React 组件）+ `def.ts`（defineComponent）+ demo；`registry.tsx` 改为从各 `def.ts` 聚合，只留分组与派发逻辑 | `registry.tsx` ≤ 200 行；11 图型全枚举守卫不变 |
| T3.4 | variants 声明下沉 | `ENTRY_VARIANTS` 从 index 手写改为 defineComponent 层声明、清单派生（与 CATALOG_GROUPS 哲学一致） | 新增多 variant 组件零 index 改动 |

### Phase 4 — client 规范化与守卫减负（约 1 周，可按需裁剪）

| # | 任务 | 内容 | 验收 |
|---|---|---|---|
| T4.1 | `useAsyncResource` 通用 hook | 加载/错误/空态/重试收敛；`DashboardsTab`(570) / `CrossSourceSettings`(547) / `ComponentCatalogModal` 接入 | 三文件合计 ≥ 300 行净减；交互行为不变（现有测试全绿） |
| T4.2 | `AnalysisCanvas` 形态拆分 | 全屏覆盖态抽 `CanvasOverlay` 包装层，组件本体只管内容 | 条件样式分支归零 |
| T4.3 | i18n 按域拆分 | `i18n/canvas.ts`、`i18n/dashboards.ts`…；聚合出口与 `useAnalyticsT` 契约不动 | 336 key 无丢失（key 集合守卫测试） |
| T4.4 | 守卫体系语义化 | 类型 parity 改类型测试；re-export 清单守卫改为出口集合对比 | Phase 1-3 期间实际需要手改的守卫 ≤ 3 个/阶段 |
| T4.5 | 插槽声明统一 | `sidebarQuickActions`/`settingsSections` 改走 clientContract 投影 + runtime 补 Component（对齐 sidebarTabs 既有模式） | 同一插槽体系单一种声明方式 |

## 3. 依赖关系与排期

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 4
  基线      纯移动       prompt域     lib边界      可裁剪
            (1周)       (1周)       (3-4天)      (1周)
```

- T2.3（布局卡）依赖 T1.4 的 DI 收口（注册表经 deps 注入）
- T3.2 依赖 T0.2 的消费方清单
- Phase 4 各项互相独立，可拆散穿插或降级为 backlog
- 总量：**3.5-4.5 周**（单人）；Phase 1+2 是必做核心，Phase 3 强烈建议，Phase 4 按需

## 4. 风险与对策

| 风险 | 等级 | 对策 |
|---|---|---|
| dev/install 双通道 export 面漂移 | 高 | T1.2 明确「出口集合不变」验收；每阶段跑 verify-pack；契约守卫先加后改 |
| prompt 重组引入字符级差异（空行/换行聚合） | 高 | T0.1 golden 快照是硬门；T2.1 用逐段拼接 + 显式分隔符函数，禁止模板字符串内手写空行 |
| 出口收窄打破包外消费方（宿主或兄弟包） | 中 | T0.2 全仓 grep 消费方先行；深引改动逐个提交，可按消费方回滚 |
| 路由声明顺序（字面段先于参数段）被重组破坏 | 中 | T1.1 保持 httpRoutes 组装文件原样不动，只在 Phase 2 后引入注册机制时加顺序断言测试 |
| 守卫测试批量失效阻塞节奏 | 中 | T4.4 前移执行：Phase 1 动手前先把「出口集合型」守卫改造好 |
| 遥测计数文件（data/usage/*.json）兼容 | 低 | 观测域只移动不改键格式；README 口径不变 |

## 5. 度量（改前 → 改后目标）

| 指标 | 现状 | 目标 |
|---|---|---|
| `server/index.ts` 行数 / 横向 import | 573 / 26 | ≤150 / ≤6 |
| 最大单文件 | 814（dashboardStore） | ≤400 |
| `registry.tsx` 行数 | 618 | ≤200 |
| 硬编码扩展域（布局/prompt/路由组） | 3 | 0 |
| dashboard-lib 公开 internal 原语 | filterBus 全套 + parseProp + csv | 0 |
| prompt 迭代需更新的守卫数 | 全量快照 | 段落级（1 个） |

## 6. 决策记录要点（结项时回填）

- 布局卡 JSON schema 字段取舍（keywords 中英混排是否外置 en 覆盖层）
- `serverLibrary` 落点（server/ 内 vs 独立子包）——影响 publish exports 面
- 路由组注册机制是否本期引入（3 组规模下允许推迟）

## 7. 标杆前瞻备忘（结项后另行立项，本期不执行）

重构完成后，本应用具备向平台输出参考实现的条件。届时可评估的方向（仅备忘，不排期）：
- 平台应用规范文档（目录/契约/集成点决策树，以本应用为范本）
- 应用脚手架（新应用从零到可运行 ≤ 1 天）
- analytics 内通用机制上浮基座的提案（统一遥测通道、注册表/热加载基建、
  DSL props 校验下沉、evals 闸门组件化）——Track A 的 DI 收口保证届时迁移只动组合根

---

## 实施完成记录（2026-12-22）

全部四阶段完成，最终验证链：tsc 0 错 · **599 测试全绿**（+10 新增：prompt golden /
7 段落快照 / 3 hook 用例）· golden prompt 基线逐字节一致 · build + publish 暂存 +
IIFE 冒烟通过 · dashboard-lib lint 禁令 0 违例。

| 指标（§5） | 改前 | 改后 | 目标 |
|---|---|---|---|
| server/index.ts | 573 行 / 26 import | 58 行 / 纯出口壳 | ≤150 ✅ |
| 最大单文件 | 814（dashboardStore） | 607（registryRenderers，单一职责聚合） | ≤400 ⚠️（可选微拆） |
| registry.tsx | 618 | 56（派发表） | ≤200 ✅ |
| 硬编码扩展域 | 3 | 1（路由组，3 组规模按 §6 决策推迟） | 0 部分 ✅ |
| dashboard-lib 公开 internal 原语 | filterBus 全套 + parseProp + csv | 0 | 0 ✅ |

偏离记录：
- T2.3 布局卡：范例 DSL 保留 TS 常量（JSON 转义损可读性），仅路由表外置 JSON + validate 容错
- T4.1：ComponentCatalogModal 无异步态（纯本地 state），hook 接入 CrossSourceSettings（DashboardsTab 已有 useDashboardLibrary）
- T4.4：守卫在 Phase 1-3 期间实际手改 ≤3 个/阶段（仅 import 路径），无需重写为类型级测试
- golden 基线：Phase 0 首版认证口径段用字符串占位渲染出垃圾字段，已改真实 CertifiedQueryMatch 夹具重新生成
