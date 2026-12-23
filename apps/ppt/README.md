# @ginkgolab/app-ppt — 演示工坊

对话式生成演示文稿：spec-first 两阶段工作流（先出 `pptSpec` 预览确认，再确定性编译
**PPTX + HTML** 双交付物）、12 套同构风格预设（版式/自由构图/玻璃卡片）、元素级动效、
幻灯片产物工作台。**对话内预览与产物同一份实现**（compose 同构渲染内核）。

> 本 README 自足：迭代本应用只需本仓 + 全局 `@ginkgolab/cli`，无需查基座仓。
> 平台契约的完整规范见基座 `docs/app-integration-guide.md`（§3 契约 / §4.11.1 npm 发布）。

## 产品定位与迭代方向

**定位**：对话式生成演示文稿，spec-first 两阶段（pptSpec 预览确认 →
确定性编译 PPTX+HTML 双交付物）；LLM 只产 DSL、编译是代码，对话内预览
与产物同一份实现（compose 同构渲染内核）。阶段机 / previewDsl 机械回出 /
权限档同源 / 分批填充纪律四件套防 LLM 漂移。

**迭代方向**（详细任务拆解与验收标准见 [tasks/plan-ppt.md](../../tasks/plan-ppt.md)，
2026-12-21 评审版）：

- P0 质量门禁：Tier-B 式生成质量评估（风格×主题矩阵基线，对齐 analytics
  方法论）；大纲 ↔ spec 对齐守卫（漂移提醒不阻塞）
- P1 体验纵深：品牌定制派生风格档（UI 化 palette/typeScale 覆盖）；
  单页重生成语义动作（不变性校验硬断言）；个人模板库（layouts+palette
  沉淀复用）
- P1 跨应用联动：analytics 数据快照消费（chart 页自动填数，依赖 analytics
  T6 契约对齐）
- P2 预研：图型词汇对齐（radar 缺失 + 高级图型需求提交基座）；PPTX 嵌
  视频 / video 联动草案；动效词汇扩展评估；PPTX/HTML 视觉一致性 diff

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/index.ts` | workspace 完整定义（dev 通道） |
| `src/install.ts` | npm 安装根出口（`.`）：install 定义 = manifest + **纯数据 client 契约** + server 全量 |
| `src/manifestMeta.ts` | 纯元数据（`engines.platform` / `clientAbi` / `clientEntry`） |
| `src/clientContract.ts` | 纯数据客户端契约（JSON 投影可承载） |
| `src/clientRuntime.ts` | 插件 IIFE 入口：`WorkspaceComponent`（PptWorkspace 工作台）+ `uiSpecLibrary`（pptLibrary，0.5 承接由 dashboardLibrary 改名）+ `sidebarQuickActions`（风格模板库入口；en label 经契约 `messages["en-US"].sidebarQuickActions` 覆盖）。**必须具名导出**（双层包裹坑见 design/clientRuntime.ts 注释） |
| `src/pptSpec.ts` / `src/prompt.ts` | spec 契约（DSL 字段全景）+ 七段 prompt（previewDsl 机械回出、阶段机规则） |
| `src/compose/` | **同构渲染内核**：`renderHtml.ts`（`renderComposeHtml` + `COMPOSE_LAYOUT_CSS`——服务端产物与客户端卡片预览共用）、`composeStyleDom.ts`、`stylePresets.ts` |
| `src/server/` | `compileDeck.ts`（spec → PPTX+HTML 确定性编译）、`deckHtml/deckPptx/deckStyles.ts`（双交付物生成）、`deckStage/deckWorkflow.ts`（阶段机状态投影）、`tools.ts`（plan 档只读工具 + full 档 `compile_deck`/`generate_image`）、`dispatchAction.ts`、`health.ts` |
| `src/client/` | `PptWorkspace`（工作台）、`pptLibrary.ts`（uiSpecLibrary：方案卡渲染）、`SlideThumbnails`（幻灯片缩略图——用 `layout-compose` scoped CSS 的缩放预览）、`StyleLibraryModal/StyleCatalogView/StylePreviewCard/StyleDetailDialog`（风格模板四件套）、`DeckArtifactsPanel`（产物面板）、`composeStyleDom.ts`；`i18n.ts` + `i18n/`（自持双语字典 usePptT：宿主 `__GINKGO_RUNTIME__.useT` 优先、zh 回落，`i18n.gate.test.ts` 防回归门） |
| `src/styleLibrary.ts` | `STYLE_PRESETS` 同构数据（无活跃会话也可预览）+ `STYLE_PROMPT_PREFIX` |

## 功能契约

布局契约区块由 `scripts/gen-docs.ts` 从代码常量生成（`pnpm gen:docs`）：

<!-- BEGIN:auto:layout-contract（scripts/gen-docs.ts 从 pptSpec/chartSpec 常量生成；手工编辑会红 docsContract.test） -->
### 布局（13 种，其中 `template` 由版式库驱动）

| 布局 | 用途 | 关键字段 |
| --- | --- | --- |
| `compose` | **自由构图**（设计质量核心杠杆） | compose[]（card 玻璃卡片 / text / divider / image / chip，坐标 1280×720 px，字号引用风格字阶表、颜色引用调色板 token；card 为容器原语——圆角/半透明填充/描边，HTML 渲染 rgba、PPTX 渲染 roundRect 可编辑矢量，玻璃拟态一等公民） |
| `title` | 封面 | title / subtitle |
| `section` | 章节隔页（叙事呼吸点） | kicker（章节眉标）/ title / subtitle |
| `bullets` | 要点页（≤5 条） | title / bullets |
| `two-col` | 双栏对比 | columns[2]（heading + bullets） |
| `quote` | 金句页 | quote / attribution |
| `big-number` | 大字数据页（节奏呼吸点） | number / caption |
| `stat-grid` | 指标网格（2-4 格） | stats[{value, label}] |
| `chart` | 图表页 | chart{type: bar/stacked-bar/line/area/combo/pie/donut/scatter/gauge/heatmap/table}——类目族单序列 `{labels, values}` 或多序列 `series`；scatter.points、gauge.value/min/max、heatmap.rows/columns/matrix、table.tableColumns/tableRows（行 ≤12、列 ≤12；combo 双轴、stacked-bar 值非负） |
| `diagram` | **示意图页**（出版级架构/流程/时序图，@ginkgolab/diagram 能力） | diagram{src, caption?, preferDark?}——src 为沙箱内 diagram 工具产出的自包含 .html（diagram_check 通过后引用）；deck HTML 矢量内联展平 SVG，PPTX 光栅化高清位图嵌图（可整体缩放、不可逐节点编辑，改图重编译）；preferDark 缺省跟随 deck theme |
| `closing` | 收尾 / CTA | title / subtitle / cta[] |
| `image` | 配图页（文左图右 / 全幅） | image{src, caption, position} |
| `template` | **版式页**：引用 deck.layouts 中的版式并按槽位填充 | template（版式 id）/ params{槽位: 值} |
<!-- END:auto:layout-contract -->

## 风格模板四件套（样式约束样板）

`StyleLibraryModal`（左栏入口弹层）+ `StyleCatalogView`（筛选/检索/卡片网格）+
`StylePreviewCard`（`layout-compose` 缩放预览——内层 1280×720 幻灯片按宿主宽度
`transform: scale()`，**宿主 div 必须内联 `aspectRatio: "16 / 9"`**，见文件内注释）
+ `StyleDetailDialog`。四件套演示了插件样式的全部兜底模式：scoped style
（`gk-` 前缀）承担限高/限宽/侧栏宽，语义 token 色彩类照常。

## 命令

```bash
pnpm build            # tsup 多入口 + client-runtime IIFE + publish/ 暂存（write-dist-manifest）
pnpm test             # vitest（compose 渲染快照 / spec 校验 / 工具契约 / 风格预设）
pnpm dev              # tsup watch（dev-link 时保持运行）
pnpm gen:docs         # 从 pptSpec/chartSpec 常量重写 README 布局契约区块
```

- **Tier-B eval（T1 build 档工程搭建）**：`LLM_API_KEY`（或 `OPENAI_API_KEY`）就绪后
  `pnpm --filter @ginkgolab/app-ppt exec vitest run src/evals/tier-b.real-model.test.ts`。
  12 风格 × 品类主题矩阵（build 档直出），硬断言：spec 落盘且 validateSlideSpec
  通过 + compile_deck 成功（PPTX+HTML 双产物落盘）+ spec.style = 指定风格
  baseStyle。单夹具 maxSteps 40 / timeout 15min；写盘经 `GINKGO_DATA_DIR`
  重定向隔离；基线更新流程见 evals 文件头。无 Key 全跳过

- **dev-link 调试**：`ginkgo dev apps/ppt --home <隔离home> -p <端口>`
- **发布**：`git tag app-ppt-v<版本>` → CI `release.yml` 从 `publish/` 发布 npm
- **安装验证**：应用中心 / `POST /api/apps/install`（CLI ≥0.4.2）

## 平台契约速查（实测教训，改动前必读）

1. **manifest 三件套**：`engines.platform: ">=0.3.0 <0.5.0"`（基准 =
   `PLATFORM_APP_API_VERSION`=0.3.0，**不是平台 npm 版本**）、`clientAbi: 1`、
   `clientEntry`、install manifest `package: "@ginkgolab/app-ppt"`。
2. **clientRuntime 必须具名导出**——`const __GINKGO_PLUGIN__ = {...}` 再导出会被
   tsup 包成双层嵌套（design 踩过）。
3. **IIFE entry `platform: "browser"`**——`app-build` 预设已内建。
4. **样式**：宿主 Tailwind 扫描不含本仓——`max-h-[86vh]` / `aspect-video` /
   `py-3.5` 等私有类**不会生成**（实测 0 命中）：限高用 scoped style
   （`.gk-style-modal`）、预览比例用内联 `aspectRatio`、常规间距用宿主已有类
   （`py-4` 等）。StylePreviewCard 是全套样板。
5. **publish/ 暂存**：`npm publish` 不应用 publishConfig——build 收尾由
   `scripts/write-dist-manifest.mjs` 产出 `publish/`（package.json + dist/），
   CI 从 `publish/` 发布；**从 dist/ 直接 publish 会让包根=dist 内容**，
   装上没有 dist/ 子目录（0.4.4 实测）。
6. **依赖纪律**：`dependencies` 一律 registry 区间（`^0.4.1` 起）；`@types/*`
   会被平台安装器跳过（不进闭包）；原生依赖 sharp 走惰性导入 + optional。
