import type { AnalyticsArtifactServices } from "../artifactTypes";
import type { CompositionDeps } from "../types";

/**
 * 产物协议实现（AppServerContract.listArtifacts / refreshArtifact，原
 * server/index.ts 内联逻辑 Phase 1 / T1.1 迁入）：
 * - listArtifacts：看板收藏 → AppArtifactItem 投影
 * - refreshArtifact：compute-only，委托宿主刷新引擎重放取数回填 DSL
 *   （server.refreshArtifact 与 REST 面 dashboards/:id/refresh 同源）
 */
export function buildArtifactProtocol(deps: CompositionDeps) {
  const artifacts: AnalyticsArtifactServices | undefined = deps.artifacts;

  const refreshArtifactImpl = async (input: {
    artifactId: string;
  }): Promise<
    { ok: true; payload: string; stale?: string[] } | { ok: false; reason: string; error?: string }
  > => {
    if (!artifacts?.refreshDashboard) {
      return { ok: false, reason: "unsupported", error: "未注入刷新引擎" };
    }
    const record = await artifacts.dashboards.get(input.artifactId);
    if (!record) {
      return { ok: false, reason: "not-found", error: `产物不存在: ${input.artifactId}` };
    }
    const verdict = await artifacts.refreshDashboard(record, deps.datasources as unknown);
    if (!verdict.ok) {
      return { ok: false, reason: verdict.reason, error: verdict.error };
    }
    return { ok: true, payload: verdict.dsl, stale: verdict.stale };
  };

  async function listArtifacts(ctx: { appId: string }): Promise<
    Array<{
      id: string;
      name: string;
      type: string;
      updatedAt: number;
    }>
  > {
    if (!artifacts) return [];
    const summaries = await artifacts.dashboards.list({
      appId: ctx.appId,
    });
    return summaries.map((s) => ({
      id: s.id,
      name: s.title,
      type: "dashboard",
      updatedAt: s.updatedAt,
    }));
  }

  return { refreshArtifact: refreshArtifactImpl, listArtifacts };
}
