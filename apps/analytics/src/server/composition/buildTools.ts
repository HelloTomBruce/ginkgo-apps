import { tool, jsonSchema, type Tool } from "ai";
import { mergeToolSets, type ActiveSourceSummary } from "@ginkgolab/datasources";
import { toAiTools } from "@ginkgolab/datasources/adapters/ai";
import { createSandboxTools, permissionForMode } from "@ginkgolab/sandbox";
import type { AppServerContext } from "@ginkgolab/app-sdk";
import path from "node:path";
import type { CompositionDeps } from "../types";

/**
 * 数据源工具装配（原 server/index.ts 内联逻辑，Phase 1 / T1.1 迁入）：
 * 装配当前激活的数据源工具（失败源降级跳过，与原编排层行为一致），
 * 返回工具集与携带工具名的源摘要。
 */
export async function loadDataTools(
  deps: Pick<CompositionDeps, "datasources">,
  ctx: {
    enabledSources?: string[];
    warn?: (code: string, detail: string) => void;
  },
): Promise<{ tools: Record<string, Tool>; summaries: ActiveSourceSummary[] }> {
  const { datasources } = deps;
  const enabled = Array.isArray(ctx.enabledSources) ? ctx.enabledSources : undefined;
  const activeSources = datasources.resolveActive(enabled);
  const toolEntries: { id: string; tools: Promise<Record<string, Tool>> }[] = [];
  for (const s of activeSources) {
    const conf = datasources.get(s.id);
    if (!conf) continue;
    toolEntries.push({
      id: s.id,
      tools: datasources.tools(conf).then((bindings) => toAiTools(bindings, { sourceId: s.id })),
    });
  }
  const settled = await Promise.allSettled(toolEntries.map((e) => e.tools));
  const loadedTools: Record<string, Tool> = {};
  settled.forEach((r, i) => {
    if (r.status === "rejected") {
      ctx.warn?.(
        "TOOL_LOAD_FAILED",
        `${toolEntries[i].id} 工具加载失败，降级为空工具集: ${
          r.reason instanceof Error ? r.reason.message : String(r.reason)
        }`,
      );
      return;
    }
    mergeToolSets(loadedTools, r.value, toolEntries[i].id);
  });
  const summaries: ActiveSourceSummary[] = activeSources.map((s) => {
    const idx = toolEntries.findIndex((e) => e.id === s.id);
    const result = idx >= 0 ? settled[idx] : undefined;
    return result?.status === "fulfilled" ? { ...s, tools: Object.keys(result.value) } : s;
  });
  return { tools: loadedTools, summaries };
}

/**
 * 应用自治工具装配（AppServerContract.getTools）：
 * 数据源直连工具 + 跨源映射工具（配对成立时）。
 */
export function buildTools(deps: CompositionDeps) {
  return async function getTools(
    ctx: AppServerContext & { warn?: (code: string, detail: string) => void },
  ): Promise<Record<string, Tool>> {
    const { tools, summaries } = await loadDataTools(deps, ctx);
    // 基座沙箱工具面（工作台激活 M1 修订落地）：write_file/edit_file/read_file/
    // list_dir/run_command——看板文件写入的唯一通道（应用零 fs 面，权限随会话档位）。
    // 与 prompt 段（dashboardToolsSection）同源判定：有沙箱才装配才宣称；
    // readonly 档写工具缺席，纪律段指引自然失效（能力边界 = 工具集，ppt 同款）。
    const sandboxDir = ctx.workspace?.sandboxDir;
    const sandboxTools =
      sandboxDir && path.isAbsolute(sandboxDir)
        ? createSandboxTools({ sandboxDir, permission: permissionForMode(ctx.mode) })
        : {};
    if (!sandboxDir) {
      ctx.warn?.("SANDBOX_TOOLS_SKIPPED", "无沙箱工作区，未装配 write_file 等沙箱工具面");
    }
    const crossSourcePairs = deps.crossSourceRegistry.resolveCrossSourcePairs(
      summaries.map((s) => s.id),
    );
    if (crossSourcePairs.length === 0) return { ...tools, ...sandboxTools };
    const pairDesc = crossSourcePairs
      .map((p) => `${p.projectSource} ↔ ${p.repoSource}`)
      .join(", ");
    return {
      ...tools,
      ...sandboxTools,
      cross_source_link: tool({
        description: `查询项目管理侧项目与代码仓库侧仓库的关联映射（当前配对：${pairDesc}），用于跨源联合分析（迭代进度 × 代码活跃度）。仅用于查映射关系本身；项目/仓库自身的业务数据请用各源自己的工具查询。映射缺失时返回 confidence=none，此时应提示用户在 config/cross-source-map.json 补充映射，不得编造关联结果。`,
        inputSchema: jsonSchema<{ project_id: string }>({
          type: "object",
          properties: {
            project_id: {
              type: "string",
              description: "项目管理侧的项目 ID",
            },
          },
          required: ["project_id"],
        }),
        execute: async ({ project_id }) => {
          return deps.crossSourceRegistry.getCrossSourceLinks(project_id);
        },
      }),
    };
  };
}
