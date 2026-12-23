# @ginkgolab/app-video

## 0.5.0

### Minor Changes

- 77cf375: T1-T6 落地——Tier-B eval build 档、风格模板库（sidebarQuickActions 弹层 + 工程模板底座）、音频供给链、渲染成本预告、渲染失败归因层、竖屏 9:16 画幅档位。
- 1b64b60: 承接 0.5 契约——clientAbi 1→2、dashboardLibrary 改名 uiSpecLibrary。
- 6856c24: 客户端 i18n 接入——自持双语字典 useVideoT + i18n.gate 防回归门；extractStyleTemplateRef 升级双语正则（en 宿主模板基线注入不再静默丢失）。

### Patch Changes

- 9493820: vitest 双 React 收敛配置（T2 引入基座链 PlainDialog 后 6 例 null useRef 全修复）+ README 平台 0.5 影响清单与 clientAbi 漂移修正。
- a8ea78e: sidebar 快捷动作 en label 覆盖（style-templates）+ video_timeline 工具卡 en title（契约 messages[locale] 机制）。
- d3cff0c: @ginkgolab 契约包成组升级 0.4.3 → 0.5.0。

## 0.4.6

### Patch Changes

- 14d7d2a: cliBridge 补 hyperframes 外部依赖标记：运行时 package-resolution 依赖（CLI spawn）无静态导入面，bundledDeps 断言会误判为「已内联零安装」而跳过安装。标记经 `hyperframes/api` 纯函数入口副作用导入实现（package.json 路径不可导入——esbuild 外发的 JSON 导入缺 import attribute，Node ESM 载入即抛错）。
