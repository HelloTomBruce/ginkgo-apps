# @ginkgolab/app-analytics

## 0.5.2

### Patch Changes

- chore: 基座 0.7.0 兼容升级——@ginkgolab/* ^0.5.0 → ^0.7.0，vendor tarball 过渡态移除

  - 全部 `@ginkgolab/*` 依赖升级到 `^0.7.0`（app-sdk 0.7.0 已含 execution 契约，权限模型 v2 导出改走 npm registry）；
  - 删除 `pnpm-workspace.yaml` 中 `@ginkgolab/app-sdk` 的 `file:vendor/` override 与 `vendor/` 目录（挂账事项：平台发版后回退 registry）；
  - `ai: 5.0.299` 单实例 pin 保留；
  - 0.7.0 升级注意四项核对：应用未挂载宿主 MCP 工具面（无需 `mcp.tools`）、无自建 stdio server（env 白名单不涉及）、design 的 `approvalRules` 正则合法（fail-closed 语义安全）、token 预算缺省开启属宿主运行时行为。

## 0.5.0

### Minor Changes

- 8b3c614: W1-W4 能力面落地——感知/遥测/画像推荐/追问链/重试/导出 + 路由组拆分（T2-T4/T6/T9-T12 + 评审整改）。
- 1b64b60: 承接 0.5 契约——dashboard-lib 自持看板域闭环（chart-spec 私有副本 + charts/data/metrics/insight/timeline/interaction/layout/props/spec 全域）+ 四应用 clientAbi 1→2（uiSpecLibrary / MessageBlockExtension / sidebarTabs 插槽）。
- d78b6cb: 客户端组件全量 i18n——外仓自持字典 + useAnalyticsT 面迁移。
- 02d7fec: 工作台激活——看板文件工作集、多看板切换与交互闭环。

### Patch Changes

- 256399d: server 分层重组、prompt 域段落化与 dashboard-lib 边界收紧。
- db7cb20: dashboard-lib 类型边界硬化——8 处 as-unknown-as-T 阻断清零。
- 4873839: dev-link 环境防护——shim 重建脚本、eslint 边界规则、vitest 单 React 收敛。
- 06dd40b: tier-b eval 测试 import 路径跟随 serverLibrary 迁移。
- 0d1a5f1: Tier-B 闸门缺陷修复——L1 硬断言在指标入列前的顺序问题使合规率棘轮闸门此前恒不触发，前移后闸门生效。
- a8ea78e: sidebar 快捷动作 en label 覆盖（分析方法论 / 可视化组件，契约 messages[locale] 机制）。
- 5e89380: dashboard-lib/data 源码目录曾被 .gitignore 无锚定 data/ 规则误拦（CI registry 形态缺文件），锚定规则修复并入库。
- d3cff0c: @ginkgolab 契约包成组升级 0.4.3 → 0.5.0（0.5 契约依赖面闭环，全量测试零回归裁决）。

## 0.4.6

### Patch Changes

- 32a201d: manifest 契约内联与双通道对齐：manifestMeta 补 clientEntry/package 内联（对齐 ppt/video 规范形态，install.ts 简化为直接引用）；install 通道 server 补 requiredCapabilities（与 dev 通道能力面对齐）。安装产物依赖闭包不变——ai 维持内联态（产物零外部 ai 导入，registry dependencies 无 ai），满足基座 R2 供给语义与白名单过渡条目摘除条件。

  **依赖闭包收敛到产物导入面（bundledDeps 断言驱动）**：manifest 声明 `bundledDeps: []`（dependencies 全部为产物外部导入面：契约包白名单供给 / registry 私有树）。移除 5 个数据/文件驱动（@clickhouse/client、@duckdb/node-api、exceljs、mysql2、pg——经 datasources 间接消费，其自带依赖闭包，R2 下驱动供给与解析责任移交 datasources 侧）与 react-dom（产物无导入面）；新增声明 react / lucide-react / @openuidev/react-lang（同构 dashboardCapture 模块图依赖，白名单供给版本对齐）。构建挂 assertBundledDeps 断言（基座 0.4.3）。

- b8c827a: 客户端契约补 `workspaceMount: true`，并配齐完整能力链：`needsWorkspace: true` + `requiredCapabilities` 增加 `workspace_sandbox` / `filesystem` / `bash`（install 通道工厂同源声明，parity 守卫锁定）。挂载本地文件夹为工作区后，可直接分析其中的 CSV/Excel 等文件数据源（侧栏「选择文件夹」开关，与 ppt/video/design 三应用对齐）。
