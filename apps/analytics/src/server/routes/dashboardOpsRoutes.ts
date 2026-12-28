import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import type { DatasourceManager } from "@ginkgolab/datasources";
import { handleCreateFromTemplate, handlePreviewQuery } from "../dashboardRoutes";
import { buildExportPayload, EXPORT_IDS_MAX } from "../dashboardExport";
import { toSummary } from "../dashboardStore";
import { setRefreshStatus } from "../dashboardRefreshState";
import { guard, type AnalyticsHttpRouteDeps, type RefreshArtifactFn } from "./shared";
import { ANALYTICS_HTTP_POLICIES } from "../executionDeclarations";

/**
 * 看板操作路由组（评审 Required 2 拆分）：活产物刷新 / 快照导出 / 模板派生 /
 * 物化预览 / 模板实例化。依赖注入经 shared.AnalyticsHttpRouteDeps
 * （datasources + refreshArtifact），与 server.refreshArtifact 同源。
 */
export function buildDashboardOpsRoutes(deps: AnalyticsHttpRouteDeps): AppHttpHandler[] {
  const { refreshArtifact } = deps;

  /** POST dashboards/:id/refresh — 活产物数据刷新（原宿主路由逐字迁移） */
  async function refreshDashboardRoute(
    id: string,
    refreshArtifactImpl: RefreshArtifactFn,
  ): Promise<Response> {
    const record = await deps.dashboardStore.get(id);
    if (!record) {
      return Response.json({ error: `看板不存在: ${id}` }, { status: 404 });
    }
    const verdict = await refreshArtifactImpl({ artifactId: id });
    if (!verdict.ok) {
      if (verdict.reason === "not-found") {
        return Response.json({ error: verdict.error }, { status: 404 });
      }
      if (verdict.reason === "readonly" || verdict.reason === "unsupported") {
        return Response.json({ error: verdict.error ?? "产物不支持刷新" }, { status: 400 });
      }
      if (verdict.reason === "source-unavailable" || verdict.reason === "replay-failed") {
        // T2 刷新失败留痕：旁路状态落盘——此前整体失败完全无痕，看板看起来依旧新鲜
        // （readonly/unsupported/500 是请求层失败，不动数据状态）
        await setRefreshStatus(id, "failed");
        return Response.json({ error: verdict.error, refreshStatus: "failed" }, { status: 502 });
      }
      return Response.json({ error: verdict.error }, { status: 500 });
    }
    const stale = verdict.stale ?? [];
    const refreshStatus: "ok" | "partial" = stale.length === 0 ? "ok" : "partial";
    const updated = await deps.dashboardStore.update(id, {
      dsl: verdict.payload,
      // 部分组件 stale 时保留旧 dataUpdatedAt（过期徽标按 stale 精确到组件）
      ...(stale.length === 0 ? { dataUpdatedAt: Date.now() } : {}),
    });
    if (!updated.ok) {
      return Response.json({ errors: updated.errors }, { status: updated.status });
    }
    await setRefreshStatus(id, refreshStatus);
    return Response.json({
      dashboard: { ...toSummary(updated.record), refreshStatus },
      stale,
      refreshStatus,
    });
  }

  return [
    {
      method: "POST",
      pattern: "dashboards/export",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsExport,
      handler: (req) =>
        guard(async () => {
          // T6 供给面（契约草案 v1，待 ppt 评审对齐）：看板快照批量导出——
          // DSL 权威附带 + 每组件物化行截断（不内联全量行），缺失 id 归入
          // missing；POST 形态避免与 dashboards/:id 路由捕获歧义
          const body = (await req.raw.json().catch(() => null)) as { ids?: unknown } | null;
          const ids = Array.isArray(body?.ids)
            ? (body.ids as unknown[]).filter((v): v is string => typeof v === "string" && v.length > 0)
            : [];
          if (ids.length === 0) {
            return Response.json({ error: "ids 必须为非空字符串数组" }, { status: 400 });
          }
          const unique = [...new Set(ids)].slice(0, EXPORT_IDS_MAX);
          const records = (await Promise.all(unique.map((id) => deps.dashboardStore.get(id)))).filter(
            (r): r is NonNullable<Awaited<ReturnType<typeof deps.dashboardStore.get>>> => Boolean(r),
          );
          return Response.json(buildExportPayload(records, unique));
        }),
    },
    {
      method: "POST",
      pattern: "dashboards/:id/refresh",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsRefresh,
      handler: (req) => guard(() => refreshDashboardRoute(req.params.id, refreshArtifact)),
    },
    {
      method: "POST",
      pattern: "dashboards/:id/save-as-template",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsSaveAsTemplate,
      handler: (req) =>
        guard(async () => {
          const id = req.params.id;
          const record = await deps.dashboardStore.get(id);
          if (!record) {
            return Response.json({ error: `看板不存在: ${id}` }, { status: 404 });
          }
          const body = (await req.raw.json().catch(() => ({}))) as {
            abstractPrompt?: string;
          };
          const abstractPrompt =
            typeof body.abstractPrompt === "string" && body.abstractPrompt.trim().length > 0
              ? body.abstractPrompt.trim()
              : (record.prompt ?? record.title);
          const verdict = await deps.dashboardStore.update(id, {
            kind: "template",
            templateMeta: { abstractPrompt },
          });
          if (!verdict.ok) {
            return Response.json({ errors: verdict.errors }, { status: verdict.status });
          }
          return Response.json({ dashboard: toSummary(verdict.record) });
        }),
    },
    {
      method: "POST",
      pattern: "dashboards/preview-query",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsPreviewQuery,
      handler: (req) => guard(() => handlePreviewQuery(req.raw, { datasources: deps.datasources })),
    },
    {
      method: "POST",
      pattern: "dashboards/from-template",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsFromTemplate,
      handler: (req) =>
        guard(() =>
          handleCreateFromTemplate(req.raw, {
            datasources: deps.datasources,
            dashboardStore: deps.dashboardStore,
          }),
        ),
    },
  ];
}

// DatasourceManager 仅作 deps 类型引用（预览/模板化透传给编排层）
export type { DatasourceManager };
