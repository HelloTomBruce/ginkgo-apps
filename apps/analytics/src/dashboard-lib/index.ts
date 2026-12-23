"use client";

/**
 * analytics 自持看板组件库（v2 归账 Slice 1，自基座 components 权威迁入）
 *
 * 聚合内容 = 原基座 components 的 analytics 半壁（charts/data/metrics/insight/
 * timeline/interaction/layout/props/spec/dashboard + serverLibrary/docGenerator/
 * demos）。留守 base 的 ui 原语与机制件经 @ginkgolab/components 过桥引用。
 * 权威归账：基座仓 docs/grid-layout-plan.md §6。
 *
 * 分类目录（新增组件时按职能放入对应目录，文件内同时持有
 * React 组件与其 defineComponent 定义，最后在下方 CATALOG_GROUPS
 * 对应分组注册一行——library 渲染清单与组件展示目录均由此派生）：
 *
 *   layout/      布局与模板    Root、MetricGrid + 布局模板（ReportLayout/FocusLayout/ComparisonLayout/MonitoringLayout/CohortRetentionLayout）
 *   metrics/     指标类        MetricCard、GaugeProgress
 *   charts/      图表类        AnalyticsChart、SpecChart、ComboChart、FunnelChart、RadarChart、ContributionHeatmap（共享基建 registry/chartShared/filterBus）
 *   data/        数据明细      DataTable、RankingList
 *   insight/     洞察结论      InsightBox、ActionPlanCard
 *   timeline/    时间线        ActivityTimeline
 *   interaction/ 交互控件      AnalyticsFilterBar、ActionButton、ReactiveSimulator、PlanReviewCard
 *   spec/        声明式渲染    DashboardSpecRenderer（DashboardSpec 2.0 → 栅格看板）
 *   internal/    内部支撑      ErrorBoundary、ComponentSafeWrapper、layoutZone、parseProp、csv、niceScale（不对外承诺稳定性）
 *
 * 扩展指南见包内 README.md。
 */

import { createLibrary } from "@openuidev/react-lang";

// layout
import { RootComponent } from "./layout/Root";
import { MetricGrid, MetricGridDef } from "./layout/MetricGrid";
import { ReportLayout, ReportLayoutDef } from "./layout/ReportLayout";
import { FocusLayout, FocusLayoutDef } from "./layout/FocusLayout";
import { ComparisonLayout, ComparisonLayoutDef } from "./layout/ComparisonLayout";
import { MonitoringLayout, MonitoringLayoutDef } from "./layout/MonitoringLayout";
import { CohortRetentionLayout, CohortRetentionLayoutDef } from "./layout/CohortRetentionLayout";
// metrics
import { MetricCard, MetricCardDef } from "./metrics/MetricCard";
import { GaugeProgress, GaugeProgressDef } from "./metrics/GaugeProgress";
// charts
import { AnalyticsChart } from "./charts/AnalyticsChart";
import { AnalyticsChartDef } from "./charts/def-AnalyticsChart";
import { SpecChart } from "./charts/SpecChart";
import { SpecChartDef, SpecChartVariants } from "./charts/def-SpecChart";
import { ComboChart } from "./charts/ComboChart";
import { ComboChartDef } from "./charts/def-ComboChart";
import { FunnelChart } from "./charts/FunnelChart";
import { FunnelChartDef } from "./charts/def-FunnelChart";
import { RadarChart } from "./charts/RadarChart";
import { RadarChartDef } from "./charts/def-RadarChart";
import { ContributionHeatmap } from "./charts/ContributionHeatmap";
import { ContributionHeatmapDef } from "./charts/def-ContributionHeatmap";
// data
import { DataTable, DataTableDef } from "./data/DataTable";
import { RankingList, RankingListDef } from "./data/RankingList";
// insight
import { InsightBox, InsightBoxDef } from "./insight/InsightBox";
import { ActionPlanCard, ActionPlanCardDef } from "./insight/ActionPlanCard";
// timeline
import { ActivityTimeline, ActivityTimelineDef } from "./timeline/ActivityTimeline";
// interaction
import { AnalyticsFilterBar, AnalyticsFilterBarDef } from "./interaction/AnalyticsFilterBar";
import { ActionButton, ActionButtonDef } from "./interaction/ActionButton";
import { ReactiveSimulator, ReactiveSimulatorDef } from "./interaction/ReactiveSimulator";
import { PlanReviewCard, PlanReviewCardDef } from "./interaction/PlanReviewCard";

/**
 * 目录分组定义——组件注册的唯一事实来源：
 * library 渲染清单与 componentCatalog 展示目录都从这份数据派生，
 * 新增组件只需在此登记一次，不存在两份手工清单漂移的可能。
 */
const CATALOG_GROUPS = [
  {
    category: "布局与模板",
    defs: [
      RootComponent,
      MetricGridDef,
      ReportLayoutDef,
      FocusLayoutDef,
      ComparisonLayoutDef,
      MonitoringLayoutDef,
      CohortRetentionLayoutDef,
    ],
  },
  {
    category: "指标",
    defs: [MetricCardDef, GaugeProgressDef],
  },
  {
    category: "图表",
    defs: [
      AnalyticsChartDef,
      SpecChartDef,
      ComboChartDef,
      FunnelChartDef,
      RadarChartDef,
      ContributionHeatmapDef,
    ],
  },
  {
    category: "数据明细",
    defs: [DataTableDef, RankingListDef],
  },
  {
    category: "洞察结论",
    defs: [InsightBoxDef, ActionPlanCardDef],
  },
  {
    category: "时间线",
    defs: [ActivityTimelineDef],
  },
  {
    category: "交互控件",
    defs: [
      AnalyticsFilterBarDef,
      ActionButtonDef,
      ReactiveSimulatorDef,
      PlanReviewCardDef,
    ],
  },
] as const;

/**
 * 组件可选子类型（Phase 3 / T3.4 下沉派生）：variant 集合由各 def 文件自行
 * 声明（SpecChartVariants 派生自 CHART_TYPES），此处按组件名自动收集——
 * 新增多 variant 组件只改 def 文件，本清单零改动。
 */
const ENTRY_VARIANTS: Record<string, readonly string[]> = {
  ...(SpecChartVariants ? { SpecChart: SpecChartVariants } : {}),
};

/**
 * UiSpec 组件库：传给 @openuidev/react-lang <Renderer library={...}/> 渲染。
 * root 固定为 "Root"；组件清单由 CATALOG_GROUPS 派生（Root 首位）。
 */
export const analyticsLibrary = createLibrary({
  components: CATALOG_GROUPS.flatMap((g) => [...g.defs]),
  root: "Root",
});

// ===== 对外导出：React 组件（可脱离 UiSpec DSL 直接在页面使用）=====
export {
  MetricGrid,
  ReportLayout,
  FocusLayout,
  ComparisonLayout,
  MonitoringLayout,
  CohortRetentionLayout,
  MetricCard,
  GaugeProgress,
  AnalyticsChart,
  SpecChart,
  ComboChart,
  FunnelChart,
  RadarChart,
  ContributionHeatmap,
  DataTable,
  RankingList,
  InsightBox,
  ActionPlanCard,
  ActivityTimeline,
  AnalyticsFilterBar,
  ActionButton,
  ReactiveSimulator,
  PlanReviewCard,
};

// ===== 对外导出：组件定义（组合自定义 library 时复用）=====
export { RootComponent };

// ===== 对外导出：共享基础设施（app 侧 UiSpecRenderer / clientTools 也依赖）=====
export { ErrorBoundary } from "@ginkgolab/components";
// CSV 工具与 props 解析属 internal 机制：消费方直引
// @ginkgolab/components 与 ./internal/parseProp——不再过桥公开（Phase 3 / T3.2）
// 图表注册表（SpecChart 派发与方法卡配对依赖）
// 图表注册表与共享基建仅限 charts 域内部消费（深引 ./charts/registry）——
// 不再经本出口公开（Phase 3 / T3.2 出口收窄）
// 筛选联动总线仅限 FilterBar/SpecChart/画布壳内部消费（深引 ./charts/filterBus，
// 作用域约束：外部绕过 DashboardScopeProvider 手动 emit 属封装破坏）——
// 不再经本出口公开（Phase 3 / T3.2 出口收窄）
// 图表服务端点注入（组件包不内置宿主路由——由宿主/应用启动时注入，
// 未注入时筛选联动禁用而非请求死端点）：消费方深引 ./charts/chartServices
// （clientRuntime 既有形态）——不再经本出口公开（Phase 3 / T3.2）

// ===== 对外导出：组件目录（供「可视化组件」查看入口展示）=====

/** 目录条目：名称与描述直接取自组件定义（Def），不重复维护文案 */
export interface ComponentCatalogEntry {
  /** UiSpec DSL 中的组件名（渲染标签名） */
  name: string;
  /** 组件职能描述 */
  description?: string;
  /** 可选子类型（如 SpecChart 支持的图表类型，派生自 CHART_TYPES） */
  variants?: readonly string[];
}

export interface ComponentCatalogGroup {
  /** 分类中文名 */
  category: string;
  components: readonly ComponentCatalogEntry[];
}

/** 最小投影：只取目录展示所需字段（Def 的 name/description 是唯一事实来源） */
function toCatalogEntry(
  def: { name: string; description?: string }
): ComponentCatalogEntry {
  const variants = ENTRY_VARIANTS[def.name];
  return { name: def.name, description: def.description, ...(variants ? { variants } : {}) };
}

/**
 * 组件目录：由 CATALOG_GROUPS 派生（与 analyticsLibrary 同一份注册数据），
 * 新增组件只需在 CATALOG_GROUPS 登记一次，目录与渲染清单自动同步。
 */
export const componentCatalog: readonly ComponentCatalogGroup[] =
  CATALOG_GROUPS.map((group) => ({
    category: group.category,
    components: group.defs.map((def) => toCatalogEntry(def)),
  }));

// 组件演示样例（可视化组件查看弹窗的条目实况预览；无演示的组件仅展示信息）
export { componentDemos } from "./componentDemos";

// DashboardSpec 2.0 声明式渲染容器 (Data-View Separation)
export {
  DashboardSpecRenderer,
  type DashboardSpecRendererProps,
} from "./spec/DashboardSpecRenderer";


// ===== 服务端导出已迁出（Phase 3 / T3.1）：serverLibrary / 解析器 / 文档生成器 /
// DSL 校验器现居 src/server/dsl——本库回归纯 client 组件库（见库头注释）=====



