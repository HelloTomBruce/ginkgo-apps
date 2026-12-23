# @ginkgolab/app-design — 体验设计工坊

对话式建立与迭代 **Design System**：设计系统 Token（色彩/字号/间距/组件规格）索引、
画布产物（designArtifacts）的可视化工作台、样式审计与规范输出。与基座主题契约
（`theme.css` 的 CSS token 体系）同一套语义——产出的 tokens.json 可直接作为
前端工程的样式事实来源。

> 本 README 自足：迭代本应用只需本仓 + 全局 `@ginkgolab/cli`，无需查基座仓。
> 平台契约的完整规范见基座 `docs/app-integration-guide.md`（§3 契约 / §4.11.1 npm 发布）。

## 产品定位与迭代方向

**定位**：对话式建立与迭代 Design System——产出是工程样式事实来源
（tokens.json 可直接作为前端工程样式基座，与基座 theme.css token 体系同一
语义）。确定性工具收拢（designSystemInit）/ 权限审批卡 / Path Traversal
安全线是四应用中最完整的「守卫优先」实践。

**迭代方向**（详细任务拆解与验收标准见 [tasks/plan-design.md](../../tasks/plan-design.md)，
2026-12-21 评审版）：

- P0 校验与评估双补：校验器坏例夹具语料（无 Key 门禁，先于真模型 eval）；
  Tier-B 真模型 eval（check 全绿硬断言 + 自愈重试轨迹，对齐其余三应用框架）
- P1 展示纵深：Token 可视化工作台（色板墙/字阶尺/间距刻度 + 组件预览对接）；
  audit 报告结构化（通过率/分布/高危排序，原文视图兕底）；自愈闭环上限
  与遥测
- P2 演进治理与预研：Token 变更 diff/changelog（下游工程感知变更面）；
  截图逆向提取（依赖平台多模态，先预研）；平台 0.5 门随全仓

## 目录结构

| 路径 | 职责 |
| --- | --- |
| `src/index.ts` | workspace 完整定义（dev 通道） |
| `src/install.ts` | npm 安装根出口（`.`）：install 定义 = manifest + **纯数据 client 契约** + server 全量 |
| `src/manifestMeta.ts` | 纯元数据（`engines.platform: ">=0.3.0 <0.5.0"` / `clientAbi: 1` / `clientEntry`） |
| `src/clientContract.ts` | 纯数据客户端契约（工作台 Tab / 欢迎语 / 预设问题） |
| `src/clientRuntime.ts` | 插件 IIFE 入口：`WorkspaceComponent`（DesignStudioViewer）。**必须具名导出**——`const __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 双层包裹，宿主读取落空 → 工作台退化文件树（本应用首发实测，详见文件注释） |
| `src/prompt.ts` | 设计系统方法论 prompt（+ 快照锁定测试） |
| `src/server/designSystemInit.ts` | **design-system.json 索引初始化**：工作区工程的样式事实来源（缺失/非法即报错——测试夹具 `project/design-system.json` 必须存在） |
| `src/server/cliBridge.ts` | 设计 CLI 桥（token 提取/审计命令的进程封装） |
| `src/server/designService.ts` | 设计域服务编排（status 投影 tokens.json 结构化数据面与自愈遥测） |
| `src/server/selfHeal.ts` | **自愈闭环上限与遥测**：`SELF_HEAL_RETRY_LIMIT=3` 单源（prompt 指令段同源生成）；check 计数遥测（只记次数），超限置位经 status `heal` 字段投影 |
| `src/server/auditReport.ts` | audit 报告结构化解析（ANSI 剥离 / 通过+违规两形态 / 形态漂移守卫——解析失败 null 回落原文） |
| `src/server/tokenDiff.ts` | **Token 变更 diff / changelog**（四类变更分类：新增/删除/值变更/语义变更；markdown 影响面提示）；`token_diff` 网关动作消费 |
| `src/server/tools.ts` / `dispatchAction.ts` / `health.ts` | 工具装配 / 动作分发 / 健康检查 |
| `src/test/fixtures/` | **校验器坏例夹具语料**（回归基线）：好例（canvas-good / ds-good）+ 坏例（语法错 / 索引错位 / 尺寸违规 / 引用悬空 / token 格式错等），经真实 `@hl/claude-design` / `@hl/claude-design-system` CLI 真校验（CLI 缺失自动跳过；designSystemInit 段纯本地必跑）。**新增校验规则先补坏例**：先在 `fixtureCorpus.test.ts` 的 EXPECTED 注册期望报错 → 测试红 → 实现 → 绿 |
| `src/client/DesignStudioViewer.tsx` | 工作台主视图（画布 + 工具栏：标题/看板路径截断宽度走 scoped style `gk-ds-*`） |
| `src/client/TokenVisualization.tsx` / `tokenViz.ts` | **Token 可视化三视图**（色板墙/字阶尺/间距刻度）+ 明暗双档切换 + 组件预览引导区（tokens.json 只读驱动，`gk-ds-tok-*` scoped） |
| `src/client/AuditPanel.tsx` | **审计面板**（指标段 / 违规分布表高危置顶 / 原文兜底切换，`gk-ds-audit-*` scoped） |
| `src/client/designArtifacts.tsx` / `useDesignWorkspace.ts` | 产物视图与工作台状态 |
| `src/client/i18n.ts` / `i18n/` | **自持双语字典**（ppt/analytics 同款机制）：`<locale>.<domain>.ts`（zh-CN/en-US × common/canvas/data/system/files）+ `useDesignT`（宿主 `__GINKGO_RUNTIME__.useT` 优先，中文回落）；`i18n.gate.test.ts` 防回归门——生产代码非注释无中文 + zh/en 键集一致 |
| `src/evals/` | **Tier-B 真模型 eval**（对齐 ppt/analytics：`tierBGates.ts` 纯函数闸门——L2 黄金锚点 / L3 轨迹尖峰无 Key 常跑；`tier-b.real-model.test.ts` 3 设计需求夹具 → check 全绿硬断言，自愈重试进轨迹；基线落 `baselines/<model>.json`，更新流程见文件头注释） |
| `docs/screenshot-ingest-research.md` | 截图逆向提取预研结论（可行，触发条件记录） |

## 工作区数据模型

- 工作区工程的 `project/design-system.json` 是**设计系统索引**（tokens/组件规格
  清单）：服务端 `designSystemInit` 启动校验，缺失即 fail-fast（测试夹具见
  `designSystemInit.test.ts`）。
- 产物（画布/规范文档）经平台交付物通道落盘工作区，客户端经
  `workspaceFileUrl` 同款只读投影展示。

## 命令

```bash
pnpm build            # tsup 多入口 + client-runtime IIFE + publish/ 暂存
pnpm test             # vitest（init 索引 / cliBridge / dispatchAction / 工作台 / 坏例语料 / i18n 门）
pnpm dev              # tsup watch（dev-link 时保持运行）

# Tier-B 真模型 eval（需 OPENAI_API_KEY / LLM_API_KEY，无 Key 自动跳过；
# 基线落 src/evals/baselines/<model>*.json，更新流程见 evals 文件头注释）
pnpm --filter @ginkgolab/app-design exec vitest run src/evals/tier-b.real-model.test.ts
```

- **dev-link 调试**：`ginkgo dev apps/design --home <隔离home> -p <端口>`
- **发布**：`git tag app-design-v<版本>` → CI `release.yml` 从 `publish/` 发布 npm
- **安装验证**：应用中心 / `POST /api/apps/install`（CLI ≥0.4.2）

## 平台契约速查（实测教训，改动前必读）

1. **manifest 三件套**：`engines.platform: ">=0.3.0 <0.5.0"`（基准 =
   `PLATFORM_APP_API_VERSION`=0.3.0，**不是平台 npm 版本**——0.4.3 曾误声明
   `>=0.4.1` 被兼容门拒绝）、`clientAbi: 1`、`clientEntry`、install manifest
   `package: "@ginkgolab/app-design"`（0.4.5 首发补齐——缺它 client-entry 404）。
2. **clientRuntime 具名导出**（本应用首发即踩：双层嵌套 → 工作台退化文件树）。
3. **样式**：宿主 Tailwind 扫描不含本仓——`max-w-[110px] sm:max-w-[180px]` 等
   截断宽度类不会生成：scoped style `gk-ds-name/gk-ds-meta`（含 sm 断点）兜底
   （DesignStudioViewer 是样板）。
4. **publish/ 暂存**：npm publish 不应用 publishConfig——build 收尾由
   `scripts/write-dist-manifest.mjs` 产出 `publish/`（package.json + dist/），
   CI 从 `publish/` 发布；tarball 解开 = package.json + dist/（宿主契约布局）。
5. **publishConfig.exports 必须完整**（0.4.5 补齐——缺失时 CI 形态校验直接失败）。
6. **平台 0.5 兼容门影响清单（design 侧，随全仓预研更新）**：
   - 工作区只读投影：本应用文件树 / 代码预览走 `/api/workspace`（filePath+
     appId+sessionId 查询参数），产物内嵌走网关 `action=status` 的 url 字段——
     **未直接依赖 `workspaceFileUrl`**；0.5 若调整 workspace 查询契约，影响面
     收敛在 `useDesignWorkspace.ts` 的 `loadFiles/loadFileContent` 两处。
   - 交付物通道：design 产物（画板/看板/Tokens）走 `listArtifacts`
     （AppArtifactItem 投影，install.ts 自带），0.5 关注该投影类型字段演进。
   - 其余 API 点（manifest 三件套 / clientEntry IIFE / publish 布局）见速查
     1-5 条，均为 0.4.x 实测教训，升级 0.5 时逐条复核。
<!-- BEGIN:auto:manifest-contract（scripts/gen-docs.ts 从 manifestMeta 常量生成；手工编辑会红 docsContract.test） -->
### manifest 契约（自动生成区块）

| 字段 | 值 |
| --- | --- |
| engines.platform | `>=0.3.0 <0.5.0`（基准 = PLATFORM_APP_API_VERSION 0.3.0，不是平台 npm 版本） |
| clientAbi | 2 |
| clientEntry | `dist/client-runtime.global.js` |
| package | `@ginkgolab/app-design` |
<!-- END:auto:manifest-contract -->
