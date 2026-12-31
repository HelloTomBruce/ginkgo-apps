import { EXECUTION_POLICY_VERSION, type AppPermission, type ExecutionPolicy } from "@ginkgolab/app-sdk";

/**
 * 权限与执行策略声明（权限模型 v2 · strict default-deny，指南 §4.9 /
 * RFC-2 §10.2）——analytics 三面的唯一事实源：
 * - server.actionPolicies（动作网关 2 动作）
 * - httpHandlers[].policy（REST 面 15 路由，三组路由建造器共用本模块常量）
 * - server.toolPermissions（静态可枚举工具面）
 *
 * ⚠ 动态数据源工具族缺口（F3.2 待宿主消费）：getTools 还装配
 * `<sourceId>_*` 动态数据源工具（loadDataTools）与跨源映射（cross_source_link）。
 * 数据源族工具名随配置源集合动态变化，静态映射不可穷举——session 适配器
 * （@ginkgolab/datasources/session composeDatasourceTools）已按 RFC F3.2 为
 * 每工具附 descriptor.permissions = "datasources.read"，宿主 permissionGate
 * 消费 descriptor 前该族在 third-party 安装形态仍按 policy-missing 剥离
 * （dev-link 豁免不受影响）。本静态表只登记可静态枚举的沙箱/跨源工具。
 */

// ===== 执行策略常量（RFC-2 §10.2 声明样式） =====

/** Plan 档安全（read-only）+ Build 档放行：纯读投影/方法卡类 */
const PLAN_SAFE: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "read-only",
  modeScopes: ["plan", "build"],
};

/** Plan 档安全 + 数据源读取：试取数类（查询结果进入模型上下文，零落盘）。
 *  F6.5 P4：datasources.read 非写能力词汇，read-only 声明合法。 */
const PLAN_SAFE_DATASOURCE: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "read-only",
  modeScopes: ["plan", "build"],
  requiredPermissions: ["datasources.read"],
};

/** 仅 Build 档 + 看板持久化（dashboardStore 平台数据区写/删） */
const BUILD_STORAGE_MUTATING: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["app.storage"],
};

/** 仅 Build 档 + 活产物刷新（查数据源重放 + 回填 DSL 写存储） */
const BUILD_REFRESH: ExecutionPolicy = {
  policyVersion: EXECUTION_POLICY_VERSION,
  sideEffect: "mutating",
  modeScopes: ["build"],
  requiredPermissions: ["datasources.read", "app.storage"],
};

// ===== 动作 → 执行策略（server.actionPolicies，词汇镜像 ANALYTICS_ACTIONS） =====

export const ANALYTICS_ACTION_POLICIES: Record<string, ExecutionPolicy> = {
  /** 物化预览：试取数，零落盘（Plan 档确认查询定义的关键输入） */
  preview_query: PLAN_SAFE_DATASOURCE,
  /** 模板实例化：落盘新收藏 */
  create_from_template: BUILD_STORAGE_MUTATING,
};

// ===== REST 路由 → 执行策略（httpHandlers[].policy，路由建造器引用） =====
// 路由清单以 routes/*.ts 三建造器为准；新增路由必须在此登记 policy
// （缺省 = Plan 档 policy-missing 拒）。

export const ANALYTICS_HTTP_POLICIES = {
  // —— dashboardCrudRoutes ——
  dashboardsList: PLAN_SAFE,
  dashboardsCreate: BUILD_STORAGE_MUTATING,
  dashboardsGet: PLAN_SAFE,
  dashboardsUpdate: BUILD_STORAGE_MUTATING,
  dashboardsDelete: BUILD_STORAGE_MUTATING,
  // —— dashboardOpsRoutes ——
  dashboardsExport: PLAN_SAFE, // 快照批量导出：响应体返回 DSL 投影，零落盘
  dashboardsRefresh: BUILD_REFRESH,
  dashboardsSaveAsTemplate: BUILD_STORAGE_MUTATING,
  dashboardsPreviewQuery: PLAN_SAFE_DATASOURCE,
  dashboardsFromTemplate: BUILD_STORAGE_MUTATING,
  // —— insightRoutes ——
  methodology: PLAN_SAFE,
  usageReplayStats: PLAN_SAFE,
  usageComponents: PLAN_SAFE,
  recommendations: PLAN_SAFE,
  profile: PLAN_SAFE,
} satisfies Record<string, ExecutionPolicy>;

// ===== 工具 → 所需权限（server.toolPermissions，静态可枚举面） =====

export const ANALYTICS_TOOL_PERMISSIONS: Record<string, AppPermission> = {
  // use_skill（@ginkgolab/skills 能力包，getSkillsTools 无条件装配）：读取用户
  // 技能库 ~/.agents/skills 的只读面（node:fs 锚定 home，无写/无 shell）→
  // 归 workspace.read。strict default-deny 下未登记即剥离，故显式声明。
  use_skill: "workspace.read",
  // sandbox 原子工具（看板文件写入唯一通道；readonly 档写面缺席即不装配）
  read_file: "workspace.read",
  list_dir: "workspace.read",
  write_file: "workspace.write",
  edit_file: "workspace.write",
  run_command: "shell.execute",
  checkpoint: "workspace.write",
  // 注意：cross_source_link（跨源联合映射查询）**刻意不在此声明**——它是
  // 配置条件装配（crossSourcePairs 配对成立才出现在工具面），静态「声明 ⊆
  // 装配」交叉复核无法预判；与动态数据源工具族同属 F3.2 缺口（宿主消费
  // descriptor 后由适配器/配置面映射）。配对成立且未登记 → strict 剥离
  // （third-party 安装形态的已知取舍，dev-link 豁免不受影响）。
  // 动态数据源工具族（<sourceId>_*）见文件头 F3.2 缺口说明——待宿主消费
  // descriptor 后由适配器映射，静态表不可穷举。
};
