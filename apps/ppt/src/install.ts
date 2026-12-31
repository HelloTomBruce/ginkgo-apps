import { defineApp, type AppPackageDefinition } from "@ginkgolab/app-sdk";
import { pptManifest } from "./manifestMeta";
import { pptClientData } from "./clientContract";
import { pptDeliverable } from "./deliverable";
import { buildPptSystemPrompt } from "./prompt";
import { getPptTools, dispatchPptAction, checkPptHealth } from "./server";
import { PPT_TOOL_PERMISSIONS, PPT_ACTION_POLICIES } from "./server/executionDeclarations";
import { listArtifacts, refreshArtifact } from "./server/artifactProtocol";
import { registerSessionWorkspace, dropSessionWorkspace } from "./server/sessionWorkspaces";
import { getSkillsCatalogSection, getSkillsTools } from "./server/skills";

/**
 * npm 安装入口（发布形态根出口 "." → dist/install.js）。
 *
 * 安装链路：应用中心 / `config/apps.json` 声明（非 builtin，package 指向本包）
 * → 宿主 bootstrap 经 plugins 目录 `resolve(裸包名)` 加载本默认导出
 * → `appRegistry.register` 注册为第三方应用。
 *
 * 与内置定义（src/index.ts）的关键差异：
 * - **工具装配随定义自带**（getTools/dispatchAction）——第三方应用没有宿主
 *   runtimeServers 分支，静态契约即运行时全量（本入口仅服务端加载，无
 *   客户端 bundle 边界约束）；
 * - **客户端契约双通道交付**：`client` 保持服务端安全纯数据（供 `GET /api/apps`
 *   序列化投影），`manifest.clientEntry` 指向 `dist/client-runtime.global.js`
 *   IIFE 包，浏览器运行期动态加载并取回 `PptWorkspace`、`pptLibrary` 等插槽与组件库；
 *   若脚本尚未就绪或加载失败，则由宿主通用文件产物工作台（`FilesWorkbenchPanel`）兜底。
 */
export const pptInstallPackage: AppPackageDefinition = defineApp({
  manifest: pptManifest,
  client: {
    ...pptClientData,
    // 声明 files 视图工作台支持（由 clientEntry 的 PptWorkspace 接管或宿主 FilesWorkbenchPanel 兜底）
    hasWorkspace: true,
  },
  server: {
    // 会话工作区登记（产物协议 P1）：refreshArtifact 无工作区上下文入参，
    // 沙箱位置在每次携带 ctx 的回调时登记（getTools/buildSystemPrompt 同源）
    buildSystemPrompt: (ctx) => {
      registerSessionWorkspace(ctx.sessionId, ctx.workspace?.sandboxDir ?? "");
      return buildPptSystemPrompt(ctx) + getSkillsCatalogSection();
    },
    getTools: (ctx) => {
      registerSessionWorkspace(ctx.sessionId, ctx.workspace?.sandboxDir ?? "");
      return { ...getPptTools(ctx), ...getSkillsTools() };
    },
    // 权限模型 v2 四声明（②③）：工具/动作 → 权限与执行策略，唯一事实源
    // 在 ./server/executionDeclarations（与 manifest.permissions 成对，
    // strict default-deny 下未登记即剥离/拒）。
    toolPermissions: PPT_TOOL_PERMISSIONS,
    actionPolicies: PPT_ACTION_POLICIES,
    dispatchAction: dispatchPptAction,
    // 产物协议（AppArtifactItem 投影 + compute-only 刷新，deck = spec 真源）
    listArtifacts,
    refreshArtifact,
    // 会话结束：清理工作区注册表（防长驻进程 Map 无界增长）
    onSessionEnd: async (sessionId) => dropSessionWorkspace(sessionId),
    // diagram 能力就绪度由应用自治探测（python3 / sharp / 资产完整性）
    healthCheck: checkPptHealth,
    deliverable: pptDeliverable,
    needsWorkspace: true,
    requiresDataTools: false,
    requiredCapabilities: ["workspace_sandbox", "filesystem", "bash", "diagram"],
  },
});

export default pptInstallPackage;
export * from "./manifestMeta";
export * from "./deliverable";
