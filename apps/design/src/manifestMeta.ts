import type { AppManifest } from "@ginkgolab/app-sdk";

/**
 * 应用的纯元数据（**服务端安全**）：只含可声明数据，不 import 任何客户端组件。
 * 见 analytics 同名文件的说明；发布形态下服务端经 `./manifest` 出口读取。
 */
export const designManifest: AppManifest = {
  id: "design",
  name: "体验设计工坊",
  description: "交互式画板视觉设计、Design System Token 规范管理与前端合规代码审查",
  icon: "Palette",
  version: "0.5.2",
  /**
   * 权限声明（权限模型 v2 · strict default-deny，指南 §4.9 / RFC-2 §10.2）。
   * 与 server 四声明成对（toolPermissions/actionPolicies；本应用无
   * httpHandlers）——所需权限 ⊆ 本清单：
   * - workspace.read：只读工具（design_canvas_check / design_system_audit /
   *   sandbox read_file/list_dir）与只读动作（status/artifacts/audit/token_diff）；
   * - workspace.write：画板/设计系统产物落盘（design_canvas_init /
   *   design_system_init / sandbox 写面）；
   * - shell.execute：claude-design CLI 桥（预览服务 spawn/停止）。
   * 无 app.storage（产物全部落在会话沙箱）；无 network.outbound（CLI 本地执行）。
   */
  permissions: ["workspace.read", "workspace.write", "shell.execute"],
  /** 平台版本契约（W1）：针对平台 0.3.x + 客户端 ABI 1 构建与验证 */
  clientEntry: "dist/client-runtime.global.js",
  engines: { platform: ">=0.3.0 <0.5.0" },
  clientAbi: 2,
  /**
   * 安装态自包含面声明（基座 R2）：manifest.bundledDeps 与产物实际内联面
   * 逐项相等（assertBundledDeps 构建期强制）。本应用 dependencies 全部为
   * 外部供给（契约包走运行时白名单 / 数据库与原生依赖 registry 下载进
   * 私有树），无内联 dependencies——空集。
   */
  bundledDeps: ["@ginkgolab/skills"], // use_skill 工具内联（server 面，node:fs 读取 ~/.agents/skills）
  /** npm 包名（宿主据此在 plugins 目录定位包与客户端入口，ppt/video 同款内联） */
  package: "@ginkgolab/app-design",
  category: "设计与创意",
  tags: ["UI/UX", "画板", "设计系统", "Tokens", "原型"],
  author: "Ginkgo Team",
};
