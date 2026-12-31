import { EXECUTION_POLICY_VERSION, type AppPermission, type ExecutionPolicy } from "@ginkgolab/app-sdk";

/**
 * 权限与执行策略声明（权限模型 v2 · strict default-deny，指南 §4.9）——
 * design 应用四声明中工具面/动作面的唯一事实源（install/index 共用）。
 * 工具名以 server/tools.ts createDesignTools 实际返回键为准；未登记 =
 * strict default-deny 丢弃（policy-missing）。readonly 档专属的
 * request_build_permission 刻意不声明（conformance 以 full 档装配面交叉
 * 复核；plan 档提权走宿主模式切换 UI，见 video/toolPermissions.ts 同款注释）。
 */

// ===== 执行策略常量（RFC-2 §10.2 声明样式：字面段先于动作表） =====

/** Plan 档安全（read-only）+ Build 档放行：纯读查询/状态投影动作用 */
const PLAN_SAFE: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "read-only",
  modeScopes: ["plan", "build"],
};

/** 仅 Build 档 + 预览服务生命周期：spawn/停止本地 CLI 服务（shell 域） */
const BUILD_SHELL_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["shell.execute"],
};

export const DESIGN_TOOL_PERMISSIONS: Record<string, AppPermission> = {
  // use_skill（@ginkgolab/skills 能力包，getSkillsTools 无条件装配）：读取用户
  // 技能库 ~/.agents/skills 的只读面（node:fs 锚定 home，无写/无 shell）→
  // 归 workspace.read。strict default-deny 下未登记即剥离，故显式声明。
  use_skill: "workspace.read",
  // sandbox 只读原子工具（readonly/full 双档装配）
  read_file: "workspace.read",
  list_dir: "workspace.read",
  // sandbox 写面原子工具（仅 full 档装配）
  write_file: "workspace.write",
  edit_file: "workspace.write",
  checkpoint: "workspace.write",
  run_command: "shell.execute",
  // 画板域专属工具
  design_canvas_init: "workspace.write",
  design_canvas_check: "workspace.read",
  design_canvas_serve: "shell.execute",
  design_canvas_stop: "shell.execute",
  // 设计系统域专属工具
  design_system_init: "workspace.write",
  design_system_check: "workspace.read",
  design_system_serve: "shell.execute",
  design_system_stop: "shell.execute",
  design_system_audit: "workspace.read",
};

// ===== 动作 → 执行策略（server.actionPolicies） =====

export const DESIGN_ACTION_POLICIES: Record<string, ExecutionPolicy> = {
  // 纯读：Plan/Build 双档放行
  status: PLAN_SAFE,
  artifacts: PLAN_SAFE,
  audit: PLAN_SAFE,
  token_diff: PLAN_SAFE,
  // 预览服务生命周期（spawn/停止本地 CLI）：仅 Build
  serve: BUILD_SHELL_MUTATING,
  stop: BUILD_SHELL_MUTATING,
  serve_system: BUILD_SHELL_MUTATING,
  stop_system: BUILD_SHELL_MUTATING,
};
