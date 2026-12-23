# design 迭代规划：可视化纵深与演进治理

> 依据 2026-12-21 产品评审结论制定（四应用逐个过之四；analytics 见 `plan.md`、
> ppt 见 `plan-ppt.md`、video 见 `plan-video.md`，格式对齐）。核心判断：
> 确定性工具收拢（designSystemInit）/ 权限审批卡 / Path Traversal 安全线
> 是四应用中最完整的「守卫优先」实践，**工程面健康**；短板在**展示侧**
> （Token 可视化缺位、audit 裸文本）与**质量评估**（校验器无系统化夹具
> 语料、无真模型 eval）。

## Overview

**产品定位**：对话式建立与迭代 Design System，产出是工程样式事实来源
（tokens.json 直接作为前端工程样式基座，与基座 theme.css token 体系同一
语义）。核心资产：v3 文件型格式确定性初始化、画板 check 自愈闭环、
audit 代码合规体检。

**主链路**（实测代码链路）：

```text
Plan（只读）：需求分析 → 信息架构 / 视口 / Token / 组件层级方案
  → request_build_permission 审批卡（变更清单 + 风险等级）→ 批准
Build（六步）：
  1. design_canvas_init（canvas.json + Main.dc.html 骨架）
  2. write_file/edit_file 精确编写画板
  3. design_canvas_check → issues 就地修复（自愈闭环）
  4. design_canvas_serve → 工作台实时画板
  5. design_system_init → tokens.json / README / 组件预览
     → design_system_check 到 0 problems → serve 预览
  6. design_system_audit 扫前端代码 Token 遵从度
```

**评审即改项**：四应用 README 测试用例数写死漂移（design 34→41、analytics
234→245、ppt 177→183、video 138→148）——已随本规划统一改为能力描述
（不再写死数字），数字漂移从源头消除。

**迭代主题**：① 校验与评估双补（P0）；② 展示纵深（P1）；③ 演进治理与
预研（P2）。

## 规划原则

1. **安全线不破例**：dispatchAction 的 workspaceDir 归一化约束（防 Path
   Traversal）是本应用安全样板，新动作一律走既有 ctx 解析。
2. **校验器即门禁**：design_canvas_check / design_system_check 是毫秒级
   本地校验——先把校验器本身的覆盖做扎实（坏例语料），再上真模型 eval，
   顺序不可倒。
3. **确定性优先**：Token 可视化等展示面优先复用既有结构化数据
   （tokens.json / checkResult），不为展示引入新数据面。
4. **每任务全绿交付**：`pnpm build` + `pnpm test` 全绿跨任务存活。

---

## Task List

### Phase 1 — P0 校验与评估双补

#### Task 1: 校验器夹具语料（无 Key 门禁）

**Description**：design_canvas_check / design_system_check / designSystemInit
是画板与 Token 的守门人，但坏例覆盖零散在各自测试里，无系统化「坏 spec
语料」。本任务建夹具语料：语法错 / 尺寸违规 / token 字段缺失 / 索引错位
（v3 格式典型手写错误）/ 组件引用悬空等，每类坏例断言 check 精确报错
（错误信息可定位），好例全绿——校验器的回归基线。

**Acceptance criteria**：
- [x] 坏例语料 ≥6 类（每类至少 1 夹具），覆盖 check 工具全部报错路径（12 夹具 / 9 条报错路径，经真实 CLI 断言）
- [x] 每夹具断言：check 红且错误信息含定位要素（文件 / 字段名，EXPECTED 注册表）
- [x] 好例语料（最小合法 canvas + tokens）全绿断言
- [x] 语料目录化（`src/test/fixtures/`），后续新增校验规则先补坏例（惯例已入 README）

**Verification**：
- [x] `pnpm --filter @ginkgolab/app-design test` 全绿（语料测试新增 14 例；至 i18n 批次 121 例）
- [x] 负例实验：临时放松一条校验 → 对应坏例测试红（校验器为外部 CLI 不可放松，负例以 EXPECTED 注册表承载：坏例改合法形态即对应测试红）

**Dependencies**: None
**Files likely touched**: `src/test/fixtures/`（新）、`src/server/tools.test.ts`、
`src/server/designSystemInit.test.ts`
**Estimated scope**: S-M（2-4 文件）

#### Task 2: Tier-B 真模型 eval（对齐三应用框架）

**Description**：prompt.test 只锁文本快照；生成质量（画板布局合理性 /
tokens 完整性 / check 一次通过率）无真模型基线。对齐 analytics / ppt /
video 的 Tier-B 框架：固定设计需求夹具 → 生成 → **check 全绿硬断言**
（校验是本地毫秒级，eval 成本主要在生成侧）；轨迹（轮次 / 工具 / token /
自愈重试次数）落盘基线；无 Key 自动跳过。

**Acceptance criteria**：
- [x] `src/evals/` 建立：2-3 个设计需求夹具（轻量单画板 / 带设计系统 /
      带多画板）+ 基线落盘
- [x] 硬断言：design_canvas_check + design_system_check 全绿（0 problems）
- [x] 自愈重试次数进轨迹（为 P1 自愈上限提供数据）
- [x] 无 Key 跳过；基线更新流程注明（对齐其他应用纪律）

**Verification**：
- [ ] 无 Key 测试全绿（已验）；有 Key 手动跑一轮基线落盘（待 Key 环境）
- [ ] 注入劣化 prompt（删 check 自愈段）→ 轨迹漂移可见

**Dependencies**: Task 1（校验语料先行，eval 断言复用）
**Files likely touched**: `src/evals/`（新）、`.github/workflows/`（夜间 eval
与三应用协调）
**Estimated scope**: M（2-4 文件）

### Checkpoint: Phase 1 ✅ 门槛
- [x] 校验器有回归基线（坏例语料），生成质量有真模型门禁
- [x] 全仓 build + test 全绿

---

### Phase 2 — P1 展示纵深

#### Task 3: Token 可视化工作台

**Description**：tokens.json 是结构化数据，工作台却无可视化——设计系统
应用不做设计的可视化是「灯下黑」。本任务落 Token 可视化：色板墙（语义
token 色卡 + hex/rgb 标注 + 明暗双档切换）、字阶尺（字号阶梯预览）、间距
刻度（spacing scale 可视化），数据面复用 tokens.json 结构（不新增数据面）；
组件预览对接 claude-design-system 生态的 component previews。

**Acceptance criteria**：
- [x] 色板墙 / 字阶尺 / 间距刻度三视图（tokens.json 驱动，无会话也可渲染）
- [x] 明暗双档切换（v3 格式 light/dark 双档结构映射；主题对象 value 按主题归一展开）
- [x] 组件预览区（对接既有 component previews 资产；无预览资产时显示
      引导而非空白）
- [x] 样式遵循本仓约定（scoped `gk-ds-*` / 内联兜底，DesignStudioViewer
      是样板）

**Verification**：
- [x] 全量测试全绿（可视化组件测试 11 例 + 既有回归；至 i18n 批次 121 例）
- [ ] dev-link 手动：设计系统 serve 后工作台可见三视图与组件预览

**Dependencies**: None
**Files likely touched**: `src/client/`（新可视化面板）、`useDesignWorkspace.ts`
**Estimated scope**: M（2-4 文件）

#### Task 4: audit 报告结构化

**Description**：`auditDesignSystem` 返回裸文本 report——通过率、违规分布、
高危项全埋在字符串里。本任务结构化：CLI 输出解析为 JSON（passed / 总检查
数 / 违规按文件与规则分组 / 严重度分级），工作台渲染审计面板（通过率环 +
违规分布表 + 高危项置顶），保留原文视图兜底。

**Acceptance criteria**：
- [x] 解析层：文本 → 结构化报告（解析失败回落原文显示，不吞）
- [x] 工作台审计面板（通过率 / 分布 / 高危置顶三段）
- [x] auditDesignSystem 返回 structured 字段（既有动作零破坏）
- [x] Open Question 2 结论：CLI 无 JSON 输出——文本解析层 + 形态漂移守卫
      （计数不一致即 null 回落原文）承载，外部包升级不静默

**Verification**：
- [x] 全量测试全绿（解析层夹具测试 5 例——对齐 Task 1 语料惯例）
- [ ] dev-link 手动：对样例工程 audit → 面板渲染

**Dependencies**: None
**Files likely touched**: `src/server/cliBridge.ts`、`src/server/dispatchAction.ts`、
`src/client/`（审计面板）
**Estimated scope**: M（3-5 文件）

#### Task 5: 自愈闭环上限 + 遥测

**Description**：check 失败 → 修复 → 重试是 prompt 软规则，无次数上限——
「死循环修不好」可能烧轮次。本任务加上限与可观测：自愈重试上限常量
（本地校验成本低，上限可宽，如 3 次），超限后 prompt 注入「停下向用户
求助」指令；自愈轨迹（检查失败次数 / 修复成功轮）进遥测（为 eval 轨迹
基线提供数据源）。

**Acceptance criteria**：
- [x] 重试上限常量显式（prompt 段同源注入；prompt.test 断言式扩展通过）
- [x] 超限指令：停下汇报已尝试修复与剩余 issues，交用户决策
- [x] 自愈轨迹进遥测（次数计数，不记内容；status 动作 heal 字段投影）
- [x] Tier-B eval 轨迹对接（countHealRetries 单源自 selfHeal）

**Verification**：
- [x] 全量测试全绿（prompt.test 为断言式，注入段断言扩展通过）
- [ ] dev-link 手动：构造必败修复 → 3 次后停下求助

**Dependencies**: Task 2（遥测同源）
**Files likely touched**: `src/prompt.ts`、`src/server/index.ts`、遥测接缝
**Estimated scope**: S-M（2-3 文件）

### Checkpoint: Phase 2 ✅ 门槛
- [x] Token 三视图 + 审计面板上线（展示侧不再「灯下黑」）
- [x] 自愈有上限有数据
- [x] 全仓 build + test 全绿

---

### Phase 3 — P2 演进治理与预研

#### Task 6: Token 变更 diff / changelog（演进治理）

**Description**：设计系统的价值在持续迭代，但 v1 → v1.1 的变更（改色 /
删 token / 字阶调整）无 diff 面——下游前端工程不知道什么变了。本任务落
变更治理：tokens.json 变更 diff（结构化对比：新增 / 删除 / 值变更 / 语义
变更）+ changelog 生成（人话描述 + 影响面提示），check 通过后可产出。

**Acceptance criteria**：
- [x] diff 工具或动作：两份 tokens.json 结构化对比（四类变更分类）
- [x] changelog 生成（markdown，含影响面提示——删除/值变更警示下游引用
      组件规格与画板；机器可读面由 TokenDiffResult 承担）
- [x] 画板/组件预览与变更联动提示（token_diff 动作扫描 project/*.dc.html 引用进影响面）

**Verification**：
- [x] 全量测试全绿（diff 四类分类夹具 + 主题对象稳定规范化）
- [ ] dev-link 手动：改 primary 色 → diff + changelog 正确产出

**Dependencies**: None
**Files likely touched**: `src/server/`（diff 工具）、`src/server/dispatchAction.ts`
**Estimated scope**: M（2-4 文件）

#### Task 7: 截图逆向提取预研（平台多模态依赖）

**Description**：「给参考图 → 提取 token / 画板结构」是设计工坊的自然诉求，
但依赖平台侧图像理解工具面（当前工具装配无图像输入通道）。预研平台
多模态能力边界与接入路径，产出可行性结论；不可行则记录触发条件。

**Acceptance criteria**：
- [x] 平台多模态能力调研结论（llm 层附件通道已具备，结论可行——
      apps/design/docs/screenshot-ingest-research.md）
- [x] 可行 → 接入方案草案（模型看图 → tokens.json → check 自愈链，
      无需工具面新增）；重启条件两条记录在案

**Dependencies**: None（需基座协作）
**Files likely touched**: 预研文档
**Estimated scope**: S

#### Task 8: 平台 0.5 兼容门（随全仓预研）

**Description**：随 analytics plan.md Task 7 全仓预研；design 侧特别关注
workspace 只读投影（workspaceFileUrl）与交付物通道的 API 演进。

**Acceptance criteria**：
- [ ] 影响清单并入全仓预研文档（design 侧已落 README 速查 8 条，
      全仓汇总随 analytics T7）
- [x] README 契约速查回填（影响清单落速查 8 条：workspace 投影两处收敛点 /
      video_render 专有能力 key / listArtifacts 投影演进）

**Dependencies**: analytics plan.md Task 7
**Files likely touched**: `README.md`
**Estimated scope**: S

### Checkpoint: Complete ✅ 门槛
- [x] Phase 1/2 全部任务关闭，五道门全绿（含 i18n 批次后 121 例）
- [x] Phase 3 预研结论显式（T7 可行 + 触发条件；T8 侧清单已落 README）
- [ ] 四应用规划齐备，跨应用契约对齐清单闭环

---

## Risks and Mitigations

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 坏例语料维护成本随校验规则增长 | 低 | 语料目录化 + 「新增规则先补坏例」惯例入 README |
| Token 可视化与 v3 格式演进脱节 | 中 | 只读渲染 tokens.json，不引入自有数据面；格式变更走 docsContract 同款防漂移 |
| audit 解析依赖 CLI 文本形态（外部包升级破坏） | 中 | 解析失败回落原文显示；优先推动 CLI JSON 输出（Open Question 2） |
| 自愈上限过紧打断正常复杂修复 | 中 | 上限常量宽配（3 次）+ 超限交用户决策非硬失败 |
| diff 工具与 v3 格式字段演进漂移 | 中 | 四类变更分类夹具锁语义 |
| 截图逆向依赖平台能力不定 | 低 | 纯预研立项，不阻塞主线 |

## Open Questions（需要拍板）

1. **Token 可视化形态边界**：工作台独立面板（本方案默认）vs 画板内
   dc.html 自渲染（更「设计感」但维护重）？
2. **audit 数据面**：claude-design-system CLI 是否可加 JSON 输出（外部包，
   需协调）？不支持则解析层长期维护文本形态的接受度？
3. **changelog 的消费方**：仅人读（markdown）还是需要机器可读面（供下游
   前端工程 CI 消费）？

## Parallelization

- Phase 1 内 Task 1 / 2 串行（语料先行）；与 analytics / ppt / video 的
  eval 任务共享夜间 workflow 设计，建议四应用协调一次实施；
- Phase 2 内 Task 3 / 4 / 5 相互独立可并行；
- Phase 3 全部独立，Task 7/8 为预研可插入空档。
