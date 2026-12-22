# @ginkgolab/app-analytics — 智能数据分析师

深度数据分析应用：多路数据源取数（PostgreSQL / MySQL / SQLite / ClickHouse / 文件 CSV·Excel→DuckDB）、
方法学引导提问、流式生成看板 DSL 并实时渲染、**看板产物域全自持**（收藏 / 物化重放 / 模板 / 活看板刷新）。

> 本 README 自足：迭代本应用只需本仓 + 全局 `@ginkgolab/cli`，无需查基座仓。
> 平台契约的完整规范见基座 `docs/app-integration-guide.md`（§3 契约 / §4.11.1 npm 发布）。

## 产品定位与迭代方向

**定位**：深度数据分析应用 + 看板产物域自持（v2 归账 §6.6：收藏/模板/活看板
刷新 REST 与消息内工具条、侧栏收藏面板全部在本应用闭环，基座零看板语义）——
用户配置数据源后，以方法学引导完成「探查/确认 → 看板产出 → 产物复用」闭环；
看板是可沉淀资产（收藏 / 物化重放 / 模板 / 活看板刷新全自持）。

**主链路**：数据源配置（跨源映射可选）→ 方法卡引导（10 张内置卡 +
presetQuery 推荐合集）→ 双模式分流（direct 直出看板 / plan 探查后
PlanReviewCard 确认再执行）→ 产物域四件套复用。

**迭代方向**（详细任务拆解与验收标准见 [tasks/plan.md](../../tasks/plan.md)，
2026-12-21 评审版）：

- P0 质量闭环：Tier-B 评估升级为分层断言 + 夜间定时；活看板刷新失败的用户
  感知链路（消灭静默旧数据）
- P1 能力纵深：plan 模式追问链（确认后可继续追钻）；方法卡定义数据化外置；
  分析→汇报联动供给侧（看板快照导出，ppt 消费契约待其对齐）
- P1 展示与流程体验：组件使用遥测 + few-shot 数据驱动补强；模式自动路由
  建议；数据画像卡 + 动态推荐问题；单查询失败自动重试（整体降级语义零变化）
- P2 战略项：平台 0.5 兼容门预研（含高级图型需求提交基座）；大结果集
  采样/聚合下推策略 RFC

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/index.ts` | workspace 完整定义（manifest + client 契约 + 插槽组件，dev 通道） |
| `src/install.ts` | npm 安装根出口（`.`）：install 定义 = manifest + **纯数据 client 契约** + server 全量 |
| `src/manifestMeta.ts` | 纯元数据（`engines.platform` / `clientAbi` / `clientEntry`——平台兼容门与 IIFE 通道据此装载） |
| `src/clientContract.ts` | 纯数据客户端契约（`GET /api/apps` JSON 投影可承载；组件不可序列化故不含） |
| `src/clientRuntime.ts` | 插件 IIFE 入口（`__GINKGO_PLUGIN__`）：`WorkspaceComponent` / `SourcePicker` / `dashboardLibrary` + 图表服务端点注入 |
| `src/server/` | 服务端全量：`prompt.ts`（三模式 prompt + 认证示例）、`dashboardStore/Routes/Refresh`（看板产物 REST）、`dashboardRefreshState.ts`（刷新状态旁路存储）、`componentUsage.ts`（组件使用遥测计数）、`crossSource.ts`（跨源映射）、`layoutRouter.ts`、`methodologyLoader.ts`、`httpRoutes.ts`（宿主 catch-all 挂载的 `httpHandlers` 接缝） |
| `src/client/` | 插槽组件：`AnalysisCanvas`（多维工作台）、`DashboardBlockExtension`（消息围栏操作条：收藏/导出 PDF，MessageBlockExtension 槽位）、`DashboardsTab` + `DashboardPreviewDialog`（侧栏看板收藏面板与预览，sidebarTabs Component 槽位）、`ComponentCatalogModal`（可视化组件目录）、`SourcePicker`（数据源选择辅助件）、`MethodologyModal` + `methodologyPresets`、`CrossSourceSettings`；`i18n.ts`（插件自持字典，`__GINKGO_RUNTIME__.useT`） |
| `src/isomorphic/` | 同构域：`dashboardCapture`（活看板生成期捕获）——确定性变换/取数行提取自持于 `src/dashboard-lib/dashboard/` |
| `src/methodology/` | 方法学卡注册（cards/registry） |
| `src/evals/` | Tier-B 质量评估 |

## 看板产物域（本应用的核心职责）

看板 REST 完全自持（`httpHandlers` 接缝挂载 `/api/apps/analytics/dashboards*`，
宿主 catch-all 只做门禁与路由分发，零应用语义）。客户端收藏链路走自持的
`useDashboardLibrary`（`src/dashboard-lib/dashboard/`，依赖注入：baseUrl/appId/
request——宿主插槽组件注入带鉴权请求通道，插件不感知令牌存储）。基座 v0.5 起
`dashboardToolbar`/内置看板面板/钉选已移除：消息围栏操作条经
`MessageBlockExtension` 槽位自绘（`DashboardBlockExtension`），侧栏收藏面板经
`sidebarTabs[].Component` 自绘（`DashboardsTab`），钉选与重新分析已按裁决移除。

## 命令

```bash
pnpm build            # tsup 多入口（definition/install/server/client/manifestMeta/isomorphic）+ client-runtime IIFE + publish/ 暂存
pnpm test             # vitest（prompt 快照 / 契约守卫 / 看板域 / evals 无 Key 跳过）
pnpm dev              # tsup watch（dev-link 时保持运行，产物变化平台自动感知）
```

- **Tier-B eval**：`LLM_API_KEY`（或 `OPENAI_API_KEY`）就绪后手动跑
  `pnpm --filter @ginkgolab/app-analytics exec vitest run src/evals/tier-b.real-model.test.ts`；
  分层闸门（结构成功 / 合规率黄金锚点 / 轨迹尖峰）与基线更新流程见该文件头，
  判定逻辑在 `tierBGates.ts`（纯函数，无 Key 环境由 `tierBGates.test.ts` 常跑）
- **数据源画像（11a+11b）**：`GET profile?sourceId=<id>`（行数量级/时间跨度/
  枚举 top，只读聚合下推 + TTL 1h 缓存 + 失败静默降级）；
  `GET recommendations`（画像信号推荐打头 + 方法卡合集兕底）；客户端
  SourcePicker 下拉内嵌画像卡，推荐问法引用真实表名/字段/top 值
- **重放重试遥测（计数面，T12）**：刷新重放的瞬时故障自动原样重试一次
  （确定性零 LLM；词法违规/白名单拒绝等确定性失败不重试）；计数落盘
  `data/usage/query-replay-stats.json`（retries/repaired/exhausted，不含
  查询内容），查看：`curl /api/apps/analytics/usage/replay-stats`
- **组件使用遥测（计数面，T9）**：生成文本中的 ```ginkgo 块按组件名计数落盘
  `data/usage/component-usage.json`（键 = 组件名，不含看板内容）；查看：
  `curl /api/apps/analytics/usage/components`。用途：数据驱动 few-shot 补强
  （数据积累充分后回调低频组件）；宿主统一遥测通道就绪后可迁移，采集点不变
- **dev-link 调试**：`ginkgo dev apps/analytics --home <隔离home> -p <端口>`（独立会话，不影响基座）
- **发布**：`git tag app-analytics-v<版本>` → CI 走 `release.yml` 从 `publish/` 发布 npm
- **安装验证**：平台应用中心 / `POST /api/apps/install`，`packageSpec: "@ginkgolab/app-analytics@0.4.5"`（CLI ≥0.4.2 才含安装闭环修复）

## 平台契约速查（实测教训，改动前必读）

1. **manifest 三件套**：`engines.platform: ">=0.3.0 <0.5.0"`（基准 =
   `PLATFORM_APP_API_VERSION`=0.3.0，**不是平台 npm 版本**——声明 `>=0.4.1` 会被
   兼容门拒绝）、`clientAbi: 2`、`clientEntry: "dist/client-runtime.global.js"`、
   install manifest `package: "@ginkgolab/app-analytics"`（client-entry 路由双字段门禁）。
2. **clientRuntime 必须具名导出**（`export { X as WorkspaceComponent }`）——
   `const __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 包成双层嵌套，宿主读取落空。
3. **IIFE entry `platform: "browser"`**——否则 `process` 引用进 bundle，浏览器抛错
   （`@ginkgolab/app-build` 的 `clientRuntimeBuild` 预设已内建，勿自抄 tsup）。
4. **样式**：宿主 Tailwind 扫描不含本仓源码——布局关键尺寸（`max-h-[..vh]`、
   `aspect-*`、绝对定位贴合）一律内联/scoped style；语义 token 色彩类照常用
   （宿主 CSS 已覆盖）。`ComponentCatalogModal.tsx` 有现成样板。
5. **@types/\* 不进安装闭包**（平台安装器跳过）：新增依赖若拖入 @types 传递项，
   运行期无影响；`dependencies` 一律 registry 区间（`^0.4.1` 起，禁 workspace:）。
6. **prompt 快照锁定**：`prompt.test.ts` 快照变更需显式评审后 `-u` 重录。
7. **看板快照导出（T6 供给面，契约草案 v1 待 ppt 对齐）**：
   `POST dashboards/export`，body `{ ids: string[] }`（去重后上限 20，缺失 id
   归入 `missing`）；响应 `{ contractVersion: 1, sourceApp, exportedAt,
   dashboards: [{ id, title, kind?, prompt?, dataUpdatedAt?, charts: [{
   statementId, component, title?, chartType?, rows（≤100 条 + truncated 标记）}],
   dsl（完整权威附带）}], missing }`。物化行取自 DSL 内嵌数据（与展示口径一致，
   不重新取数）；消费方（ppt）对齐前不装配。

<!-- BEGIN:auto:manifest-contract（scripts/gen-docs.ts 从 manifestMeta 常量生成；手工编辑会红 docsContract.test） -->
### manifest 契约（自动生成区块）

| 字段 | 值 |
| --- | --- |
| engines.platform | `>=0.3.0 <0.5.0`（基准 = PLATFORM_APP_API_VERSION 0.3.0，不是平台 npm 版本） |
| clientAbi | 2 |
| clientEntry | `dist/client-runtime.global.js` |
| package | `@ginkgolab/app-analytics` |
<!-- END:auto:manifest-contract -->

## 数据源与方法卡零硬编码

数据源由用户配置（设置 → 数据源）；跨源联合分析由 `config/cross-source-map.json`
驱动（`resolveCrossSourcePairs()` 同一判定联动工具/提示词/欢迎语三处）。
推荐问题走 `client.resolvePresetQueries`（方法卡 presetQuery 合并集）。

方法卡同理数据驱动（T5）：内置卡 = `src/methodology/cards.data.json`（严格
校验加载，坏卡启动期显式报错——第一方资产 fail-fast）；用户卡 =
`data/methodology/*.json`（宽容跳过不拖垮启动，同 id 覆盖内置）。新增内置卡
只加数据文件，不改代码。
