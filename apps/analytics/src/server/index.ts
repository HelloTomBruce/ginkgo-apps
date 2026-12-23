/**
 * analytics server 出口壳（Phase 1 / T1.1+T1.2 重构后）：
 * 实现已按域拆分——组合根在 ./composition，交付物契约在 ./deliverable，
 * 产物域宿主侧结构契约在 ./artifactTypes。本文件仅承担 re-export：
 * 对外出口集合与重构前逐项一致（installContract 守卫与宿主消费方零感知）。
 */
export * from "./prompt";
export * from "./layoutRouter";
export * from "./methodSelector";
export * from "./planExtractor";
export * from "./schemaDigest";
export * from "./crossSource";

// 组合根与 server 契约工厂（显式导出，不 export * ——构建模块内部 API 不进公共出口）
export { createAnalyticsServer, type AnalyticsServer } from "./composition";

// 交付物契约与降级/摘要文案（独立同构纯数据模块，原 index.ts 内联声明迁入）
export {
  analyticsDeliverable,
  analyticsNoApiKeyMessage,
  buildAnalyticsSummaryPrompt,
} from "./deliverable";

// 产物域宿主侧结构契约（原 index.ts 内联声明迁入）
export type {
  AnalyticsDashboardRecordLike,
  AnalyticsArtifactServices,
} from "./artifactTypes";
export type { AnalyticsServerDeps } from "./types";

// 方法卡运行时装配（用户卡目录 + 合并）经 ./server 子入口暴露，宿主 API 薄壳消费
export * from "./methodologyLoader";

// ===== 看板产物域（收藏存储 / SQL 物化 / 活看板重放 / 筛选联动 / 模板重绑定）=====
// 宿主 /api/dashboards 六条路由为薄壳：拆包转发到本入口，业务校验与编排在此自治
export {
  dashboardStore,
  toSummary,
  validateDashboardFields,
  DEFAULT_DASHBOARD_APP_ID,
  DASHBOARD_DSL_MAX,
} from "./dashboardStore";
export { materializeSpecRows, TABLE_RE } from "./specMaterialize";
// 字段去重值已下沉 L2（§4.1）：宿主 /api/datasources/:id/distinct 经
// @ginkgolab/datasources/http 工厂消费，本包不再保留该能力的 re-export
export { refreshDashboard } from "./dashboardRefresh";
export { retargetTemplate } from "./templateRetarget";
export { handlePreviewQuery, handleCreateFromTemplate, type DashboardRouteDeps } from "./dashboardRoutes";
export type {
  DashboardOrigin,
  DashboardQuery,
  DashboardKind,
  TemplateSlot,
  TemplateMeta,
  DashboardRecord,
  DashboardSummary,
} from "./dashboardStore";
export { createDashboardStore } from "./dashboardStore";
