# video 迭代规划：展示供给与渲染体验

> 依据 2026-12-21 产品评审结论制定（四应用逐个过之三；analytics 见 `plan.md`、
> ppt 见 `plan-ppt.md`，格式对齐）。核心判断：预览阶梯 / 渲染门禁 / 工程变量
> 确定性写回 / Tier-B eval 是四应用中最完整的质量设计，**流程确定性健康**；
> 短板在**展示供给侧**（风格模板零供给、音频有规则无素材）与**渲染体验**
> （成本预告缺失、失败无归因）。

## Overview

**产品定位**：对话式生成 HyperFrames 视频，预览阶梯（方案卡 → 风格帧 →
关键帧故事板 → 渲染）摊薄制作成本风险，「挑选即修订，确认才制作」；
HTML 工程为源、HyperFrames CLI 为渲染引擎、工程留沙箱可继续改稿。

**主链路**（实测代码链路）：

```text
提问（presetQueries 三条 / defaultInteractionMode: "plan"）
  → 方案卡（StorylineCard ×3 + StyleBoardCard）→ 挑选修订 → planConfirm 确认
  → 搭建 HyperFrames 工程（needsWorkspace + sandbox 工具）
  → video_snapshot 风格帧（L1b）→ 确认 look
  → video_check 全绿 → video_snapshot_strip 关键帧（L3 门禁）→ 确认
  → video_render 后台作业 → render_status 轮询 → MP4 落 renders/
  → 七 Tab 工作台（概览/预览/故事板/变量/时间线/检查/成片）
```

**评审即改项**：README 目录结构中 clientContract 行的 `sidebarTabs` /
`sidebarQuickActions` 描述超前于实现（代码零对应物）——已随本规划修正，
风格模板入口转为 Task 2 正式供给。

**走查即改项（2026-12-21 dev-link 实测）**：strip/snapshot 工具构造的会话
展示 URL 用了**工程相对路径**，而宿主 /api/workspace 解析基准是**沙箱根**
——工程在子目录时差一级必 404（工作台 Tab 以沙箱根枚举所以正常，会话内
404）。修复：toSandboxRelPaths 归一化（snapshotSync 新导出 + 两工具接线）。
历史教训同步升级：旧规则「必须用 urls 字段」成立，但 urls 本身基准错了
——单测此前未覆盖 urls 路径形态（现补 3 例）。

**迭代主题**：① 质量评估扩展（P0）；② 展示供给侧（P1）；③ 渲染体验
（P1）；④ 能力扩展与联动（P1/P2）。

## 规划原则

1. **门禁纪律不倒退**：L3 关键帧门禁 / check 全绿 / AbortError 透传三件套
   是渲染成本安全的基石，新特性不得绕过（渲染成本预告是门禁的增强而非
   旁路）。
2. **确定性写回边界**：工程变量 Tab 的「零 LLM 往返写回」模式是新功能的
   参照——能用确定性代码解决的不进对话轮。
3. **eval 方法论复用**：Tier-B 框架（固定夹具 + 基线 + 结构硬断言 + 无 Key
   跳过）直接扩展，render 因 CPU 重活维持排除（v2 评审定案不变）。
4. **每任务全绿交付**：`pnpm build` + `pnpm test` 全绿跨任务存活。

---

## Task List

### Phase 1 — P0 质量评估扩展

#### Task 1: Tier-B eval 扩展 build 档（工程搭建质量基线）

**Description**：现有 eval 只评 plan 档方案卡格式合规率；build 档（工程
搭建）是视频质量的真正载体，prompt/模型变更对「工程能否 check 全绿 /
快照能否产出」的影响无基线。本任务扩展评估面：固定简报集走完整
确认 → 搭建链路，硬断言 `video_check` 全绿 + 风格帧快照成功；render 仍
排除（定案不变）。工程搭建是 LLM 重活（token/耗时远超方案卡），夹具
少而精（2-3 个代表主题）。

**Acceptance criteria**：
- [x] build 档夹具 3 个（产品发布复用 plan 档简报 + 数据动画 + 知识科普，
      覆盖不同工程形态；选定后走 planConfirm → 工程 → check 全链路）
- [x] 硬断言：check 全绿（0 error）+ ≥1 张风格帧快照落盘（确定性后断言，
      不经 LLM——eval 直接跑 check CLI + 盘面 PNG 计数）；render 维持排除定案
- [x] 效率轨迹（轮次 / 工具调用 / token / 耗时 / 快照数）按模型落盘基线
      `<model>-build.json`（环形保留 20 次），漂移打印对比（人工审阅，对齐
      既有 G4 惯例）
- [x] 无 Key 自动跳过不变；evals 文件头注明夹具选取理由与成本预算
      （单夹具 maxSteps 40 / timeout 10min / token 约方案卡 5-10 倍）；
      README 命令区补双档 Tier-B 说明

**Verification**：
- [x] 无 Key `pnpm --filter @ginkgolab/app-video test` 全绿（148 例 + 4 跳过，
      写盘经 GINKGO_DATA_DIR 重定向到临时目录零污染）
- [ ] 有 Key 手动跑一轮：夹具全过，基线落盘；注入劣化 prompt 可见漂移
      （待 Key 环境与 analytics T1 补跑一并）

**Dependencies**: None
**Files likely touched**: `src/evals/tier-b.real-model.test.ts`（扩展）、
`src/evals/baselines/`、`apps/video/README.md`
**Estimated scope**: M（2-4 文件）

### Checkpoint: Phase 1 ✅ 门槛
- [ ] build 档质量有基线（盲区消除）
- [ ] 全仓 build + test 全绿

---

### Phase 2 — P1 展示供给侧

#### Task 2: 风格模板库（sidebarQuickActions 落地为真）

**Description**：ppt 有 12 套 stylePresets，video 用户每条视频从零描述风格
——README 早已宣称「风格模板入口」但零实现（本规划已修正该漂移）。本
任务落地 video 版风格模板：N 套预设（先 4-6 套，覆盖产品发布 / 数据动画 /
品牌宣传 / 知识科普），双态形态——① StyleBoardCard 预设档（方案卡阶段
挑选，含调色 / 字体气质 / 节奏描述）② HyperFrames 工程模板底座（compose
场景骨架 + 变量声明，搭建阶段以模板为起点而非空工程）。

**Acceptance criteria**：
- [x] 风格预设同构数据面（第一步已交付）：`src/styleTemplates.ts` 4 套起步
      （产品发布/数据动画/品牌宣传/知识科普），字段可执行性测试锁定
      （调色带色相/节奏带秒数/叙事带结构链/画面语言引导查 registry）
- [x] sidebarQuickActions 入口实现（第一步已交付）：clientRuntime 导出
      （Palette 弹层）+ index 装配（单源自 clientRuntime 引入防漂移）+
      StyleTemplateModal（PlainDialog，ppt 同款惯例）；README 行同步
- [x] 预设 × 方案卡衔接（第一步已交付）：prompt 注入模板基线段（用户消息
      「使用风格模板「<名称>」」→ 注册表精确匹配 → DATA 口径五维字段；
      未引用/坏名静默不注入——快照锁定佐证向后兼容，注册表匹配防提示词注入）
- [x] 工程模板底座（T2 下半已交付）：每模板 `engineering` 字段（场景组织/
      组合变量声明/母版要点）→ build 档注入工程骨架段（变量 Tab 开箱：
      data-composition-variables 由 LLM 声明进 index.html，变量用 var(--id)
      引用以支持确定性写回；工程仍全量 check，门禁不豁免）；模板引用扫描
      覆盖全部用户消息（build 确认消息不再含引用也能命中）

**Verification**：
- [x] 全量测试全绿（styleTemplates 11 / 弹层 4 / prompt 注入 4 例；video 全量
      169 例）
- [ ] dev-link 手动：挑预设 → 方案卡风格贴合 → 工程 check 全绿 → 变量 Tab
      有表单（待本地环境）

**Dependencies**: None
**Files likely touched**: `src/styleTemplates.ts`（新，同构数据）、
`src/clientContract.ts`、`src/server/index.ts`（prompt 注入）、`src/prompt.ts`
**Estimated scope**: M-L（4-6 文件，超 5 拆「数据面 / 注入链」两步交付）

#### Task 3: 音频供给链（BGM 素材面 + 注入规范）

**Description**：prompt 已有 `<audio>` / `data-has-audio` / muted 规则（工程
层支持音轨），但素材从哪来没有答案——「会说话的视频」是高频诉求。本任务
落最小音频面：内置免版权 BGM 曲库（版权合规见 Open Question 2）或用户
上传通道（先取其一），工程注入规范化（`<audio id>` + 音量/淡入淡出变量
化），方案卡阶段即可选配乐气质。

**Acceptance criteria**：
- [x] BGM 素材面：OQ2 已拍板**用户上传通道先行**（零版权风险零库存成本；
      内置免版权曲库后置评估）——素材面 = prompt 规范告知用户上传到工作区
      assets/（宿主文件视图原生支持上传，零开发）
- [x] 工程注入规范：audio 元素声明（id=bgm / src 指向用户实际上传文件 /
      loop）+ 音量与淡入淡出变量化（bgmVolume 0-1 / bgmFadeIn 秒，经
      getVariables() 消费，变量 Tab 直改零 LLM 往返）；无素材/选无配乐 →
      不声明任何 audio 元素（禁引用不存在文件）
- [x] 方案卡选配乐气质：plan 档新增澄清引导（轻快/沉稳/无配乐三选 +
      未上传先上传提醒）；能力宣称一致（不能生成音乐素材，用户提供可引用）
- [x] prompt 音频规则段与新规范对齐（快照重录显式评审：diff 纯新增 4 行
      零删改）

**Verification**：
- [x] 全量测试全绿（prompt 15 例含配乐断言 2 例；G2b 变量写回回归不动）
- [ ] dev-link 手动：带 BGM 渲染一条 MP4 → 音轨存在、变量可调音量（待本地
      环境与真实 BGM 文件）

**Dependencies**: Open Question 2 拍板；建议在 Task 2 后（模板底座承载
audio 变量声明）
**Files likely touched**: `src/server/tools.ts`（素材枚举）、`src/prompt.ts`、
`assets/bgm/`（若内置曲库）、工程模板
**Estimated scope**: M（3-5 文件）

### Checkpoint: Phase 2 ✅ 门槛
- [ ] 风格模板从宣称变实物（README ↔ 代码对齐）
- [ ] 音频链路端到端可渲染
- [ ] 全仓 build + test 全绿

---

### Phase 3 — P1 渲染体验

#### Task 4: 渲染成本预告（门禁确认时附预算）

**Description**：render 是 CPU 重活且后台作业化，用户确认 L3 关键帧后对
「要等多久 / 会占多少资源」零预期。本任务在门禁确认面附成本预告：从
工程事实（timeline 帧数 / 分辨率 / 场景数）推导帧总量与区间耗时（区间而
非点值，机器性能差异），确认文案一并展示。

**Acceptance criteria**：
- [x] 帧总量推导：timeline --json 已在手（strip 零成本复用）+ render 前置
      timeline 推导；fps 常量 30 显式（DEFAULT_FPS，工程未声明时行业常规值）
- [x] 区间耗时预告：`SECONDS_PER_FRAME_MIN/MAX = 0.8/2.5` 标定常量显式
      （首轮实测后校准）；区间而非点值（机器差异）；异常时长（负数/NaN）
      按 0 处理仍 1 帧保底；0.01s → ceil 保底 1 帧不跳帧
- [x] 双路预告：`video_snapshot_strip` 零成本附 renderEstimate（timeline
      已在手）；`video_render` 结果附预告 + 消息文案（约 N 帧 / 预计 X-Y
      分钟，区间含机器差异提示）——确认文案由 LLM 呈现
- [x] 偏差遥测：`render-estimate-stats.json`（predictions/faster/
      withinRange/slower/lastRatio）；仅自然退出（code 非 null）计入——
      信号终止（超时杀/会话释放/取消）不进校准源；jobId 去重（每作业一次）

**Verification**：
- [x] 全量测试全绿（renderEstimate 12 例：预告数学 / 人类可读格式 / 偏差
      分类 / jobId 去重 / 目录注入零污染）
- [ ] dev-link 手动：L3 确认文案含「约 N 帧，预计 X-Y 分钟」（待本地环境）

**Dependencies**: None
**Files likely touched**: `src/server/tools.ts`（strip/render 路径）、
`src/client/parseTimeline.ts`（复用）、遥测接缝
**Estimated scope**: S-M（2-4 文件）

#### Task 5: 渲染失败归因层

**Description**：render_status 透传 CLI 错误，但用户看到的是 hyperframes
原始报错——不知道哪帧 / 哪场景 / 是不是自己改坏了工程。本任务加归因层：
CLI 错误 → 场景/时间点定位（错误栈里的场景 id 与 timeline 对齐）→ 常见
错因映射表（字体缺失 / 素材 404 / 超时 / 内存）→ 成片 Tab 与工具结果
给出「建议动作」（如：补素材 / 拆分渲染 / 降分辨率）。

**Acceptance criteria**：
- [x] 错误分类映射表：**7 类**（超出 ≥4 要求）——engine（hyperframes 不可用，
      优先于素材类 ENOENT 防误归因）/ script（场景脚本抛错）/ font / asset
      （ENOENT+扩展名）/ network（渲染无网）/ timeout / memory，每类带建议
      动作；未命中 → null 原文透传（不吞不编）
- [x] 场景定位：affectedFiles 线索提取（错误上下文里的工程/素材路径，best-
      effort ≤5 条去重；正则字符类修正——不含空格防贪婪吞词）
- [x] 成片 Tab 失败态归因卡：RendersPanel 经 action 网关
      （video_render_failure）拉取最近失败 → 归因卡（类别徽标 + 建议动作 +
      涉及文件 + 原始错误折叠）；失败过时判定（renders/ 最新产物 mtime 晚于
      失败 → stale 不展示）；attribution null → 原文透传卡
- [x] AbortError 透传纪律不破：信号终止正则先于一切分类（被信号/SIGKILL/
      SIGTERM/会话释放 → null 不进归因）；renderJobs 保持注册表纯查询
      （getLastRenderFailure 无 I/O）

**Verification**：
- [x] 全量测试全绿（atlas 9 例：七类 + 优先级 + 透传 + 文件提取 / RendersPanel
      四态 4 例）
- [ ] dev-link 手动：制造素材缺失渲染 → 归因卡定位到场景 + 建议动作（待本地环境）

**Dependencies**: None（与 Task 4 独立，可并行）
**Files likely touched**: `src/server/renderJobs.ts`、`src/server/tools.ts`
（render_status 投影）、`src/client/panels/RendersPanel.tsx`
**Estimated scope**: M（3-5 文件）

### Checkpoint: Phase 3 ✅ 门槛
- [ ] 渲染前有预算、失败有归因（等待与排障体验闭环）
- [ ] 门禁与 Abort 纪律零破坏
- [ ] 全仓 build + test 全绿

---

### Phase 4 — 能力扩展与联动（P1/P2）

#### Task 6: 竖屏 9:16 preset 与画幅档位

**Description**：presetQueries 与工程语境默认横屏 16:9，社交场景（短视频
投放）的竖屏诉求无供给。本任务落画幅档位：9:16 / 1:1 / 16:9 三档——
presetQueries 增竖屏样例、工程模板按画幅出对应 compose 骨架（竖屏版式
假设横屏的 overlay 布局全部过 check）、方案卡声明画幅。

**Acceptance criteria**：
- [x] 画幅档位数据面（三档 ASPECT_PRESETS：16:9/9:16/1:1，含 data-width/height
      声明值与安全区细则）+ 方案卡声明字段（StorylineCard schema 末位可选
      aspect 枚举——位置参数向后兼容；选中动作 prompt 画幅传递至 build 轮）
- [x] 竖屏适配：段6 画幅注入（默认档一句话；9:16 完整平台 UI 遮挡区细则
      顶部 ~12%/底部 ~20%/字幕中带/左右 8% + 换档纪律「不是改个数字」）；
      工程由 LLM 按指引搭建、仍全量过 video_check（验收线=门禁不豁免）
- [x] presetQueries 增竖屏样例（portrait-seeding「竖屏 15s 产品种草」+ en-US
      i18n 覆盖同步）
- [x] 横屏既有路径零回归：默认 16:9 路径行为不变（尺寸行文案重排为画幅表，
      快照重录显式评审）；未知画幅 key 回落默认 16:9（实现修正）

**Verification**：
- [x] 全量测试全绿（styleTemplates 画幅 6 例 + prompt 注入断言 + StorylineCard
      schema/选线 prompt 透传；video 全量 203 例）
- [ ] dev-link 手动：竖屏 preset 全链路 → MP4 规格正确（9:16）（待本地环境）

**Dependencies**: Task 2（工程模板底座承载画幅）
**Files likely touched**: `src/styleTemplates.ts`、`src/clientContract.ts`、
`src/prompt.ts`
**Estimated scope**: S-M（2-4 文件）

#### Task 7: ppt 联动消费（成片/片段进 PPT）

**Description**：ppt plan-ppt.md Task 8 预研 PPTX 嵌视频可行性并出联动契约
草案。本任务做 video 侧供给：成片/指定片段的产物引用面（路径 / 时长 /
封面帧元信息），按对齐后的契约暴露——片段裁剪先不做（整片引用起步）。

**Acceptance criteria**：
- [ ] 成片元信息投影（路径 / 时长 / 分辨率 / 封面帧），契约对齐后接入
- [ ] 对齐前不装配（同 ppt T6 纪律）

**Dependencies**: plan-ppt.md Task 8（预研结论 + 契约草案）
**Files likely touched**: `src/server/artifacts.ts`、`src/server/tools.ts`
**Estimated scope**: S

#### Task 8: 平台 0.5 兼容门（随全仓预研）

**Description**：`engines.platform >=0.3.0 <0.5.0` 上界门临近，随 analytics
plan.md Task 7 全仓预研；video 侧特别关注 needsWorkspace / filesystem/bash
工具能力面的 API 演进。

**Acceptance criteria**：
- [x] 影响清单（design 先例同款落 README 速查 8 条：workspace 只读投影
      两处收敛点 / video_render 专有能力 key / listArtifacts 投影演进 / T7 状态；
      全仓汇总随 analytics T7）
- [x] README 契约速查回填（第 7 条双 React 收敛坑 + clientAbi 1→2 漂移修正，
      「以 gen-docs 自动区块为准」教训入速查）

**Dependencies**: analytics plan.md Task 7
**Files likely touched**: `README.md`
**Estimated scope**: S

### Checkpoint: Complete ✅ 门槛
- [ ] Phase 1-3 全部任务关闭，五道门全绿
- [ ] Phase 4 联动项随契约对齐推进
- [ ] 四应用规划文档全部就位，跨应用契约对齐有清单

---

## Risks and Mitigations

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 风格模板底座与 HyperFrames 生态漂移（registry/适配器升级致模板过时） | 中 | 模板版本化 + 搭建后全量 check 门禁兜底（模板不豁免门禁） |
| build 档 eval 成本失控（工程搭建是 LLM 重活） | 中 | 夹具 2-3 个少而精；夹具 token 预算显式化；夜间跑不阻塞 PR |
| BGM 版权合规 | 高（若内置曲库） | Open Question 2 前置拍板；只收免版权可商用源并留授权记录 |
| 渲染耗时预估不准反噬信任 | 中 | 区间预告（非点值）+ 偏差遥测校准常量 |
| 归因映射误分类误导排障 | 中 | 未知错误回落原文透传；分类表保守（只收高置信模式） |
| 竖屏模板安全区假设错（平台 UI 遮挡） | 中 | 安全区常量显式化；实机 dev-link 验收 |

## Open Questions（需要拍板）

1. **风格模板底座形态**：纯风格板描述档（轻，方案卡阶段起效）vs 可运行
   工程模板（重，搭建阶段起效）——本方案默认双态，若成本受限先做哪态？
2. **BGM 素材来源**：内置免版权曲库（版权审查成本）/ 用户上传（无库存
   冷启动难）/ 平台资产库（依赖基座能力）？
3. **画幅档位范围**：三档（9:16 / 1:1 / 16:9）够吗，还是留平台级画幅
   配置（基座能力）？

## Parallelization

- Phase 1 / Phase 2 / Phase 3 三阶段间无硬依赖，T1 可与 T2 并行启动；
- Phase 2 内 Task 3 建议在 Task 2 后（模板底座承载 audio 变量）；
- Phase 3 内 Task 4 / 5 独立可并行；
- Task 6 依赖 Task 2；Task 7 依赖 ppt T8 契约草案；Task 8 随全仓预研。
