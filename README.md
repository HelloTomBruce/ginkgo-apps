# ginkgo-apps

Ginkgo 官方应用单仓（单仓多包）：`design` / `ppt` / `video` / `analytics`。

- 构建工具链：[@ginkgolab/app-build](https://github.com/HelloTomBruce/ginkgo/blob/main/packages/ginkgo-app-build/README.md)（tsup 双入口预设 + 插件 IIFE runtime shim）
- 平台依赖：`@ginkgolab/*@^0.4.1`（npm registry 直连；0.3.x 时代的 tooling
  vendor tarball 过渡态已按设计移除。平台包由 clean-build 守卫保证发布产物
  单代实现）。开发约定：宿主 CSS 不含本仓私有工具类——布局关键尺寸
  （max-h-[..vh] / aspect-video / 绝对定位贴合等）一律内联样式或 scoped
  style 兜底；clientRuntime 必须用具名导出形态（见 design/src/clientRuntime.ts 注释）
- 本地开发：`ginkgo dev apps/design`（平台自动加载，产物变化自动重启）；应用仓库内 `pnpm dev` 保持构建监听
- 安装：`pnpm build && npm pack` → Ginkgo 应用中心安装（或 `POST /api/apps/install`）
- 接入契约：Ginkgo 仓库 `docs/app-integration-guide.md`

| 应用 | 包 | 说明 |
| --- | --- | --- |
| design | apps/design | 体验设计工坊（视觉画板 / Design System Token / 样式审计） |
