---
"@ginkgolab/app-analytics": patch
---

manifest 契约内联与双通道对齐：manifestMeta 补 clientEntry/package 内联（对齐 ppt/video 规范形态，install.ts 简化为直接引用）；install 通道 server 补 requiredCapabilities（与 dev 通道能力面对齐）。安装产物依赖闭包不变——ai 维持内联态（产物零外部 ai 导入，registry dependencies 无 ai），满足基座 R2 供给语义与白名单过渡条目摘除条件。
