import { defineApp, type AppPackageDefinition } from "@ginkgolab/app-sdk";
import { designManifest } from "./manifestMeta";
import { designClientData } from "./clientContract";
import { buildDesignPrompt } from "./prompt";
import { getSkillsCatalogSection, getSkillsTools } from "./server/skills";
import { getDesignTools, dispatchDesignAction, checkDesignHealth, DesignService } from "./server";
import { DESIGN_TOOL_PERMISSIONS, DESIGN_ACTION_POLICIES } from "./server/executionDeclarations";

/**
 * npm 安装入口（发布形态根出口 "." → dist/install.js）。
 *
 * 安装链路：应用中心 / `config/apps.json` 声明（package 指向本包）
 * → 宿主 bootstrap 经 plugins 目录 `resolve(裸包名)` 加载本默认导出
 * → `appRegistry.register` 注册（CLI 种子预装同走本入口，Phase 4）。
 *
 * 与 workspace 完整定义（src/index.ts）的关键差异（app-ppt 同款）：
 * - **工具装配随定义自带**（getTools/dispatchAction/healthCheck，复用 ./server
 *   既有装配，零实现分叉）——安装形态没有宿主 runtimeServers 分支，静态契约
 *   即运行时全量（本入口仅服务端加载，无客户端 bundle 边界约束）；
 * - **listArtifacts 随定义自带**：产物枚举此前由宿主组合根打补丁
 *   （runtimeServers 收回 DesignService.listArtifacts），安装形态收归包内
 *   （单一应用模型迁移 Phase 1，docs/single-app-model-plan.md §5.3）；
 * - **客户端插槽经 clientEntry IIFE 升级**：manifest.clientEntry 指向
 *   dist/client-runtime.global.js（WorkspaceComponent，react 走宿主运行时
 *   shim），纯数据契约与运行期导出由宿主 clientRuntimeMerge 合并。
 */
export const designInstallPackage: AppPackageDefinition = defineApp({
  /** manifest 单一事实源在 manifestMeta（package/clientEntry 内联，ppt/video 同款） */
  manifest: designManifest,
  client: designClientData,
  server: {
    buildSystemPrompt: (ctx) => buildDesignPrompt(ctx) + getSkillsCatalogSection(),
    getTools: (ctx) => ({ ...getDesignTools(ctx), ...getSkillsTools() }),
    // 权限模型 v2 四声明（②③）：与 manifest.permissions 成对，strict 下
    // 未登记即剥离/拒（唯一事实源 ./server/executionDeclarations）
    toolPermissions: DESIGN_TOOL_PERMISSIONS,
    actionPolicies: DESIGN_ACTION_POLICIES,
    dispatchAction: dispatchDesignAction,
    // 外部 CLI 依赖由应用自治探测（宿主不持有「能力→命令」映射）
    healthCheck: checkDesignHealth,
    // 沙箱产物（.dc.html / canvas.json / 设计系统）枚举为平台 AppArtifactItem 投影
    listArtifacts: (ctx) => DesignService.listArtifacts(ctx.sandboxDir),
    needsWorkspace: true,
    requiresDataTools: false,
    requiredCapabilities: [
      "workspace_sandbox",
      "filesystem",
      "bash",
      "claude_design",
      "claude_design_system",
    ],
  },
});

export default designInstallPackage;
export * from "./manifestMeta";
