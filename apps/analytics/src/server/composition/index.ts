import { CertifiedQueryStore } from "@ginkgolab/datasources";
import {
  builtinMethodCards,
  createMethodLibrary,
  renderMethodIndex,
  type MethodLibrary,
} from "../../methodology";
import type { AnalyticsServerDeps, CompositionDeps } from "../types";
import { resolveAnalyticsStorageDirs } from "../storage";
import { getDefaultCrossSourceRegistry } from "../crossSource";
import { buildAnalyticsHttpHandlers } from "../httpRoutes";
import { dashboardStore } from "../dashboardStore";
import { analyticsDeliverable } from "../deliverable";
import { analyticsNoApiKeyMessage, buildAnalyticsSummaryPrompt } from "../deliverable";
import { buildTools } from "./buildTools";
import type { AppServerContext } from "@ginkgolab/app-sdk";
import { getSkillsCatalogSection, getSkillsTools } from "../skills";
import { ANALYTICS_ACTION_POLICIES, ANALYTICS_TOOL_PERMISSIONS } from "../executionDeclarations";
import { buildSystemPrompt } from "./buildSystemPrompt";
import { buildTaskHooks } from "./buildTaskHooks";
import { buildArtifactProtocol } from "./buildArtifactProtocol";
import { buildActionGateway } from "./buildActionGateway";

export { analyticsDeliverable };

/**
 * analytics 应用服务端组合根（唯一装配点）：宿主注入运行时依赖，由各
 * build* 模块装配出完整 server 契约。prompt plan·build(+confirm) 分发 /
 * 数据源工具与跨源工具装配 / 确认轮方法卡交接 / 看板产物协议全部在应用包内
 * 自治完成，编排层（@ginkgolab/llm）零 analytics 感知。
 *
 * 职责边界（Phase 1 / T1.1）：本文件只做装配，逻辑在各 build* 模块——
 * 新增 server 能力时新建 build* 模块并在此登记一行，不再膨胀本文件。
 */
export function createAnalyticsServer(deps: AnalyticsServerDeps) {
  const methodLibrary: MethodLibrary =
    deps.methodology ?? createMethodLibrary({ builtin: builtinMethodCards }).library;
  const composition: CompositionDeps = {
    datasources: deps.datasources,
    methodLibrary,
    methodIndexText: renderMethodIndex(methodLibrary.cards),
    certifiedStore:
      deps.certifiedStore ??
      new CertifiedQueryStore({
        configPath: resolveAnalyticsStorageDirs().certifiedQueriesPath,
      }),
    crossSourceRegistry: deps.crossSourceRegistry ?? getDefaultCrossSourceRegistry(),
    dashboardStore,
    artifacts: deps.artifacts,
  };
  const artifactProtocol = buildArtifactProtocol(composition);

  return {
    requiresDataTools: true as const,
    // workspaceMount 配套：会话需要沙箱工作区（与 dev 静态契约同源，
    // install 通道经本工厂产出 server 契约——installContract 守卫锁 parity）。
    needsWorkspace: true as const,
    // 能力声明与 dev 静态契约（src/index.ts）保持同源——install 通道经本工厂
    // 产出 server 契约，缺漏会造成两通道能力面漂移（installContract 守卫）。
    requiredCapabilities: [
      "workspace_sandbox",
      "filesystem",
      "bash",
      "sql_query",
      "chart_spec",
      "methodology",
    ],

    /** 无 API Key 降级流文案（宿主 analyze 入口经默认应用 server 契约读取） */
    noApiKeyMessage: analyticsNoApiKeyMessage,
    /** 会话摘要提示词（保留指标/表名/已确认方案等分析要素） */
    summaryPromptBuilder: buildAnalyticsSummaryPrompt,

    /**
     * 领域 REST 面（AppHttpHandler 接缝，Phase 5）：宿主 catch-all
     * （/api/apps/analytics/[...path]）门禁 + 路由匹配后分发；
     * 编排实现见 ./httpRoutes。
     */
    httpHandlers: buildAnalyticsHttpHandlers({
      datasources: composition.datasources,
      refreshArtifact: artifactProtocol.refreshArtifact,
      dashboardStore,
    }),

    /** 应用自治工具装配：数据源直连工具 + 跨源映射工具 + 技能取用（use_skill） */
    getTools: async (ctx: AppServerContext) => {
      const tools = await buildTools(composition)(ctx);
      return { ...tools, ...getSkillsTools() };
    },

    /**
     * 权限模型 v2 四声明（②③）：静态可枚举工具面 + 动作策略（唯一事实源
     * ../executionDeclarations）。动态数据源工具族（<sourceId>_*）走
     * session 适配器 descriptor（F3.2）——宿主消费前 third-party 形态仍剥离。
     */
    toolPermissions: ANALYTICS_TOOL_PERMISSIONS,
    actionPolicies: ANALYTICS_ACTION_POLICIES,

    /** 应用自治 System Prompt：plan / build(+confirm) 分发 + 各注入面组装 */
    buildSystemPrompt: async (ctx: AppServerContext) =>
      (await buildSystemPrompt(composition)(ctx)) + getSkillsCatalogSection(),

    /** 任务收尾钩子：plan 提取 pendingPlan + 组件使用遥测 */
    onTaskFinish: buildTaskHooks(),

    /** 产物列表（平台产物协议）：看板收藏 → AppArtifactItem 投影 */
    listArtifacts: artifactProtocol.listArtifacts,

    /** 活产物刷新（平台产物协议，compute-only）：委托宿主刷新引擎重放取数回填 DSL */
    refreshArtifact: artifactProtocol.refreshArtifact,

    /** 应用自治动作分发网关（RPC 通道，AppServerContract.dispatchAction） */
    dispatchAction: buildActionGateway(composition),
  };
}

export type AnalyticsServer = ReturnType<typeof createAnalyticsServer>;
