import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import type { DatasourceManager } from "@ginkgolab/datasources";
import type { DashboardStore } from "../dashboardFsStore";

/**
 * analytics 领域 REST 路由组的共享件（评审 Required 2 拆分）：
 * guard 兜底语义 + 路由组依赖契约。各路由组文件按域拆分
 * （dashboardCrudRoutes / dashboardOpsRoutes / insightRoutes），
 * 由 httpRoutes.ts 组装——组装顺序即路由声明顺序，不可重排。
 */

/** 统一 500 包装（原宿主薄壳的兜底语义） */
export async function guard(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}

/** 活产物刷新实现契约（工厂 refreshArtifactImpl，与 server.refreshArtifact 同源） */
export type RefreshArtifactFn = (input: {
  artifactId: string;
}) => Promise<
  { ok: true; payload: string; stale?: string[] } | { ok: false; reason: string; error?: string }
>;

export interface AnalyticsHttpRouteDeps {
  datasources: DatasourceManager;
  refreshArtifact: RefreshArtifactFn;
  /** 看板收藏存储（Phase 1 / T1.4：单例由组合根注入，路由组不感知单例） */
  dashboardStore: DashboardStore;
}

export type { AppHttpHandler };
