# @ginkgolab/app-design

## 0.4.6

### Patch Changes

- 258e40d: `requiredCapabilities` 补 `bash`——cliBridge 经 execFile 调度设计 CLI 本就依赖进程执行能力，声明补齐名实一致（四应用基础能力面 workspace_sandbox/filesystem/bash 对齐）。
- 32a201d: manifestMeta 补 package 内联（对齐 ppt/video/analytics 规范形态），install.ts 简化为直接引用。安装产物字段零变化。

  同时声明 `manifest.bundledDeps: []`（基座 0.4.3 安装态供给契约：无 dependencies，产物零外部依赖导入）。
