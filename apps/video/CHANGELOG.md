# @ginkgolab/app-video

## 0.5.2

### Patch Changes

- chore: 基座 0.7.0 兼容升级——@ginkgolab/* ^0.5.0 → ^0.7.0，vendor tarball 过渡态移除

  - 全部 `@ginkgolab/*` 依赖升级到 `^0.7.0`（app-sdk 0.7.0 已含 execution 契约，权限模型 v2 导出改走 npm registry）；
  - 删除 `pnpm-workspace.yaml` 中 `@ginkgolab/app-sdk` 的 `file:vendor/` override 与 `vendor/` 目录（挂账事项：平台发版后回退 registry）；
  - `ai: 5.0.299` 单实例 pin 保留；
  - 0.7.0 升级注意四项核对：应用未挂载宿主 MCP 工具面（无需 `mcp.tools`）、无自建 stdio server（env 白名单不涉及）、design 的 `approvalRules` 正则合法（fail-closed 语义安全）、token 预算缺省开启属宿主运行时行为。

- 47cc467: fix(video): 工程定位双层防御——safeProjectDir 存在性守卫 + 扫描特征校验

  - `safeProjectDir`：显式 project 路径必须已存在，缺失时报「工程目录不存在」结构化错误——此前 cwd 缺失被 libuv 误标为 `spawnSync node ENOENT`，曾被误读成 Node 运行时缺失；
  - `listProjectDirs`：工程判定从「含 index.html」升级为「含 index.html + HyperFrames 特征」（composition 声明 / clip 时序属性 / 运行时脚本 / compositions/ 目录 / package.json 依赖）——普通 Web 静态目录不再被误识别为视频工程（video_stage 误报 built 回归）；
  - 显式 project 路径不做特征校验：作者中途写出的裸工程仍可显式定位。
  - 兼容性：扫描判据收紧后，极早期无任何 HyperFrames 特征的存量工程目录不再被自动识别（显式 project= 定位不受影响）。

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
