# @ginkgolab/app-design

## 0.5.2

### Patch Changes

- chore: 基座 0.7.0 兼容升级——@ginkgolab/* ^0.5.0 → ^0.7.0，vendor tarball 过渡态移除

  - 全部 `@ginkgolab/*` 依赖升级到 `^0.7.0`（app-sdk 0.7.0 已含 execution 契约，权限模型 v2 导出改走 npm registry）；
  - 删除 `pnpm-workspace.yaml` 中 `@ginkgolab/app-sdk` 的 `file:vendor/` override 与 `vendor/` 目录（挂账事项：平台发版后回退 registry）；
  - `ai: 5.0.299` 单实例 pin 保留；
  - 0.7.0 升级注意四项核对：应用未挂载宿主 MCP 工具面（无需 `mcp.tools`）、无自建 stdio server（env 白名单不涉及）、design 的 `approvalRules` 正则合法（fail-closed 语义安全）、token 预算缺省开启属宿主运行时行为。

## 0.5.0

### Minor Changes

- 1d34bd1: 质量门禁与展示纵深全期迭代——校验器坏例夹具语料（真实 CLI 回归基线）、Tier-B 真模型 eval（check 全绿硬断言 + 黄金锚点/轨迹尖峰闸门）、Token 可视化工作台（色板墙/字阶尺/间距刻度 + 明暗双档）、audit 报告结构化审计面板、自愈闭环上限与遥测、Token diff/changelog（token_diff 网关动作）。
- 6ebb775: 客户端 i18n 接入——自持双语字典 useDesignT + i18n.gate 防回归门。
- 1b64b60: 承接 0.5 契约——clientAbi 1→2（uiSpecLibrary 换形）。

### Patch Changes

- d3cff0c: @ginkgolab 契约包成组升级 0.4.3 → 0.5.0。

## 0.4.6

### Patch Changes

- 258e40d: `requiredCapabilities` 补 `bash`——cliBridge 经 execFile 调度设计 CLI 本就依赖进程执行能力，声明补齐名实一致（四应用基础能力面 workspace_sandbox/filesystem/bash 对齐）。
- 32a201d: manifestMeta 补 package 内联（对齐 ppt/video/analytics 规范形态），install.ts 简化为直接引用。安装产物字段零变化。

  同时声明 `manifest.bundledDeps: []`（基座 0.4.3 安装态供给契约：无 dependencies，产物零外部依赖导入）。
