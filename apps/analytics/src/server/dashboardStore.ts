import { resolveAnalyticsStorageDirs } from "./storage";
import { createDashboardStore } from "./dashboardFsStore";

/**
 * 看板收藏存储入口（Phase 1 / T1.3 三拆后的稳定出口）：
 * 纯校验在 ./dashboardSchema，IO 实现在 ./dashboardFsStore——本文件只承载
 * 应用级单例并 re-export 既有出口（消费方 import 路径零变化）。
 */
export {
  DASHBOARD_DSL_MAX,
  DASHBOARD_TITLE_MAX,
  DASHBOARD_PROMPT_MAX,
  DASHBOARD_QUERIES_MAX,
  DASHBOARD_QUERY_PAYLOAD_MAX,
  DASHBOARD_BINDINGS_MAX,
  TEMPLATE_ABSTRACT_PROMPT_MAX,
  TEMPLATE_SLOTS_MAX,
  DEFAULT_DASHBOARD_APP_ID,
  toSummary,
  validateDashboardFields,
  deriveDashboardTitle,
  type DashboardWriteInput,
  type DashboardVerdict,
} from "./dashboardSchema";
export { createDashboardStore, type DashboardStore } from "./dashboardFsStore";
export type {
  DashboardOrigin,
  DashboardQuery,
  DashboardKind,
  TemplateSlot,
  TemplateMeta,
  DashboardRecord,
  DashboardSummary,
} from "@ginkgolab/app-analytics/isomorphic";

/** 应用级单例：落盘位置与应用其余数据（data/files、config）同根（惰性解析，见 storage.ts） */
export const dashboardStore = createDashboardStore({
  dir: () => resolveAnalyticsStorageDirs().dashboardsDir,
});
