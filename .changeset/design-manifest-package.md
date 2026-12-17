---
"@ginkgolab/app-design": patch
---

manifestMeta 补 package 内联（对齐 ppt/video/analytics 规范形态），install.ts 简化为直接引用。安装产物字段零变化。

同时声明 `manifest.bundledDeps: []`（基座 0.4.3 安装态供给契约：无 dependencies，产物零外部依赖导入）。
