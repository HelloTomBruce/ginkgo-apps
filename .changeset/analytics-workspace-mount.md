---
"@ginkgolab/app-analytics": patch
---

客户端契约补 `workspaceMount: true`，并配齐完整能力链：`needsWorkspace: true` + `requiredCapabilities` 增加 `workspace_sandbox` / `filesystem` / `bash`（install 通道工厂同源声明，parity 守卫锁定）。挂载本地文件夹为工作区后，可直接分析其中的 CSV/Excel 等文件数据源（侧栏「选择文件夹」开关，与 ppt/video/design 三应用对齐）。
