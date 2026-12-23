import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import type { AnalyticsHttpRouteDeps } from "./routes/shared";
import { buildDashboardCrudRoutes } from "./routes/dashboardCrudRoutes";
import { buildDashboardOpsRoutes } from "./routes/dashboardOpsRoutes";
import { buildInsightRoutes } from "./routes/insightRoutes";

/**
 * analytics 领域 REST 面（单一应用模型迁移 Phase 5，§3.3/§4.2）：
 * 看板（收藏 CRUD / 物化预览 / 模板 / 活产物刷新 / 快照导出）与方法卡查看 /
 * 遥测投影入口，以 AppHttpHandler 接缝随应用定义交付——宿主 catch-all
 * （/api/apps/analytics/[...path]）做门禁与路由匹配后分发，
 * 宿主侧不再持有任何 analytics 业务 API 路由。
 *
 * 编排逻辑 = 原 /api/dashboards/** 厚路由实现逐字迁移（一份逻辑两条传输
 * 通道的历史在 Phase 2 dispatchAction 已收敛，本面是唯一 REST 载体）。
 *
 * 结构（评审 Required 2 拆分）：本文件仅做**组装**——按域拆分的路由组：
 * - dashboardCrudRoutes：收藏 CRUD + 旁路刷新状态生命周期（考虑 Consider 1）
 * - dashboardOpsRoutes：刷新 / 快照导出 / 模板派生 / 物化预览 / 模板实例化
 * - insightRoutes：方法卡 / 遥测投影 / 画像 / 画像驱动推荐
 *
 * ⚠ 组装顺序即路由声明顺序：字面段路由必须先于参数段路由（如
 * dashboards/export 先于 dashboards/:id 家族），不可重排。
 */
export type { AnalyticsHttpRouteDeps } from "./routes/shared";

export function buildAnalyticsHttpHandlers(deps: AnalyticsHttpRouteDeps): AppHttpHandler[] {
  return [
    ...buildDashboardCrudRoutes(deps.dashboardStore),
    ...buildDashboardOpsRoutes(deps),
    ...buildInsightRoutes(deps),
  ];
}
