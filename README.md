# ginkgo-apps

Ginkgo 官方应用单仓（单仓多包）：`design` / `ppt` / `video` / `analytics`。

- 构建工具链：[@ginkgolab/app-build](https://github.com/HelloTomBruce/ginkgo/blob/main/packages/ginkgo-app-build/README.md)（tsup 双入口预设 + 插件 IIFE runtime shim）
- 本地开发：`ginkgo dev apps/design`（平台自动加载，产物变化自动重启）；应用仓库内 `pnpm dev` 保持构建监听
- 安装：`pnpm build && npm pack` → Ginkgo 应用中心安装（或 `POST /api/apps/install`）
- 接入契约：Ginkgo 仓库 `docs/app-integration-guide.md`

| 应用 | 包 | 说明 |
| --- | --- | --- |
| design | apps/design | 体验设计工坊（视觉画板 / Design System Token / 样式审计） |
