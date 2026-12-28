import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import { ANALYTICS_HTTP_POLICIES } from "../executionDeclarations";
import { toSummary } from "../dashboardStore";
import type { DashboardStore } from "../dashboardFsStore";
import {
  clearRefreshStatus,
  getRefreshStatus,
  getRefreshStatusMap,
  setRefreshStatus,
} from "../dashboardRefreshState";
import { guard } from "./shared";

/**
 * 看板 CRUD 路由组（评审 Required 2 拆分）：收藏/列表/详情/更新/删除。
 *
 * T2 旁路状态生命周期（评审 Consider 1）：
 * - 列表/详情投影合并 refreshStatus（画布徽标数据源）
 * - upsert（新捕获 = 新数据）重置状态为 ok
 * - remove 清理状态条目（防孤儿无界增长）
 */
export function buildDashboardCrudRoutes(store: DashboardStore): AppHttpHandler[] {
  return [
    {
      method: "GET",
      pattern: "dashboards",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsList,
      handler: (req) =>
        guard(async () => {
          const appId = new URL(req.raw.url).searchParams.get("appId") ?? undefined;
          // T2：列表投影合并旁路刷新状态（只增字段；状态读失败静默降级为无状态）
          const statusMap = await getRefreshStatusMap();
          const dashboards = (await store.list(appId ? { appId } : undefined)).map((d) => ({
            ...d,
            refreshStatus: statusMap[d.id],
          }));
          return Response.json({ dashboards });
        }),
    },
    {
      method: "POST",
      pattern: "dashboards",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsCreate,
      handler: (req) =>
        guard(async () => {
          const body = await req.raw.json().catch(() => null);
          const verdict = await store.upsert(body);
          if (!verdict.ok) {
            return Response.json({ errors: verdict.errors }, { status: verdict.status });
          }
          // 评审 Consider 1：新捕获的数据是新鲜的——重置旁路刷新状态，
          // 避免同 origin 再收藏时沿用旧 failed/partial 徽标
          await setRefreshStatus(verdict.record.id, "ok");
          return Response.json({ dashboard: toSummary(verdict.record) }, { status: 201 });
        }),
    },
    {
      method: "GET",
      pattern: "dashboards/:id",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsGet,
      handler: (req) =>
        guard(async () => {
          const record = await store.get(req.params.id);
          if (!record) {
            return Response.json({ error: `看板不存在: ${req.params.id}` }, { status: 404 });
          }
          // T2：详情投影合并旁路刷新状态（画布徽标数据源）
          const refreshStatus = await getRefreshStatus(req.params.id);
          return Response.json({ dashboard: { ...record, refreshStatus } });
        }),
    },
    {
      method: "PUT",
      pattern: "dashboards/:id",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsUpdate,
      handler: (req) =>
        guard(async () => {
          const body = await req.raw.json().catch(() => null);
          const verdict = await store.update(req.params.id, body);
          if (!verdict.ok) {
            return Response.json({ errors: verdict.errors }, { status: verdict.status });
          }
          return Response.json({ dashboard: toSummary(verdict.record) });
        }),
    },
    {
      method: "DELETE",
      pattern: "dashboards/:id",
      policy: ANALYTICS_HTTP_POLICIES.dashboardsDelete,
      handler: (req) =>
        guard(async () => {
          const removed = await store.remove(req.params.id);
          if (!removed) {
            return Response.json({ error: `看板不存在: ${req.params.id}` }, { status: 404 });
          }
          // 评审 Consider 1：删除看板同步清理旁路状态（防孤儿无界增长）
          await clearRefreshStatus(req.params.id);
          return new Response(null, { status: 204 });
        }),
    },
  ];
}
