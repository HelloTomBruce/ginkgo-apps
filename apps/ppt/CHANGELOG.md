# @ginkgolab/app-ppt

## 0.5.2

### Patch Changes

- chore: 基座 0.7.0 兼容升级——@ginkgolab/* ^0.5.0 → ^0.7.0，vendor tarball 过渡态移除

  - 全部 `@ginkgolab/*` 依赖升级到 `^0.7.0`（app-sdk 0.7.0 已含 execution 契约，权限模型 v2 导出改走 npm registry）；
  - 删除 `pnpm-workspace.yaml` 中 `@ginkgolab/app-sdk` 的 `file:vendor/` override 与 `vendor/` 目录（挂账事项：平台发版后回退 registry）；
  - `ai: 5.0.299` 单实例 pin 保留；
  - 0.7.0 升级注意四项核对：应用未挂载宿主 MCP 工具面（无需 `mcp.tools`）、无自建 stdio server（env 白名单不涉及）、design 的 `approvalRules` 正则合法（fail-closed 语义安全）、token 预算缺省开启属宿主运行时行为。

## 0.5.0

### Minor Changes

- 8d99624 / 81b661e / d1c99e3 / e5911d4: 模板设计流程——双来源模板库、设计指引与来源徽标、基座 Select/WorkspaceTabs 弹窗改版。
- 6772bb6: 模板库归属裁决落地——应用级全局资产，写入经基座 save_template（用户裁决）。
- 8b5d36a: 模板设计流程落盘 + save_template/get_template 工具装配（评审闭环）。
- 1b64b60: 承接 0.5 契约——四应用 clientAbi 1→2（uiSpecLibrary 插槽换形）。

### Patch Changes

- 272d4d5: 设计方向预览独立色板 + 文本宽度塌缩防竖排（dev-link 实测反馈）。
- bd14571: 预览渲染零门槛——设计探索阶段不请求切 build/落盘。
- 7201f35: 双代理评审修复——闸门量化语义/红不推进/围栏边界/i18n 回落。
- 0d1a5f1: Tier-B 闸门缺陷修复——build 档指标先入列再硬断言（L2 合规率闸门此前恒不触发），日志对比锚过滤 passed run。
- 6f1b2f8: lint 清零——积压 unused 导入清理。
- a8ea78e: sidebar 快捷动作 en label 覆盖（style-library）+ diff 卡 en title。
- d3cff0c: @ginkgolab 契约包成组升级 0.4.3 → 0.5.0。

## 0.4.6

### Patch Changes

- 32a201d: 移除 dashboardToolbar title-only 声明：声明存在即参与看板 REST 宿主解析（artifactHost），与 analytics 双声明导致收藏动作被路由到未实现 httpHandlers 的 ppt，报"未声明 HTTP 路由面"。analytics 成为唯一声明者，收藏路由恢复正确解析。工具条标题定制（"版式预览"）随移除回落默认；恢复前提 = 实现 httpHandlers。

  同时声明 `manifest.bundledDeps: []`（基座 0.4.3 安装态供给契约：dependencies（sharp）全部为产物外部导入面，无内联 dependencies）。
