import { EXECUTION_POLICY_VERSION, type AppPermission, type ExecutionPolicy } from "@ginkgolab/app-sdk";

/**
 * 权限与执行策略声明（权限模型 v2 · strict default-deny，指南 §4.9 /
 * RFC-2 §10.2 声明样式）——本应用四声明中工具面/动作面的**唯一事实源**：
 * - install.ts（npm 安装形态）与 index.ts（静态/源码形态）共用本模块，
 *   杜绝两形态漂移；
 * - 与 manifestMeta.ts 的 manifest.permissions 成对维护：本文件出现的
 *   权限必须 ⊆ manifest.permissions；
 * - 工具名以 server/index.ts getPptTools 实际返回键为准（含 readonly 档
 *   独有的 request_build_permission 与 full 档独有的写面工具）；
 *   未登记 = strict default-deny 丢弃（policy-missing）。
 */

// ===== 执行策略常量（RFC-2 §10.2：字面段先于动作表） =====
// policyVersion 一律引用平台常量 EXECUTION_POLICY_VERSION（硬编码数字会在
// 平台代际演进时静默失配为 policy-invalid）。

/** Plan 档安全（read-only）+ Build 档放行：纯读查询/校验动作用。
 *  read-only 声明不得携带写能力 requiredPermissions（F6.5 P4 词汇层验证），
 *  本应用读动作零权限要求 → 缺省。 */
const PLAN_SAFE: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "read-only",
  modeScopes: ["plan", "build"],
};

/** 仅 Build 档 + 会话沙箱写：deck/品牌风格写删、页级重生成起停 */
const BUILD_WORKSPACE_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["workspace.write"],
};

/** 仅 Build 档 + 应用数据区写：模板库落盘/删除（pptDataRoot，非会话沙箱） */
const BUILD_STORAGE_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["app.storage"],
};

// ===== 工具 → 所需权限（server.toolPermissions） =====
// 与 getPptTools 装配面按档位裁剪互补：声明是**全集**（readonly 档写面工具
// 根本不装配，声明留在原地无害）；宿主按本表过滤，未登记即剥离。

export const PPT_TOOL_PERMISSIONS: Record<string, AppPermission> = {
  // use_skill（@ginkgolab/skills 能力包，getSkillsTools 无条件装配）：读取用户
  // 技能库 ~/.agents/skills 的只读面（node:fs 锚定 home，无写/无 shell）→
  // 归 workspace.read。strict default-deny 下未登记即剥离，故显式声明。
  use_skill: "workspace.read",
  // sandbox 只读原子工具（readonly/full 双档装配）
  read_file: "workspace.read",
  list_dir: "workspace.read",
  // 注意：readonly 档专属的 request_build_permission **不在此声明**——conformance
  // 以 full 档装配面为基准做「声明 ⊆ 装配」交叉复核，声明只读档专属工具即报
  // 「声明了装配不出来」；strict 下该工具在 plan 档会被剥离，plan 档提权走宿主
  // 模式切换 UI（平台主路径），不依赖模型侧工具。
  // sandbox 写面原子工具（仅 full 档装配）
  write_file: "workspace.write",
  edit_file: "workspace.write",
  checkpoint: "workspace.write",
  run_command: "shell.execute",
  // 模板库工具（锚定 pptDataRoot/ppt-templates：写侧落应用数据区 → app.storage；
  // 读侧无 storage 读桶词汇（AppPermission 无 storage.read）→ 归 workspace.read。
  // 已知取舍：plan 档仅持 workspace.read 的会话可枚举应用级模板库（只读枚举、
  // 路径锚定无逃逸面）——词汇表扩充 storage 读桶前维持此映射，勿当 bug 修。
  get_template: "workspace.read",
  save_template: "app.storage",
  // 流程与校验工具（只读、确定性）
  deck_status: "workspace.read",
  validate_deck: "workspace.read",
  // full 档交付写面
  compile_deck: "workspace.write",
  generate_image: "workspace.write",
  // diagram 能力包（@ginkgolab/diagram；import 可经 python3 增强导入）
  diagram_list_types: "workspace.read",
  diagram_get_spec: "workspace.read",
  diagram_check: "workspace.read",
  diagram_import: "shell.execute",
  diagram_export: "workspace.write",
};

// ===== 动作 → 执行策略（server.actionPolicies，词汇镜像 PPT_ACTIONS） =====
// 未登记动作：Plan 档 policy-missing 拒（fail-closed）、Build 档按 grants 判定。

export const PPT_ACTION_POLICIES: Record<string, ExecutionPolicy> = {
  // 纯读：Plan/Build 双档放行
  deck_status: PLAN_SAFE,
  "brand-style-list": PLAN_SAFE,
  "deck-template-list": PLAN_SAFE,
  usage_stats: PLAN_SAFE,
  page_regen_verify: PLAN_SAFE,
  // 会话沙箱写/删：仅 Build（写能力词汇见 requiredPermissions）
  "brand-style-save": BUILD_WORKSPACE_MUTATING,
  "brand-style-delete": BUILD_WORKSPACE_MUTATING,
  page_regen_start: BUILD_WORKSPACE_MUTATING,
  page_regen_cancel: BUILD_WORKSPACE_MUTATING,
  // 模板库（应用数据区）写/删：仅 Build
  "deck-template-designed-save": BUILD_STORAGE_MUTATING,
  "deck-template-delete": BUILD_STORAGE_MUTATING,
};
