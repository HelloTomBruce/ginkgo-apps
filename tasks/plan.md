# ginkgo-apps 架构治理：规划与实施方案

> 依据 2026-12-17 架构评审结论制定。核心判断：分层与产物确定性设计健康，
> 短板在「约定靠人肉与事故驱动」而非「契约靠机器强制」。本方案把已写进
> README 的教训，逐条转译为构建期/测试期即可变红的守卫。

## Overview

本仓是 Ginkgo 平台 4 个官方插件应用（analytics / ppt / video / design）的单仓。
评审发现的问题按层归位：

| 层 | 问题 | 现状证据 |
| --- | --- | --- |
| 契约传播 | 踩坑清单靠 4 份 README 人肉同步；防漂移门禁只有 ppt 有，且生成区块被 WIP 文档改删 | docsContract.test 当前红灯 |
| 装载契约 | dev（index.ts）/ npm 安装（install.ts）双通道等价性无守卫 | 仅 design 有 install.test.ts |
| 平台契约 | `dashboardToolbar` 声明与 REST 实现可漂移（video 404 事故） | README 教训 3 |
| 构建发布 | write-dist-manifest 不校验 exports↔entry↔dist 一致；publish/package.json 半跟踪 | design 0.4.5 补 exports 事故 |
| 版本治理 | 4 包手工同步版本，无 changesets | 全部 0.4.5；fb48bb8 紧急绕行 |
| 资源面 | analytics 全部 DB 驱动（含原生 duckdb）静态进宿主进程 | package.json dependencies |
| 工程基线 | 无根级 lint/tsconfig/CI typecheck | ci.yml 仅 build+test |

## 架构决策（本方案的原则）

1. **守卫优先于文档**：能被机器判定的契约（导出形态、字段对齐、文件一致性）
   一律下沉为测试或构建断言；README 只保留不可判定的经验性内容。
2. **发布管道零改动**：changesets 只接管版本号与 changelog；发布仍走既有
   `tag → release.yml → publish/` 管道（管道刚在 fc73907 稳定，不推倒）。
3. **本仓自治**：`@ginkgolab/app-build` 是基座仓发布的外部包，**本方案不修改
   基座**；所有守卫落在本仓 `scripts/` 与各应用测试层。
4. **每任务全绿交付**：每个任务结束点 `pnpm build` + `pnpm test` 必须全绿，
   不允许「守卫建好了但主线红着」的中间态跨任务存活。

---

## Task List

### Phase 1 — 止血与守卫地基（P0）

#### Task 1: 修复 ppt docsContract 红灯 + 补全 gen:docs 脚本  ✅ 已完成（2026-12-17）

**Description**：当前工作区未提交的 README 精简删掉了
`<!-- BEGIN:auto:layout-contract -->` 标记对，导致
`docsContract.test.ts` 2 例红灯（防漂移门禁失效）。本任务在**保留精简内容**
的前提下补回生成区块，并补上 `gen:docs` 脚本（docsContract.ts 注释引用了
`pnpm gen:docs`，但 package.json scripts 未声明——文档与实现已脱节）。

**Acceptance criteria**：
- [x] `apps/ppt/README.md` 含完整 layout-contract 生成区块，内容与
      `docsContract.ts` 输出逐字一致（测试自动判定）
- [x] `apps/ppt/package.json` 新增 `"gen:docs"` script，可通过 pnpm 调用
- [x] gen:docs 连跑两遍幂等（第二遍输出"已与常量同步，无需更新"）
- [x] README 精简的其他内容不受影响（不回滚 WIP）

> 实跑备注：生成标题的孤儿编号 `### 2.1 布局` 一并归位为 `### 布局`
> （旧版编号目录已随精简移除；单一事实源改在 docsContract.ts，重新生成即一致）。

**Verification**：
- `pnpm --filter @ginkgolab/app-ppt test` 全绿（177 例）
- `pnpm --filter @ginkgolab/app-ppt run gen:docs && git diff --stat` 二次为空

**Dependencies**: None
**Files**: `apps/ppt/README.md`、`apps/ppt/package.json`、（视需要）
`apps/ppt/scripts/gen-docs.ts`
**Estimated scope**: S（1-2 文件）

---

#### Task 2: 构建期契约守卫——write-dist-manifest 一致性校验 + clientRuntime 形态冒烟  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] 删掉任一 exports 指向的 dist 文件 → build 立即红（负例实验：移走
      install.d.ts，报"entry ↔ exports 漂移"，exit 1）
- [x] 制造双层嵌套导出（`default` 键签名）→ 冒烟红（报"宿主读取落空"形态）
- [x] 4 应用正常 build 全绿，守卫输出含各应用校验清单（顶层导出逐应用打印）

> 实跑增量（超出计划的收获）：
> 1. **守卫首跑即抓到真实漂移**——analytics `manifestMeta.ts` 缺
>    `clientEntry`（design/ppt/video 均有；analytics 在 install.ts 组装时才
>    补上，`./manifest` 投影与其余三应用不一致）。已归位 manifestMeta.ts、
>    install.ts 去重（产物字段不变，零行为变化）。
> 2. 冒烟沙箱额外覆盖第三条事故链：**process 泄漏**（缺
>    `platform: "browser"` 时浏览器抛 `process is not defined`）——沙箱不提供
>    process，求值期引用即红（负例 3 验证）。
> 3. 假宿主运行时用松散代理覆盖 react 系与 UI 运行时 shim 的全部键面
>    （React / jsxRuntime / createLibrary / defineComponent / Renderer…）。

**Verification**：
- `pnpm -r --filter "./apps/**" run build` 全绿
- 负例实验：临时破坏产物后 build 失败，恢复后复绿（在 PR 描述附实验记录）

**Dependencies**: None
**Files**: `scripts/write-dist-manifest.mjs`、`scripts/verify-client-runtime.mjs`（新）、
`apps/*/package.json`（build script 追加一步）
**Estimated scope**: M（3-6 文件）

---

#### Task 3: 双通道等价性守卫——install/index 对齐测试推广到全应用  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] 4 应用均有 install 契约测试，含三类断言（纯数据 / manifest 对齐 /
      package 门禁 + hasWorkspace、server 能力字段逐键 parity）
- [x] 人为在 install.client 塞入组件引用 → 测试红（负例实验：注入
      `evil: () => {}`，报 `client.evil 是函数引用` 带轨迹，恢复后复绿）
- [x] 现网定义通过全部断言——**并再次暴露两处既有漂移，已先修复**：
      1. analytics `manifestMeta.ts` 缺 `clientEntry`（Task 2 已修复）；
      2. analytics install 通道 server 缺 `requiredCapabilities`
         （dev 声明 `["sql_query","chart_spec","methodology"]`，工厂产物只有
         `requiresDataTools`）→ 已在 `server/index.ts` 工厂返回补齐。
- [x] 断言形态统一：`install.manifest 剥掉 package 后 === dev.manifest 剥掉
      package 后`（兼容 ppt/video 的 package 内联 manifestMeta 与
      analytics/design 的 install 组装补 package 两种布局）

### Checkpoint: Phase 1  ✅ 已达成（2026-12-17）
- [x] 全仓 build + test 全绿（8 项守卫输出 / 递归 exit 0；analytics 239、
      design 37、video 143、ppt 182）
- [x] 三类守卫就位：发布形态一致性 / clientRuntime 形态冒烟 / 双通道等价性
- [x] 守卫上线即抓到 **3 处真实漂移**并全部修复（analytics clientEntry ×1、
      requiredCapabilities ×1、另 ppt docsContract 红灯为 Task 1 本体）

---

### Phase 2 — 平台契约与发布治理（P1）

#### Task 4: dashboardToolbar 声明一致性自检  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] analytics 看板宿主配对守卫（[dashboardHost.test.ts](apps/analytics/src/server/dashboardHost.test.ts)
      新增 3 例）：① client 契约启用 pin/favorite 的事实陈述；② 声明 REST
      特性位 ⟹ server.httpHandlers 必须存在；③ GET dashboards 路由进程内
      自检非 404（实现面存活）
- [x] video 双重回归锁（install.test 注入 2 例）：配对纪律 + dashboardToolbar
      **保持未声明**（REST 实现前不得声明，与 clientContract 注释成对解除）
- [x] 统一配对断言推广到 ppt/design：启用 pin/favorite 必须实现 httpHandlers
- [x] 两应用 README 契约速查的教训已由守卫接管（测试注释引用事故来源）

> 实跑增量：~~ppt 的 dashboardToolbar 是 title-only 声明（不触发 REST 解析）~~
> **已被运行时证伪并二次修正（2026-12-17 晚）**：analytics 全特性声明 +
> ppt title-only 声明并存时，宿主把 analytics 画板的收藏动作解析到了 ppt
> → "App [ppt] 未声明 HTTP 路由面"。**声明存在本身即参与宿主解析，与特性位
> 无关**（SDK 类型文档的"按需开启"语义仅指按钮渲染，不约束 artifactHost
> 解析）。已移除 ppt 声明（title 仅为装饰性定制）+ 禁声明守卫（同 video
> 模式），analytics 成为唯一声明者。video/design 配对测试注释同步修正。

#### Task 5: 发布与版本治理——publish/ 落盘纪律 + changesets  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] `git status` 不再出现 publish/ 条目（4 包 publish/package.json 全部
      `git rm --cached`，`.gitignore` 追加 `publish/`，git ls-files 零残留）
- [x] changesets 流程演练：config 独立（**independent**，已拍板——不配
      linked/fixed 数组）、`changeset status` 空态/含 changeset 态均正常解析
- [x] README「常用操作」更新发版说明（changeset 前置步骤 + tag 管道零改动）

> 实跑备注：本机 `pnpm add` 因 store 校验报 ERR_PNPM_UNEXPECTED_STORE，
> 改走「根 package.json 声明 + `pnpm install`」等价路径完成安装
> （@changesets/cli 2.31.1）。changeset 只管版本与 CHANGELOG，发布仍走
> `tag → release.yml → publish/` 管道（架构决策 2：管道零改动）。

### Checkpoint: Phase 2  ✅ 已达成（2026-12-17）
- [x] 全绿 + changeset 流程演练通过（status 空态/文件态解析正确）
- [x] dashboardToolbar 双向守卫就位（analytics 配对 + video 禁声明 + 危险
      子集精确圈定）
- [x] 新增守卫的 CI 耗时增量可忽略（纯测试断言，无新构建步骤）

---

### Phase 3 — 资源面、文档治理与工程基线（P2）

#### Task 6: analytics DB 驱动惰性加载  ✅ 已验证关闭（架构已满足，无需改造）

> **实跑结论（推翻任务前提，按证据关闭而非实施）**：
> 1. analytics 源码对 5 个驱动（@duckdb/node-api / mysql2 / pg /
>    @clickhouse/client / exceljs）**零静态导入**——驱动由平台
>    `@ginkgolab/datasources` 运行期 `import()` 按名解析（连接建立时才加载），
>    analytics 的 dependencies 声明仅为进 npm 安装闭包（registry 驱动的
>    用户自配数据源所需）；
> 2. 构建产物验证：dist/server.js 与 dist/install.js 中驱动引用计数为 0；
>    datasources 包顶层静态导入仅自有 chunk（常量/注册表），无驱动；
> 3. 结论：惰性加载是平台既有架构，sharp 式改造无实施对象。依赖声明保持
>    dependencies（optional 不减安装量、移除会断解析闭包）。

#### Task 7: 工程基线——根 tsconfig / ESLint / Prettier / CI 门禁  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] `tsconfig.base.json`（strict 全家桶 + allowImportingTsExtensions）+ 4 应用
      extends；`pnpm run typecheck` 全绿——并暴露 **1 处存量类型错误**：
      ppt imageGen.ts 引用 harness-core 已不存在的 `HcTool` 类型导出（tsup
      不做类型检查所以从未暴露），已按 design 的 `ReturnType<typeof zodTool>`
      惯例修复
- [x] `eslint.config.mjs`（flat config）：`ginkgo/named-client-runtime` 自定义
      规则——clientRuntime.ts 声明 `__GINKGO_PLUGIN__` 常量即报错（含完整事故
      文案）；TS 仅用 parser 不启用类型感知规则（基线轻量）；no-unused-vars
      为 warn 级存量债（52 处，`_` 前缀豁免惯例），收敛为 error 列入后续
- [x] lint 负例实验：注入双层嵌套写法 → 规则命中报错（exit 1），恢复复绿
- [x] Prettier（.prettierrc printWidth 110 + .prettierignore 排除 md/tasks/
      publish/dist——**README WIP 与生成区块不被 churn**）；`format:check` 全绿
- [x] ci.yml 插入 Lint / Format check / Typecheck 三步（前置到 build/test）
- [x] lint 存量真实问题顺手修复：video 两处残留 Next.js eslint-disable 注释
      （本仓为 IIFE 插件无 Next）、pptSpec 控制字符正则加豁免注释（文件名
      清洗刻意用法）、analytics/ppt prompt 模板串无用转义（运行时输出等价，
      prompt 快照测试全绿佐证）

> 决策偏差说明：计划的「healthCheck 扩展」与「no-restricted-imports 防
> phantom dep」按实跑修正——前者 analytics 本无 healthCheck（契约测试达成
> 同目标）；后者需要额外插件支撑，未纳入本期（unused-vars 收敛同批处理）。

#### Task 8: docsContract 模式推广——manifest 契约区块生成化  ✅ 已完成（2026-12-17）

**Acceptance criteria**：
- [x] 3 应用各有 `src/docsContract.ts`（buildManifestContractSection /
      apply 纯函数）+ `scripts/gen-docs.ts` + package.json `gen:docs`
- [x] 3 份 README 各含 manifest 契约标记区块（四项平台门值：
      engines.platform / clientAbi / clientEntry / package 全部常量派生），
      gen:docs 连跑两遍幂等（第二遍"已与常量同步"）
- [x] 各应用防漂移测试 3 例（逐字一致 / 幂等 / 缺标记对报错）全绿
- [x] **顺手再收敛一处跨应用不一致**：analytics/design 的 `package` 字段从
      install.ts 组装位内联进 manifestMeta.ts（对齐 ppt/video 规范形态，
      install.ts 简化为直接引用，产物字段零变化）——四应用 manifestMeta
      结构自此完全同构

### Checkpoint: Phase 3  ✅ 已达成（2026-12-17）
- [x] 五道门全绿：lint（0 error）/ format:check / typecheck / build / test
- [x] 测试规模：analytics 245 / design 41 / video 148 / ppt 183（共 617 例）
- [x] T6 按证据关闭（架构已满足）；T7/T8 全部落地

### Checkpoint: Complete  ✅ 全部达成（2026-12-17）
- [x] 全部 8 任务关闭（7 落地 + 1 验证关闭）；`pnpm build && pnpm test` 全绿
- [x] README 踩坑清单的守卫化指针：各应用契约速查区块已由 docsContract 门禁
      接管数值层；经验性条目保留人写
- [ ] 回顾会：守卫上线两周内误报/漏报清单（CI 运行后跟踪）

---

## Risks and Mitigations

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| README 精简是未提交 WIP，Task 1 与其冲突 | 中 | Task 1 在精简稿上补区块，不回滚 WIP；先与作者确认精简范围 |
| clientRuntime 冒烟依赖 app-build 预设的 globalName 内部实现 | 中 | 前置调研 presets.mjs；断言失败时降级为静态文本检查并在 PR 记录 |
| install 对齐测试暴露既有漂移（字段不一致） | 低 | 属预期收益：先修复漂移再合守卫，修复单独提交可评审 |
| changesets 与 tag 发布双轨引起版本歧义 | 中 | 决策 2 锁定：changesets 不碰 publish；release.yml tag 校验不变 |
| 惰性加载改变驱动初始化时序，暴露隐式依赖 | 中 | 集中单点工厂；对 duckdb 原生加载失败路径补显式单测 |
| ESLint 定制规则维护成本 | 低 | 规则保持最小面（两条）；产物守卫已兜底，规则只是提前拦截 |
| Prettier 存量格式化噪音大，污染后续 diff | 低 | 格式化独立提交一次性落地；落地窗口选在 Task 7 内、逻辑改动前 |
| independent 版本制下 4 包版本发散，install 文档示例过时 | 低 | README 安装示例写版本时以 npm 实际最新为准；release.yml tag 校验已防错配 |

## 决策记录（2026-12-17 用户拍板）

| # | 决策 | 落点 |
| --- | --- | --- |
| 1 | changesets 采用 **independent**（各应用独立版本） | Task 5 |
| 2 | Task 7 纳入 **Prettier** 统一格式 | Task 7 第 4 点 |
| 3 | **docsContract 模式推广**到其余 3 应用 | 新增 Task 8 |

## Parallelization

- Phase 1 内 Task 1 / 2 / 3 相互独立，可三路并行；
- Phase 2 的 Task 4 与 Task 5 独立（不同子系统），但都建议在 Phase 1 守卫
  合入后进行（避免守卫口径返工）；
- Phase 3 的 Task 6 / 7 / 8 相互独立（Task 8 依赖 Task 1 提供样板，不依赖
  Task 6/7），可与 Phase 2 并行启动。
