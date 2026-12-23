import { handlePreviewQuery, handleCreateFromTemplate } from "../dashboardRoutes";
import { ANALYTICS_ACTIONS, isAnalyticsAction } from "../actions";
import type { CompositionDeps } from "../types";

/** 动作网关的 Response → plain object 适配（handler 的 JSON 语义原样透传） */
async function unwrapActionResponse(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return { ok: res.ok };
  }
}

/**
 * 应用自治动作分发网关（AppServerContract.dispatchAction，RPC 通道；原
 * server/index.ts 内联逻辑 Phase 1 / T1.1 迁入）：
 * 复用 dashboardRoutes 厚路由编排实现——preview-query / from-template 的
 * 编排逻辑只有一份，REST 命名空间（/api/dashboards/*）与本动作网关是同一
 * 能力的两条传输通道。动作网关契约要求可 JSON 序列化的 plain object 返回，
 * 故对 handler 的 Response 做解包适配（错误语义进 payload.error，不抛宿主 500）。
 */
export function buildActionGateway(deps: CompositionDeps) {
  return async function dispatchAction(
    action: string,
    payload: Record<string, unknown>,
  ): Promise<unknown> {
    const request = new Request("http://analytics.local/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    });
    if (!isAnalyticsAction(action)) {
      throw new Error(`Unknown analytics action: ${action}（合法动作见 server/actions.ts）`);
    }
    switch (action) {
      case ANALYTICS_ACTIONS.previewQuery:
        return unwrapActionResponse(await handlePreviewQuery(request, { datasources: deps.datasources }));
      case ANALYTICS_ACTIONS.createFromTemplate:
        return unwrapActionResponse(
          await handleCreateFromTemplate(request, {
            datasources: deps.datasources,
            dashboardStore: deps.dashboardStore,
          }),
        );
    }
  };
}
