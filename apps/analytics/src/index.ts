import type { AppPackageDefinition } from "@ginkgolab/app-sdk";
import { analyticsManifest, analyticsClient } from "./manifest";

/**
 * analytics 应用静态包定义。
 *
 * 服务端能力（System Prompt plan·build(+confirm) 分发 / 数据源与跨源工具装配 / plan→execute
 * 方法卡交接）依赖运行时单例（datasources 等），不在静态导出上提供——
 * 由宿主组合根经 createAnalyticsServer(deps) 工厂装配（见 src/server/index.ts）。
 */
export const analyticsAppPackage: AppPackageDefinition = {
  manifest: analyticsManifest,
  client: analyticsClient,
  server: {
    requiresDataTools: true,
    // workspaceMount（本地文件夹挂载为工作区）的完整能力链：会话需要沙箱
    // 工作区（needsWorkspace）+ 沙箱/文件系统能力读挂载目录；bash 为文件
    // 处理类命令预留（四应用基础能力面对齐，install 通道工厂同源声明）。
    needsWorkspace: true,
    requiredCapabilities: [
      "workspace_sandbox",
      "filesystem",
      "bash",
      "sql_query",
      "chart_spec",
      "methodology",
    ],
  },
};

export default analyticsAppPackage;
export * from "./manifest";
export * from "./client";
// 服务端能力仅经 "./server" 子路径访问（宿主 API 路由/组合根）：
// 根入口被客户端组件链（appRegistry → ChatDashboard）引用，不得引入
// server 模块（其 datasources 依赖含 DuckDB 原生绑定，会打进浏览器包）。
