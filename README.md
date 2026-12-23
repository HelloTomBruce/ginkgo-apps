# ginkgo-apps

Ginkgo 官方应用单仓（单仓多包）：`analytics`（智能数据分析师）/ `ppt`（演示工坊）/
`video`（视频创作工坊）/ `design`（体验设计工坊）。

## 应用总览

| 应用 | 包 | npm | 说明 |
| --- | --- | --- | --- |
| analytics | [apps/analytics](apps/analytics/README.md) | [@ginkgolab/app-analytics](https://www.npmjs.com/package/@ginkgolab/app-analytics) | 智能数据分析师：多路数据源取数、方法学引导、看板产物域全自持（**平台看板 REST 宿主**） |
| ppt | [apps/ppt](apps/ppt/README.md) | [@ginkgolab/app-ppt](https://www.npmjs.com/package/@ginkgolab/app-ppt) | 演示工坊：spec-first 两阶段，确定性编译 PPTX+HTML，12 套同构风格预设 |
| video | [apps/video](apps/video/README.md) | [@ginkgolab/app-video](https://www.npmjs.com/package/@ginkgolab/app-video) | 视频创作工坊：HyperFrames 方案卡→关键帧门禁→确定性渲染 MP4 |
| design | [apps/design](apps/design/README.md) | [@ginkgolab/app-design](https://www.npmjs.com/package/@ginkgolab/app-design) | 体验设计工坊：Design System Token / 视觉画板 / 样式审计 |

每个应用的 README 自足：目录结构、模块职责、关键链路、平台契约速查（含实测踩坑）、
命令与发布——迭代单个应用不需要回基座仓考古。

## 工具链与约定

- 构建工具链：[@ginkgolab/app-build](https://github.com/HelloTomBruce/ginkgo/blob/main/packages/ginkgo-app-build/README.md)
  （tsup 双入口预设 + 插件 IIFE runtime shim）。**不要自抄 tsup/shim 配置**——
  `platform: "browser"` / 具名导出形态等发布契约已内建。
- 平台依赖：`@ginkgolab/*@^0.4.1`（npm registry 直连；0.3.x 时代的 tooling
  vendor tarball 过渡态已按设计移除。平台包由 clean-build 守卫保证发布产物单代实现）。
- **样式约定**：宿主 CSS 不含本仓私有工具类——布局关键尺寸（max-h-[..vh] /
  aspect-video / 绝对定位贴合等）一律内联样式或 scoped style（`gk-` 前缀）兜底；
  语义 token 色彩类照常。每应用 README 内有该应用的踩坑清单与样板位置。
- **clientRuntime 必须具名导出**（`export { X as WorkspaceComponent }`）——
  `const __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 双层包裹（design 实测）。
- 平台版本要求：基座 CLI ≥0.4.2（含应用中心 npm 安装闭环修复）。

## 常用操作

```bash
pnpm build                                  # 全量构建（各应用 build 含 write-dist-manifest 收尾 → publish/ 暂存）
pnpm -r --filter "./apps/**" run test       # 全量测试
pnpm --filter @ginkgolab/app-ppt run dev    # 单应用构建监听（dev-link 时保持运行）
```

- **本地调试（dev-link）**：`pnpm dev:link`（四应用联调）或
- **环境注意**：`pnpm install` 会把 `node_modules/@ginkgolab/*` 的基座 0.5.0 链接覆盖为 registry 0.4.3 副本，导致 dev-link 启动失败（datasources/sandbox exports 指向 TS 源码）。重装依赖后请运行 `node scripts/rebuild-devlink-shims.mjs` 重建 shim。
  `pnpm dev:link:<name>`（单应用，任一均可）。统一监听 :3007——同一时刻
  只开一个实例。脚本自动拉起应用 tsup --watch（`--build-cmd`），产物变化
  平台自动重启；数据根隔离在 `~/.ginkgo-dev`（不碰正式 `~/.ginkgo`，
  `rm -rf` 即清理）。等价手工命令：`ginkgo dev apps/<name> --home <隔离home>
  -p <端口>`；`ginkgo link/unlink/links` 管理持久链接
- **正式安装**：CI 从 `publish/` 发布 npm 后，平台应用中心 / `POST /api/apps/install`
  以 `@ginkgolab/app-<name>@<版本>` 安装（本地手工路径：`pnpm build && npm pack` →
  安装 tarball，需 `GINKGO_ALLOW_LOCAL_APP_PACKAGE=1`）
- **版本变更**：`pnpm changeset`（independent 模式，各应用独立版本节奏）→
  生成的 `.changeset/*.md` 随 PR 提交 → 合入 main 后 `pnpm changeset version`
  落盘版本号与 CHANGELOG（changesets 只管版本与变更记录，不参与发布）
- **发布**：push tag `app-<name>-v<版本>` → `release.yml` 从 `publish/` 发布
  （tag/版本一致性校验 + publish/ 形态校验 + npm publish；仓库 Secret `NPM_TOKEN`）
- 接入契约：Ginkgo 仓库 `docs/app-integration-guide.md`（§3.0 IIFE Checklist /
  §4.11.1 应用 npm 发布）
