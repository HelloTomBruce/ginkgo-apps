"use client";

/**
 * 图表注册表（Phase 3 / T3.3 拆分后仅保留派发表）：
 * chartType → 渲染器 的可换投影层（借鉴 DataEase「切换图表」：数据绑定不变，
 * 换 chartType 只换渲染器）。渲染器实现与直角坐标公共框架见
 * ./registryRenderers（BarRenderer/StandaloneRenderer 全 11 类型）。
 *
 * 全枚举闭合：CHART_TYPES 共 11 个类型全部在本注册表落地，SpecChart 统一经
 * 注册表派发，不再有 AnalyticsChart fallback 分支。
 * 渲染器只负责图形本体（无卡片外框）：卡片 chrome 由 SpecChart 壳层统一提供，
 * 例外：table 复用 DataTable、gauge 复用 GaugeProgress（各自自带卡片）。
 * 颜色一律 CHART_COLORS / 语义 solid token。
 */
import { CHART_TYPES, type ChartType } from "@ginkgolab/chart-spec";
import type { ChartRendererEntry } from "./registryRenderers";
export type { ChartRendererEntry, RegistryRenderProps, ChartStyleProps } from "./registryRenderers";
import {
  BarRenderer,
  StackedBarRenderer,
  LineRenderer,
  AreaRenderer,
  ComboRenderer,
  PieRenderer,
  DonutRenderer,
  TableRenderer,
  ScatterRenderer,
  GaugeRenderer,
  HeatmapRenderer,
} from "./registryRenderers";

// ===== 注册表 =====

const entries: ChartRendererEntry[] = [
  { type: "bar", render: BarRenderer },
  { type: "stacked-bar", render: StackedBarRenderer },
  { type: "line", render: LineRenderer },
  { type: "area", render: AreaRenderer },
  { type: "combo", render: ComboRenderer },
  { type: "pie", render: PieRenderer },
  { type: "donut", render: DonutRenderer },
  { type: "scatter", render: ScatterRenderer },
  { type: "gauge", render: GaugeRenderer },
  { type: "heatmap", render: HeatmapRenderer },
  { type: "table", render: TableRenderer },
];

/** 注册表（type → entry，全枚举闭合覆盖 CHART_TYPES；未注册类型防御性为 null） */
export const chartRegistry: Readonly<Record<ChartType, ChartRendererEntry | null>> =
  Object.fromEntries(
    CHART_TYPES.map((t) => [t, entries.find((e) => e.type === t) ?? null])
  ) as Readonly<Record<ChartType, ChartRendererEntry | null>>;

export function getChartRenderer(type: ChartType): ChartRendererEntry | null {
  return chartRegistry[type] ?? null;
}
