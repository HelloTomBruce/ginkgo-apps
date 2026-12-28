import type { AppManifest } from "@ginkgolab/app-sdk";

/**
 * 应用的纯元数据（**服务端安全**）：只含可声明数据，不 import 任何客户端组件。
 *
 * 为什么单独成文件：`manifest.ts` 里构建 `analyticsClient` 时会 import 客户端插槽
 * 组件（带 "use client"），整包 bundle 后根入口因而只能是客户端件。发布形态下
 * 服务端注册/协商需要 manifest，但不该被拖进客户端边界 —— 故提供 `./manifest` 出口。
 */
export const analyticsManifest: AppManifest = {
  id: "analytics",
  name: "智能数据分析师",
  description: "多源数据探查、指标计算、深度归因与敏捷可视化大屏",
  icon: "TrendingUp",
  version: "0.5.1",
  /**
   * 权限声明（权限模型 v2 · strict default-deny，指南 §4.9 / RFC-2 §10.2）。
   * 与 server 四声明成对（toolPermissions / actionPolicies / httpHandlers[].policy）：
   * - datasources.read：数据源查询类动作与路由（preview_query / refresh /
   *   preview-query——查询结果进入模型上下文）；动态数据源工具族（
   *   `<sourceId>_*`）的映射位见 session 适配器 descriptor（F3.2，宿主
   *   消费落地前 third-party 安装形态该族仍剥离，dev-link 豁免不受影响）；
   * - workspace.write：沙箱看板文件写入（write_file/edit_file/run_command）；
   * - app.storage：看板收藏与模板库持久化（dashboardStore，平台数据区）。
   */
  permissions: ["datasources.read", "workspace.read", "workspace.write", "shell.execute", "app.storage"],
  /** 平台版本契约（W1）：针对平台 0.3.x + 客户端 ABI 2 构建与验证（0.5 契约换形起 ABI 2） */
  clientEntry: "dist/client-runtime.global.js",
  engines: { platform: ">=0.3.0 <0.5.0" },
  clientAbi: 2,
  /**
   * 安装态自包含面声明（基座 R2）：manifest.bundledDeps 与产物实际内联面
   * 逐项相等（assertBundledDeps 构建期强制）。本应用 dependencies 全部为
   * 外部供给（契约包走运行时白名单 / 数据库与原生依赖 registry 下载进
   * 私有树），无内联 dependencies——空集。
   */
  bundledDeps: [],
  /** npm 包名（宿主据此在 plugins 目录定位包与客户端入口，ppt/video 同款内联） */
  package: "@ginkgolab/app-analytics",
  category: "数据智能",
  tags: ["BI", "数据看板", "SQL", "指标分析"],
  author: "Ginkgo Team",
};
