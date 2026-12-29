# @ginkgolab/app-video — 视频创作工坊

对话式生成 HyperFrames 视频：方案卡（StorylineCard）定故事线与整体风格 → HTML 工程
搭建（compose 同构内核）→ 多级预览逐级确认 → 确定性渲染 MP4 交付。工程保留在会话
沙箱可继续改稿；关键帧故事板驱动渲染门禁（L3）。

> 本 README 自足：迭代本应用只需本仓 + 全局 `@ginkgolab/cli`，无需查基座仓。
> 平台契约的完整规范见基座 `docs/app-integration-guide.md`（§3 契约 / §4.11.1 npm 发布）。
> **外部依赖**：`hyperframes` CLI（渲染/snapshot/check/timeline 全走它）。

## 产品定位与迭代方向

**定位**：对话式生成 HyperFrames 视频，预览阶梯（方案卡 → 风格帧 → 关键帧
故事板 → 渲染）摊薄制作成本风险——「挑选即修订，确认才制作」；HTML 工程
为源、工程留沙箱可继续改稿，渲染走 L3 门禁 + 后台作业。

**迭代方向**（详细任务拆解与验收标准见 [tasks/plan-video.md](../../tasks/plan-video.md)，
2026-12-21 评审版）：

- P0 质量评估扩展：Tier-B eval 补 build 档（check 全绿率 + 快照成功率基线；
  render 维持排除定案）
- P1 展示供给侧：风格模板库（sidebarQuickActions 入口落地：StyleBoardCard
  预设档 + HyperFrames 工程模板双态）；音频供给链（BGM 素材面 + 变量化
  注入规范）
- P1 渲染体验：渲染成本预告（门禁确认附帧数/区间耗时）；渲染失败归因层
  （场景定位 + 常见错因映射，AbortError 透传纪律不破）
- P1/P2 能力扩展：竖屏 9:16 画幅档位；ppt 联动消费（随 plan-ppt T8 契约
  对齐）；平台 0.5 门随全仓预研

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/index.ts` | workspace 完整定义（dev 通道） |
| `src/install.ts` | npm 安装根出口（`.`）：install 定义 = manifest + **纯数据 client 契约** + server 全量（含 `needsWorkspace: true` + filesystem/bash 工具能力） |
| `src/manifestMeta.ts` | 纯元数据（`engines.platform: ">=0.3.0 <0.5.0"` / `clientAbi: 2` / `clientEntry`） |
| `src/clientContract.ts` | 纯数据客户端契约（welcomeMessage / presetQueries / planConfirm 等 messageExtensions；工作台七 Tab 属 VideoWorkspace 组件） |
| `src/clientRuntime.ts` | 插件 IIFE 入口：`WorkspaceComponent`（VideoWorkspace）+ `uiSpecLibrary`（videoLibrary，0.5 承接由 dashboardLibrary 改名）+ `sidebarQuickActions`（T2 风格模板库入口，Palette 弹层；en label 经契约 `messages["en-US"].sidebarQuickActions` 覆盖）+ `toolRenderers`（video_timeline 时间线卡，en title 同机制）。**必须具名导出**——`const __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 双层包裹（design 踩过） |
| `src/prompt.ts` | 七段构造 prompt（两态差异化）+ **快照展示 urls 硬规则**（禁止工程相对路径进 markdown，见下）+ prompt.test 快照锁定（变更需显式评审 `-u` 重录） |
| `src/server/tools.ts` | `video_*` 命令族：register_project / stage（事实推导）/ check（lint 门禁）/ snapshot / snapshot_strip（关键帧→storyboard）/ render（后台作业）/ render_status / preview_link / timeline / list_projects/snapshots/renders |
| `src/server/snapshotSync.ts` | **关键帧同步链**：hyperframes 只写 `.hyperframes/artifacts/snapshots/<run>/`，本模块把新增 PNG 同步到工程 `snapshots/`（风格帧）与 `storyboard/`（L3 门禁数据源） |
| `src/server/artifacts.ts` | 工程/产物/快照枚举（兼容工程根与 snapshots/ 回填） |
| `src/server/stage.ts` | `VideoStage` 阶段推导：plan → styleframe → built → storyboarded → rendered（从沙箱事实推导，不依赖对话记忆） |
| `src/server/renderGate.ts` | 渲染门禁：check 全绿 + storyboard 关键帧确认后才放行 render |
| `src/server/previewSession.ts` | L4 活预览会话（独立窗口 Studio，`video_preview_link`） |
| `src/server/projectRegistry.ts` | 工程登记（多工程支持，`自动（登记顺序）`下拉的数据源） |
| `src/server/compositionVars.ts` | 组合变量（工作台「变量」Tab 的可编辑参数） |
| `src/client/VideoWorkspace.tsx` | 工作台（七 Tab 容器 + 工程切换） |
| `src/client/panels/` | 概览 / 预览 / 故事板（SnapshotStrip + Lightbox）/ 变量 / 时间线（`parseTimeline` 可视化：lane 色块用 `var(--chart-*)` + 内联定位）/ 检查 / 成片 |
| `src/client/videoLibrary.ts` | dashboardLibrary（Root / StorylineCard / StyleBoardCard——方案卡渲染） |
| `src/client/workspaceTypes.ts` | `workspaceFileUrl`（沙箱文件只读投影 URL：`/api/workspace?...&raw=true`——**所有帧图/成片展示必须走它**）+ 工作台 Tab 类型（ASCII 判别值，label 走字典） |
| `src/client/i18n.ts` / `i18n/` | **自持双语字典**（ppt/analytics/design 同款机制）：`<locale>.<domain>.ts`（zh-CN/en-US × common/workspace/cards）+ `useVideoT`（宿主 `__GINKGO_RUNTIME__.useT` 优先，中文回落；纯函数消费经 `videoFallbackT` 参数化）；`i18n.gate.test.ts` 防回归门——生产代码非注释无中文 + zh/en 键集一致 |
| `src/cliBridge.ts` / `src/compose/renderHtml.ts` | hyperframes CLI 桥 / 同构 compose 渲染（`COMPOSE_LAYOUT_CSS`） |

## 关键链路

1. **快照生成**：`video_snapshot` → hyperframes 写缓存 → snapshotSync 同步到工程
   `snapshots/` → 工作台故事板 Tab 展示（走 `workspaceFileUrl`）→ 工具结果附
   `urls` 字段（模型向用户展示**必须用 urls**，相对路径按页面根解析必 404）。
2. **渲染门禁**：`video_check` 全绿 → `video_snapshot_strip` 出关键帧（用户确认）
   → `video_render`（后台作业，`video_render_status` 轮询）→ MP4 落工程 `renders/`。
3. **时间线可视化**：`video_timeline --json` → `parseTimeline`（容错深遍历）→
   lane 色块（定位/贴合内联兜底——`bottom-0.5` 类宿主 CSS 不含，实测塌 2px）。
4. **工程定位与识别**：显式 `project=` 路径只做越界 + 存在性校验（**不做特征
   校验**——作者中途的裸工程要能显式定位）；自动定位 / 扫描面
   （`resolveProjectDir` / `listProjectDirs` / `video_stage` / artifacts 枚举）
   一律要求「index.html + HyperFrames 特征」双判据（composition 声明 / 独立
   token 的 clip class / 时序属性 / 运行时脚本 / `compositions/` 目录 /
   package.json 依赖，`readSync` 有界读前 64KB 不整读）——普通 Web 静态目录
   不算工程（video_stage 误报 built 回归）。登记真相归 `projects.json`
   （`video_register_project`），扫描只作 seed 与产物枚举。

## 命令

```bash
pnpm build            # tsup 多入口 + client-runtime IIFE + publish/ 暂存
pnpm test             # vitest（timeline/check 解析 / prompt 快照 / dispatchAction / 工具契约）
pnpm dev              # tsup watch（dev-link 时保持运行）
```

- **Tier-B eval（plan + build 双档）**：`LLM_API_KEY`（或 `OPENAI_API_KEY`）就绪后
  `pnpm --filter @ginkgolab/app-video exec vitest run src/evals/tier-b.real-model.test.ts`。
  plan 档评方案卡格式合规率；build 档（T1）走完整确认→搭建链路，硬断言
  `video_check` 全绿 + ≥1 风格帧（render 维持排除定案）。夹具 3 个少而精，
  单夹具 maxSteps 40 / timeout 10min；写盘经 `GINKGO_DATA_DIR` 重定向隔离；
  需 hyperframes 可用环境（含浏览器内核）。基线更新流程见 evals 文件头

- **dev-link 调试**：`ginkgo dev apps/video --home <隔离home> -p <端口>`
- **发布**：`git tag app-video-v<版本>` → CI `release.yml` 从 `publish/` 发布 npm
- **安装验证**：应用中心 / `POST /api/apps/install`（CLI ≥0.4.2）

## 平台契约速查（实测教训，改动前必读）

1. **manifest 三件套**：`engines.platform: ">=0.3.0 <0.5.0"`（基准 =
   `PLATFORM_APP_API_VERSION`=0.3.0，**不是平台 npm 版本**——0.4.3 曾误声明
   `>=0.4.1` 被兼容门拒绝）、`clientAbi: 2`（0.5 契约承接时 1→2，历史教训：手写文档
   与自动区块漂移——以 scripts/gen-docs.ts 自动区块为准）、`clientEntry`、install manifest
   `package: "@ginkgolab/app-video"`。
2. **clientRuntime 必须具名导出**（双层嵌套坑见 design/clientRuntime.ts 注释）。
3. **dashboardToolbar 声明暂缺**：看板 REST 宿主由声明解析且声明者需自行实现
   （httpHandlers 接缝）——本应用未实现前**不得声明**（解析到它即 404）。
   方案卡的展示经 `dashboardLibrary`（videoLibrary）不受影响。
4. **样式**：宿主 Tailwind 扫描不含本仓——`bottom-0.5` / `aspect-video` /
   `bg-surface-inverse/90` / `max-h-[78vh]` 等私有类不会生成（实测）：定位贴合
   与遮罩底色一律内联兜底（StoryboardPanel/Lightbox 是样板）。
5. **prompt 快照**：`prompt.test.ts` 快照锁定——改 prompt 后 `-u` 重录即显式评审。
6. **hyperframes 超时**：snapshot 180s / strip 300s / render 走后台作业——
   AbortError 必须透传（取消语义优先于错误收敛）。
7. **测试环境双 React 收敛**：dev-link 形态 `@ginkgolab/*` 指向基座仓，其
   依赖链各自解析 react——`vitest.config.ts` 必须保留 react 家族 dedupe +
   基座链 UI 依赖 alias 到本仓副本（ppt 同款配置）；T2 引入 PlainDialog 后
   曾因缺配置致 StyleTemplateModal/VideoWorkspace 6 例
   "Cannot read properties of null (reading 'useRef')"。
8. **平台 0.5 兼容门影响清单（随全仓预研更新）**：
   - workspace 只读投影为**深度依赖**：快照/故事板展示 URL 全走
     `/api/workspace?appId&sessionId&filePath&raw=true`（tools.ts snapshot
     与 strip 两处构造）——0.5 若调整该契约（filePath 沙箱根基准 / raw MIME
     白名单），影响面收敛在两处 URL 构造 + `snapshotSync.toSandboxRelPaths`
     归一化（T5 走查 404 教训：必须保持沙箱根相对形态）；
   - 能力面：`requiredCapabilities` 含 video 专有 key `video_render`
     （design 的 `claude_design` 同模式）——0.5 若收紧能力枚举校验需确认
     基座接受自定义 key；
   - 交付物通道：`artifacts.ts` listArtifacts（AppArtifactItem 投影），
     0.5 关注投影字段演进；
   - manifest 契约见速查 1 条与下方自动区块（0.5 承接先例：clientAbi 1→2）。
   - T7（ppt 联动消费）依赖 ppt T8 契约草案（未产出），按「对齐前不装配」
     纪律维持不实施。
<!-- BEGIN:auto:manifest-contract（scripts/gen-docs.ts 从 manifestMeta 常量生成；手工编辑会红 docsContract.test） -->
### manifest 契约（自动生成区块）

| 字段 | 值 |
| --- | --- |
| engines.platform | `>=0.3.0 <0.5.0`（基准 = PLATFORM_APP_API_VERSION 0.3.0，不是平台 npm 版本） |
| clientAbi | 2 |
| clientEntry | `dist/client-runtime.global.js` |
| package | `@ginkgolab/app-video` |
<!-- END:auto:manifest-contract -->
