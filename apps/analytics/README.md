# @ginkgolab/app-analytics — 智能数据分析师

深度数据分析应用：多路数据源取数（PostgreSQL / MySQL / SQLite / ClickHouse / 文件 CSV·Excel→DuckDB）、
方法学引导提问、流式生成看板 DSL 并实时渲染、**看板产物域全自持**（收藏 / 物化重放 / 模板 / 活看板刷新）。

> 本 README 自足：迭代本应用只需本仓 + 全局 `@ginkgolab/cli`，无需查基座仓。
> 平台契约的完整规范见基座 `docs/app-integration-guide.md`（§3 契约 / §4.11.1 npm 发布）。

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/index.ts` | workspace 完整定义（manifest + client 契约 + 插槽组件，dev 通道） |
| `src/install.ts` | npm 安装根出口（`.`）：install 定义 = manifest + **纯数据 client 契约** + server 全量 |
| `src/manifestMeta.ts` | 纯元数据（`engines.platform` / `clientAbi` / `clientEntry`——平台兼容门与 IIFE 通道据此装载） |
| `src/clientContract.ts` | 纯数据客户端契约（`GET /api/apps` JSON 投影可承载；组件不可序列化故不含） |
| `src/clientRuntime.ts` | 插件 IIFE 入口（`__GINKGO_PLUGIN__`）：`WorkspaceComponent` / `SourcePicker` / `dashboardLibrary` + 图表服务端点注入 |
| `src/server/` | 服务端全量：`prompt.ts`（三模式 prompt + 认证示例）、`dashboardStore/Routes/Refresh`（看板产物 REST）、`crossSource.ts`（跨源映射）、`layoutRouter.ts`、`methodologyLoader.ts`、`httpRoutes.ts`（宿主 catch-all 挂载的 `httpHandlers` 接缝） |
| `src/client/` | 插槽组件：`AnalysisCanvas`（多维工作台）、`ComponentCatalogModal`（可视化组件目录）、`SourcePicker`（数据源选择辅助件）、`MethodologyModal` + `methodologyPresets`、`CrossSourceSettings` |
| `src/isomorphic/` | 同构域：`dashboardCapture`（活看板生成期捕获）——确定性变换/取数行提取已下沉平台 `@ginkgolab/components/dashboard` |
| `src/methodology/` | 方法学卡注册（cards/registry） |
| `src/evals/` | Tier-B 质量评估 |

## 看板产物域（本应用的核心职责）

本应用声明 `dashboardToolbar` **并实现**看板 REST（`httpHandlers` 接缝挂载
`/api/apps/analytics/dashboards*`）——是平台的**看板 REST 宿主**。宿主按
「声明者即宿主」解析（`artifactHost.ts`），收藏库 CRUD 走平台
`useDashboardLibrary` headless 钩子（`@ginkgolab/components/dashboard-library`，
依赖注入：baseUrl/appId/authHeaders）。注意：**声明 `dashboardToolbar` 必须同时
实现 REST**，否则解析到本应用却 404（video 曾因只声明不实现被移除声明）。

## 命令

```bash
pnpm build            # tsup 多入口（definition/install/server/client/manifestMeta/isomorphic）+ client-runtime IIFE + publish/ 暂存
pnpm test             # vitest（234 用例）
pnpm dev              # tsup watch（dev-link 时保持运行，产物变化平台自动感知）
```

- **dev-link 调试**：`ginkgo dev apps/analytics --home <隔离home> -p <端口>`（独立会话，不影响基座）
- **发布**：`git tag app-analytics-v<版本>` → CI 走 `release.yml` 从 `publish/` 发布 npm
- **安装验证**：平台应用中心 / `POST /api/apps/install`，`packageSpec: "@ginkgolab/app-analytics@0.4.5"`（CLI ≥0.4.2 才含安装闭环修复）

## 平台契约速查（实测教训，改动前必读）

1. **manifest 三件套**：`engines.platform: ">=0.3.0 <0.5.0"`（基准 =
   `PLATFORM_APP_API_VERSION`=0.3.0，**不是平台 npm 版本**——声明 `>=0.4.1` 会被
   兼容门拒绝）、`clientAbi: 1`、`clientEntry: "dist/client-runtime.global.js"`、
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

<!-- BEGIN:auto:manifest-contract（scripts/gen-docs.ts 从 manifestMeta 常量生成；手工编辑会红 docsContract.test） -->
### manifest 契约（自动生成区块）

| 字段 | 值 |
| --- | --- |
| engines.platform | `>=0.3.0 <0.5.0`（基准 = PLATFORM_APP_API_VERSION 0.3.0，不是平台 npm 版本） |
| clientAbi | 1 |
| clientEntry | `dist/client-runtime.global.js` |
| package | `@ginkgolab/app-analytics` |
<!-- END:auto:manifest-contract -->

## 数据源零硬编码

数据源由用户配置（设置 → 数据源）；跨源联合分析由 `config/cross-source-map.json`
驱动（`resolveCrossSourcePairs()` 同一判定联动工具/提示词/欢迎语三处）。
推荐问题走 `client.resolvePresetQueries`（方法卡 presetQuery 合并集）。
