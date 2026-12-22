# ppt 迭代规划：质量门禁与体验纵深

> 依据 2026-12-21 产品评审结论制定（四应用逐个过之二；analytics 见同目录
> `plan.md`，本文件格式与其对齐）。核心判断：阶段机 / 权限档 / 机械回出 /
> 分批纪律四件套是防 LLM 漂移的硬设计，**生成链路的确定性工程健康**；短板
> 与 analytics 同构——质量回归无门禁（prompt 快照只锁文本不锁生成质量），
> 以及品牌定制 / 模板沉淀 / 跨应用联动三处体验缺口。

## Overview

**产品定位**：对话式生成演示文稿，spec-first 两阶段（pptSpec 预览确认 →
确定性编译 PPTX+HTML 双交付物）。核心卖点是「确定性」：LLM 只产 DSL，
编译是代码；对话内预览与产物同一份实现（compose 同构渲染内核）。

**主链路**（实测代码链路）：

```text
规划档（readonly）：叙事大纲（逐页大纲表 + 密度交替）→ 用户确认
  → 申请提权
执行档（full）：
  1. spec 草稿先行（≥8 页 deck：deck 级 palette/typeScale + deck.layouts
     3-5 个版式模板 + 占位页；设计 token 第一版落 spec）
  2. compile_deck → previewDsl 权威预览（机械回出）→ 用户确认版式
  3. 逐页填充：每批 4-6 页 + validate_deck 自修 + 进度简报 + 「继续」接续
  → 交付：PPTX（可编辑）+ HTML（在线）+ 幻灯片产物工作台
```

**迭代主题**（对应任务）：① 生成质量门禁（P0）；② 体验纵深：品牌定制 /
模板沉淀 / 页级操作（P1）；③ 跨应用联动（P1，依赖 analytics T6）；④
能力边界预研（P2）。

## 规划原则

1. **确定性资产不倒退**：阶段机 / previewDsl 机械回出 / 权限档同源三件套
   是本应用的质量基石，任何新特性不得绕过（如单页重生成必须走
   edit_file 页级替换路径，不允许整 deck 重写）。
2. **评估方法论对齐 analytics**：Tier-B「固定夹具 + 基线对比 + 结构硬断言 +
   漂移人工审阅」的框架直接复用，评估对象从看板换成 deck 编译。
3. **联动走契约**：analytics 快照消费以待对齐的导出契约为唯一接口，
   ppt 侧不 hardcode analytics 内部结构。
4. **每任务全绿交付**：`pnpm build` + `pnpm test` 全绿跨任务存活。

---

## Task List

### Phase 1 — P0 质量门禁

#### Task 1: Tier-B 式生成质量评估（evals 从零建立）

**Description**：analytics 有 `src/evals/tier-b.real-model.test.ts`（固定夹具
+ 基线轨迹对比 + 结构成功硬断言，无 Key 自动跳过），ppt 无对应物——
`prompt.test.ts` 只锁 prompt 文本快照，prompt/模型变更对 deck 生成质量的
影响无门禁。本任务建立 ppt 评估：固定「风格 × 主题」矩阵夹具（覆盖 12
预设 × 2-3 个代表性主题），真实模型跑 spec 生成 → compile_deck，硬断言
编译成功 + spec 通过 pptSpec 校验；页数 / 布局分布 / token 轨迹落盘基线，
漂移打印对比（人工审阅）。

**Acceptance criteria**：
- [x] `src/evals/` 建立：矩阵夹具（12 风格全量，每风格按品类配对代表主题）+
      基线落盘 `baselines/<model>.json`（环形 20，对齐 video 惯例）
- [x] 硬断言只锁结构成功：每夹具产出可通过 pptSpec 校验（validateSlideSpec）
      的 spec 且 compile_deck 成功（PPTX + HTML 双产物落盘）+ spec.style =
      指定风格 baseStyle
- [x] 无 Key 环境整组自动跳过（CI 默认不跑，与 analytics 一致）
- [x] 基线更新流程注明（何种改动允许重录，对齐 analytics T1 纪律）
- [ ] 与 analytics T1 共享夜间 workflow 设计（同一 job 分矩阵，或各自
      workflow——取实施时更简者，文档注明）——待夜间 workflow 统一设计时
      一并定（analytics T1 遗留同步项）

**Verification**：
- [x] 无 Key `pnpm --filter @ginkgolab/app-ppt test` 全绿（evals 跳过）
- [ ] 有 Key 手动跑一轮：12 夹具编译全绿，基线文件落盘（待 Key）
- [ ] 人为注入劣化 prompt（删分批纪律段）→ 有 Key 跑可见轨迹漂移（待 Key）

**Dependencies**: None
**Files likely touched**: `src/evals/`（新）、`.github/workflows/`（与
analytics T1 协调）、`apps/ppt/README.md`
**Estimated scope**: M（3-5 文件）

#### Task 2: 大纲 ↔ spec 对齐守卫

**Description**：plan 档确认的叙事大纲（逐页大纲表）与 build 档 spec 实际
页清单之间无校验——多轮对话后页数 / 章节结构漂移无人发现，填充完才发现
大纲走样返工成本高。本任务把大纲确认落为沙箱事实（`outline.md` 或 spec
元字段），validate_deck / compile_deck 时校验 spec 页数与章节覆盖 vs 大纲
基线（容差显式），漂移显式提醒且不阻塞（提示 LLM 向用户确认而非静默）。

**Acceptance criteria**：
- [ ] 大纲确认动作有落盘形态（阶段机可读，接续零损耗原则不破坏）
- [ ] validate_deck 附带对齐检查结果（页数容差 / 章节标题覆盖），漂移时
      nextAction 提示「大纲与 spec 漂移，请确认以哪边为准」
- [ ] 无大纲（用户跳过 plan 档直接 build）时检查静默跳过，不阻塞
- [ ] deckStage / deckWorkflow 测试补漂移 / 对齐 / 无大纲三路径

**Verification**：
- [ ] 全量测试全绿
- [ ] dev-link 手动：plan 确认 10 页大纲 → spec 写 8 页 → validate 提示漂移

**Dependencies**: None
**Files likely touched**: `src/server/deckStage.ts`、`src/server/deckWorkflow.ts`、
`src/server/compileDeck.ts`（校验挂点）、`src/prompt.ts`（工具说明段同步）
**Estimated scope**: M（3-5 文件）

### Checkpoint: Phase 1 ✅ 门槛
- [ ] 生成质量有基线门禁（劣化可发现，与 analytics 对齐）
- [ ] 大纲漂移可感知（返工成本前置）
- [ ] 全仓 build + test 全绿

---

### Phase 2 — P1 体验纵深

#### Task 3: 品牌定制派生风格档

**Description**：deck 级 `palette`/`typeScale` 覆盖能力已存在但只靠对话描述，
无结构化入口。本任务 UI 化：风格四件套（StyleLibraryModal）增加「品牌
定制」入口——输入品牌主色 / 辅助色 / 字体偏好，从所选预设派生个人风格档
（复用 stylePresets 的 palette 派生逻辑），落为可复用条目并在生成时注入。

**Acceptance criteria**：
- [x] 品牌定制 UI（第一步已交付）：选预设 + 主/辅色输入 → 派生调色板色带
      实时预览（非法色值输入中不派生）；规范消息一键带入
- [x] 派生逻辑：brand 原值落 brand 槽（明暗两档一致——品牌识别跨明暗）；
      brandSoft 向底色混 85%/75%（软底不刺眼）；accent 缺省沿用基底 gold；
      其余五槽继承基底（气质继承不另造轮子）——确定性（同输入同输出）
- [x] 生成链路：派生 palette 经规范消息（规则 186 解析格式：9 键完整 hex +
      typeScale 沿用声明）→ deck 级 palette/typeScale 覆盖注入 spec——
      prompt/快照零改动（骑既有粘贴风格解析规则）
- [x] 派生档可保存复用（沙箱内会话域存储，第二步交付：brandStyleStore 存储
      三原语（save/list/remove，宽容读 + 形态防线）+ dispatchAction
      brand-style-save/list/delete 三动作 + 弹层保存按钮与已存条目区；
      Open Question 1 跨会话持久化随基座）

**Verification**：
- [x] 全量测试全绿（brandStyle 12 例：确定性/插槽映射/hex 工具/确定性重复
      + StyleLibraryModal 品牌定制区 2 例 + brandStyleStore 存储往返 5 例
      + dispatch brand-style 网关 wiring 3 例；ppt 全套 223 例全绿，
      build 发布形态冒烟通过）
- [ ] dev-link 手动：输品牌色 → 预览更新 → 生成 deck 视觉符合品牌色（待本地
      环境；调色板色带预览已可单元验证）

**Dependencies**: None
**Files likely touched**: `src/client/StyleLibraryModal.tsx`（或新组件）、
`src/compose/stylePresets.ts`（派生函数若需补）、`src/server/dispatchAction.ts`
**Estimated scope**: M（3-5 文件）

#### Task 4: 单页重生成语义动作

**Description**：修订场景现在靠对话说「改第 5 页」，LLM 可能顺手改动其他
页（edit_file 页级替换能精确执行，但意图约束在 prompt 软规则里）。本任务
把「重生成第 N 页」显式化为 deck_status / nextAction 语义动作：执行时
prompt 注入「仅允许改动第 N 页」硬约束，其余页文件在重生成前后做不变性
校验（compile_deck 前后 spec 除目标页外逐字节一致）。

**Acceptance criteria**：
- [x] dispatchAction / deck_status 支持页级动作声明（目标页 N）：
      page_regen_start/verify/cancel 三动作 + deck_status 逐 deck 投影
      regenLock { page, total, startedAt }（目标页锁定可见）
- [x] prompt 工作流速查段注入页级硬约束（仅 full 档）：deckWorkflow 阶段
      文案追加指引（filling/deliverable 的 full 档，速查表与工具 nextAction
      话术同源双侧生效）；readonly 档不宣称（测试断言双向锁定）
- [x] 不变性校验：pageRegen.ts 快照锁（canonical JSON 逐字节比对非目标
      页）——违反即红（violations 精确指向被改页，锁保留修复后重验，
      验证通过才消费）；页数漂移视为全体非目标页违规。负例实验记录进
      pageRegen.test.ts 头注释（改非目标页/增删页/无锁 verify/损坏锁）
- [x] 与阶段机协同：page_regen_start 前置 inspectDeckStage 门槛，仅
      filling/deliverable 可用（preview_ready 前无页可重做 → 拒绝并报当前阶段）

**Verification**：
- [x] 全量测试全绿（含不变性负例：pageRegen 6 例 + dispatch wiring 3 例
      全链路/短路拒绝/取消 + prompt 双档断言；ppt 全套 246 例全绿，
      build 发布形态冒烟通过）
- [ ] dev-link 手动：交付后重做第 3 页 → 其余页 spec 不变（待本地环境）

**Dependencies**: None
**Files likely touched**: `src/server/dispatchAction.ts`、`src/server/deckWorkflow.ts`、
`src/server/deckStage.ts`、`src/prompt.ts`
**Estimated scope**: M（3-5 文件）

#### Task 5: 个人模板库（layouts + palette 沉淀）

**Description**：已交付 deck 的 `deck.layouts`（3-5 个版式模板）+ palette
是一次性资产——用户下次做同类 deck 从零再来。本任务把「另存为模板」落为
功能：交付后可把当前 deck 的 layouts/palette 抽取为模板条目（命名 / 分类），
下次生成时在风格四件套中选择，以 deck 级 layouts 注入 spec（既有 template
版式机制，零编译改动）。

**Acceptance criteria**：
- [x] 交付后入口：弹层「我的模板」分区从 deck_status 拉已落盘 deck 下拉 →
      deck-template-save 抽取当前 deck.layouts + palette/typeScale → 模板条目
      （命名必填禁用态门控 / 分类沿风格品类四选一）
- [x] 模板选择后生成：带入规范消息【版式模板：名】→ prompt 版式库规则新增
      解析段（读沙箱 deck-templates.json 按名定位，以其 layouts 为基础填槽
      不重造版式；palette/typeScale 并入 deck 级覆盖）
- [x] 模板与 12 预设并存展示（「我的模板」分区），可删除（幂等）
- [x] 存储面落沙箱会话域（deck-templates.json，与 T3 brandStyleStore 同款
      惯例：宽容读/倒序/同 id 覆盖/防穿越；跨会话持久化升级见 Open Question 1）

**Verification**：
- [x] 全量测试全绿（抽取 / 注入 / 删除三路径：store 往返+抽取+损坏容错 6 例
      + dispatch wiring 4 例（含防穿越/无 layouts 拒绝）+ 弹层列表/带入/删除/
      抽取保存/网关降级 2 例 + prompt 解析段断言；ppt 全套 236 例全绿，
      build 发布形态冒烟通过）
- [ ] dev-link 手动：交付 deck → 存模板 → 新会话用模板生成 → 版式一致
      （待本地环境）

**Dependencies**: None（与 Task 3 共享存储面，建议同批实施）
**Files likely touched**: `src/server/dispatchAction.ts`、`src/client/`（四件套
扩展）、`src/compose/stylePresets.ts`（条目结构复用）
**Estimated scope**: M（3-5 文件）

### Checkpoint: Phase 2 ✅ 门槛
- [ ] 品牌定制 / 页级重做 / 模板沉淀三条体验主线可用
- [ ] 全部新动作走既有阶段机与权限档（无旁路）
- [ ] 全仓 build + test 全绿

---

### Phase 3 — 跨应用联动（P1，依赖 analytics T6）

#### Task 6: analytics 数据快照消费——chart 页自动填数

**Description**：analytics T6 落了看板快照导出端点（契约草案待两应用对齐）。
本任务做 ppt 消费侧：对话中引用 analytics 看板（id）→ 拉取快照 → chart
布局页 params 以快照数据填充（数据口径与 analytics 物化数据一致，不重跑
SQL）。契约对齐前仅做适配层骨架 + 契约测试占位，对齐后填实现。

**Acceptance criteria**：
- [ ] 契约适配层：快照 JSON → pptSpec chart params 映射（字段缺失显式
      报错不静默）
- [ ] 工具或 prompt 段声明引用方式（用户给出看板 id / 从收藏库选择）
- [ ] 契约测试占位：以 analytics 导出端点的 schema fixture 校验映射（两
      侧测试共享 fixture 文件，防单边漂移）
- [ ] 对齐前不装配（feature 未就绪不宣称，对齐权限档同源纪律）

**Verification**：
- [ ] 全量测试全绿（fixture 驱动的映射测试）
- [ ] 两应用契约对齐后端到端：analytics 收藏看板 → ppt 数据页填数

**Dependencies**: analytics plan.md Task 6（导出端点 + 契约对齐）
**Files likely touched**: `src/server/index.ts`（工具装配）、契约适配层（新）、
共享 fixture
**Estimated scope**: S-M（2-4 文件）

---

### Phase 4 — 能力边界预研（P2，产出结论/方案，不立即实施）

#### Task 7: 图型词汇对齐与平台需求合并提交

**Description**：ppt chartSpec 缺 radar（analytics 侧有 RadarChart），两应用
图表词汇不对齐；且双方都缺 sankey/treemap/waterfall 等高级图型（平台
chart-spec 天花板）。与 analytics plan.md Task 7 合并：一张需求清单提交
基座（含两应用真实场景用例 + 对齐建议），ppt 侧待平台补齐后接入 radar。

**Acceptance criteria**：
- [ ] 与 analytics T7 合并的需求清单（radar 对齐 + 高级图型，含场景用例）
- [ ] ppt chartSpec 扩展预留（radar 接入点注明，平台就绪即接）

**Dependencies**: analytics plan.md Task 7（合并提交）
**Files likely touched**: 需求清单文档、`src/chartSpec.ts`（预留注释）
**Estimated scope**: S

#### Task 8: PPTX 嵌视频 / 动图预研（video 联动草案）

**Description**：image 页仅静态图。预研两条线：① pptxgenjs 原生嵌视频能力
边界（addMedia 支持面 / 平台渲染器兼容）；② 与本仓 video 应用联动
（HyperFrames 片段导出 MP4 → PPTX 嵌入 / HTML video 页布局）。产出可行性
结论与联动契约草案，实施另立项。

**Acceptance criteria**：
- [ ] pptxgenjs 嵌媒体能力矩阵（格式 / 平台 PowerPoint / WPS 兼容风险）
- [ ] video 联动契约草案（产物形态 / 传递通道 / 降级路径——视频不可用时
      回落封面帧静态图）
- [ ] 结论回填 README（若形成方向性决策）

**Dependencies**: None（video 评审后补充输入）
**Files likely touched**: 预研文档、`README.md`
**Estimated scope**: S

#### Task 9: 动效词汇扩展评估（强调 / 路径动画）

**Description**：切页 + 元素级入场已有（确定性 OOXML 注入）。评估强调动画
（脉冲 / 变色）与路径动画的 OOXML timing 树实现成本与视觉收益，产出
「做 / 不做 / 缓做」结论——timing 树复杂度高，避免为动效而动效。

**Acceptance criteria**：
- [ ] 成本 / 收益评估文档（含 1-2 个 POC 片段：手写 OOXML timing 验证
      渲染器兼容）
- [ ] 结论显式（做 → 立任务；缓 → 触发条件；不做 → 理由记录）

**Dependencies**: None
**Files likely touched**: 评估文档（POC 可入 `src/server/slideMotion.test.ts`
邻近实验文件）
**Estimated scope**: S

#### Task 10: PPTX / HTML 视觉一致性 diff 预研

**Description**：确定性编译保证同 spec 同产物，但 PPTX（PowerPoint 渲染）
与 HTML 双端视觉差异（字体回退 / roundRect vs rgba）无回归手段——现状
HTML 侧有 compose 渲染快照，PPTX 侧是 OOXML 结构断言。预研渲染成图
视觉 diff 的管线成本（PPTX → 图自动化依赖 LibreOffice/渲染服务），给出
性价比结论；成本过高则记录「接受的结构断言边界」。

**Acceptance criteria**：
- [ ] 管线 POC（PPTX → 渲染图 → 与 HTML 截图 diff）成本 / 稳定性结论
- [ ] 结论显式：做（立任务）/ 不做（边界记录进 README 契约速查）

**Dependencies**: None
**Files likely touched**: 预研文档
**Estimated scope**: S

### Checkpoint: Complete ✅ 门槛
- [ ] Phase 1/2/3 全部任务关闭，五道门全绿
- [ ] Phase 4 预研结论回填（需求清单 / 可行性结论显式）
- [ ] analytics / video / design 评审联动项对齐

---

## Risks and Mitigations

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| eval 矩阵成本高（12 风格 × 主题全跑） | 中 | 夹具规模先 6-8 个（代表性风格 × 2 主题），基线稳定后扩全矩阵 |
| 大纲守卫误报（用户刻意改结构） | 中 | 漂移只提醒不阻塞，「以哪边为准」交用户裁决 |
| 派生风格档对比度翻车（品牌色过浅/过暗） | 中 | 复用 stylePresets 既有派生（含明暗双档）；预览卡强制实时反映 |
| 单页重生成约束被 LLM 无视（prompt 软约束失效） | 中 | 不变性校验硬断言兜底（diff 非零即红），不只靠 prompt |
| 模板库存储落沙箱会话域，跨会话丢 | 中 | Open Question 1 拍板前置；先会话域明确告知边界 |
| analytics 契约单边演进 | 低 | 共享 fixture 文件两侧测试同源；对齐前不装配 |
| 嵌视频平台渲染器不兼容 | 高（若做） | 预研先行，降级路径（封面帧回落）写入契约草案 |

## Open Questions（需要拍板）

1. **模板库 / 品牌档存储位置**：应用沙箱会话域（本方案默认，跨会话不保）
   还是平台用户数据域（需基座能力确认）？
2. **eval 矩阵规模与成本**：Phase 1 先 6-8 夹具还是直接全矩阵 24+？
3. **视频嵌入优先级**：若预研结论 pptxgenjs 可行，升 P1 还是留 P2 观望
   video 应用评审结论？

## Parallelization

- Phase 1 内 Task 1 / 2 相互独立，可两路并行（Task 1 与 analytics T1 共享
  workflow 设计，建议两应用协调实施）；
- Phase 2 内 Task 3 / 4 独立；Task 3 / 5 共享存储面，建议同批；
- Task 6 严格依赖 analytics T6 契约对齐，不抢占跑；
- Phase 4 全部独立预研，随时可插入空档。
