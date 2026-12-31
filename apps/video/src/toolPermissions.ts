import { EXECUTION_POLICY_VERSION, type AppPermission, type ExecutionPolicy } from "@ginkgolab/app-sdk";

/**
 * video 工具 → 所需权限的单一事实来源（权限模型 v2 · strict default-deny）。
 * index.ts（静态定义）与 install.ts（npm 安装定义）共用本映射，防止两处漂移。
 *
 * 词汇表约束：AppPermission 无「只读查询」桶——video_render_status /
 * video_timeline 这类只读命令也须归入某个域才能通过 default deny 门禁；
 * 沙箱/CLI 类操作统一归 workspace（文件域）与 shell（命令域）。
 */
export const videoToolPermissions: Record<string, AppPermission> = {
  // use_skill（@ginkgolab/skills 能力包，getSkillsTools 无条件装配）：读取用户
  // 技能库 ~/.agents/skills 的只读面（node:fs 锚定 home，无写/无 shell）→
  // 归 workspace.read。strict default-deny 下未登记即剥离，故显式声明。
  use_skill: "workspace.read",
  // 注意：readonly 档专属的 request_build_permission **不在此声明**——conformance
  // 以 full 档装配面为基准做「声明 ⊆ 装配」交叉复核，声明只读档专属工具即报
  // 「声明了装配不出来」；strict 下该工具在 plan 档会被剥离，plan 档提权走宿主
  // 模式切换 UI（平台主路径），不依赖模型侧工具。
  read_file: "workspace.write",
  list_dir: "workspace.write",
  write_file: "workspace.write",
  edit_file: "workspace.write",
  run_command: "shell.execute",
  checkpoint: "workspace.write",
  video_register_project: "workspace.write",
  video_check: "workspace.read",
  video_timeline: "workspace.read",
  video_render_status: "workspace.read",
  // video_stage 纯 fs 只读推导（deriveVideoStage 无任何写操作），与三个只读
  // 兄弟工具同桶——default deny 下只读工具需要显式 workspace.read 放行
  video_stage: "workspace.read",
  video_snapshot: "shell.execute",
  video_snapshot_strip: "shell.execute",
  video_render: "shell.execute",
  video_preview_link: "shell.execute",
};

// ===== 动作 → 执行策略（server.actionPolicies，TASK-117 补声明） =====
// 未登记动作：Plan 档 policy-missing 拒（fail-closed）、Build 档按 grants 判定。
// policyVersion 引用平台常量（硬编码数字会在代际演进时静默失配 policy-invalid）。

/** Plan 档安全（read-only）+ Build 档放行：纯读查询/状态投影动作用 */
const PLAN_SAFE: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "read-only",
  modeScopes: ["plan", "build"],
};

/** 仅 Build 档 + 会话沙箱写：变量写回（含自动 re-snapshot 连带写面） */
const BUILD_WORKSPACE_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["workspace.write"],
};

/** 仅 Build 档 + 预览服务生命周期：spawn/停止本地预览 CLI（shell 域） */
const BUILD_SHELL_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["shell.execute"],
};

export const VIDEO_ACTION_POLICIES: Record<string, ExecutionPolicy> = {
  // 纯读：Plan/Build 双档放行
  video_render_failure: PLAN_SAFE,
  video_timeline: PLAN_SAFE,
  video_list_projects: PLAN_SAFE,
  video_list_renders: PLAN_SAFE,
  video_list_snapshots: PLAN_SAFE,
  video_check: PLAN_SAFE,
  video_render_status: PLAN_SAFE,
  video_list_variables: PLAN_SAFE,
  // 预览服务生命周期（spawn/停止本地 CLI）：仅 Build
  video_preview_link: BUILD_SHELL_MUTATING,
  video_preview_stop: BUILD_SHELL_MUTATING,
  // 变量写回（写工程文件 + 自动 re-snapshot）：仅 Build
  video_save_variables: BUILD_WORKSPACE_MUTATING,
};
