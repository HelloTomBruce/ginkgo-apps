import { createParser, serverLibrary } from "@ginkgolab/components/server";
import { rowPropFor } from "@ginkgolab/app-analytics/isomorphic";
import type { DashboardRecord } from "./dashboardStore";

/**
 * 看板快照导出（plan.md Task 6：分析→汇报联动供给侧，契约草案 v1）。
 *
 * 消费方：ppt 应用（对话中引用 analytics 看板 → chart 页 params 以快照数据
 * 填充）。**契约草案：待 ppt 评审对齐后定稿**——analytics 侧先行不阻塞，
 * 对齐前消费方不装配（feature 未就绪不宣称，对齐权限档同源纪律）。
 *
 * payload 控制（决策依据：不内联全量行）：
 * - 每组件行数据截 EXPORT_ROWS_PER_COMPONENT 条 + truncated 标记（图表页
 *   填充本就只需有限行；64KB 查询载荷门禁是既有先例）；
 * - 完整 DSL 权威附带（自包含真相源，消费方按需深读）；
 * - ids 批量上限 EXPORT_IDS_MAX。
 *
 * 快照内容 = 物化数据现状（DSL 内嵌行数组，即最近一次生成/刷新回填的结果），
 * 与看板展示口径一致；不重新取数（export 是只读投影，非刷新）。
 */

export const EXPORT_CONTRACT_VERSION = 1;
export const EXPORT_ROWS_PER_COMPONENT = 100;
export const EXPORT_IDS_MAX = 20;

const parser = createParser(serverLibrary.toJSONSchema(), "Root");

export interface ExportChartFact {
  /** DSL 语句 id（组件级引用键） */
  statementId: string;
  /** 组件名（如 SpecChart / AnalyticsChart / DataTable） */
  component: string;
  title?: string;
  /** 图表类型（SpecChart.spec.chartType / AnalyticsChart.type，防御性读取） */
  chartType?: string;
  /** 物化行数据（截断至 EXPORT_ROWS_PER_COMPONENT） */
  rows: Record<string, unknown>[];
  truncated: boolean;
}

export interface DashboardExportEntry {
  id: string;
  title: string;
  kind?: string;
  prompt?: string;
  dataUpdatedAt?: number;
  /** 图表事实清单（有行数据的组件；无 → 空数组） */
  charts: ExportChartFact[];
  /** 完整看板 DSL（权威真相源） */
  dsl: string;
}

export interface DashboardExportPayload {
  contractVersion: number;
  exportedAt: number;
  sourceApp: "analytics";
  dashboards: DashboardExportEntry[];
  /** 请求中不存在的 id（调用方据此向用户澄清） */
  missing: string[];
}

/** 提取单记录的图表事实：解析 DSL → 遍历元素 → 有行数组的组件按 rowProp 收集 */
export function buildExportEntry(record: DashboardRecord): DashboardExportEntry {
  const charts: ExportChartFact[] = [];
  try {
    const parsed = parser.parse(record.dsl);
    if (parsed.root !== null) {
      const seen = new Set<unknown>();
      const walk = (value: unknown): void => {
        if (!value || typeof value !== "object" || seen.has(value)) return;
        seen.add(value);
        const node = value as {
          type?: unknown;
          typeName?: unknown;
          statementId?: unknown;
          props?: unknown;
        };
        if (
          node.type === "element" &&
          typeof node.typeName === "string" &&
          typeof node.statementId === "string" &&
          node.statementId &&
          node.props &&
          typeof node.props === "object"
        ) {
          const props = node.props as Record<string, unknown>;
          const rowProp = rowPropFor(node.typeName); // 未知行组件返回 undefined → 跳过行提取（子节点照常遍历）
          const rawRows = rowProp ? props[rowProp] : undefined;
          if (Array.isArray(rawRows) && rawRows.length > 0) {
            const rows = rawRows
              .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
              .slice(0, EXPORT_ROWS_PER_COMPONENT);
            const chartType =
              typeof props.type === "string"
                ? props.type
                : props.spec &&
                    typeof props.spec === "object" &&
                    typeof (props.spec as Record<string, unknown>).chartType === "string"
                  ? ((props.spec as Record<string, unknown>).chartType as string)
                  : undefined;
            charts.push({
              statementId: node.statementId,
              component: node.typeName,
              ...(typeof props.title === "string" && props.title ? { title: props.title } : {}),
              ...(chartType !== undefined ? { chartType } : {}),
              rows,
              truncated: rawRows.length > rows.length,
            });
          }
        }
        for (const key of Object.keys(value as Record<string, unknown>)) {
          walk((value as Record<string, unknown>)[key]);
        }
      };
      walk(parsed.root);
    }
  } catch {
    /* DSL 解析失败 → charts 空、dsl 原文仍附带（消费方拿到权威真相） */
  }
  return {
    id: record.id,
    title: record.title,
    ...(record.kind !== undefined ? { kind: record.kind } : {}),
    ...(record.prompt !== undefined ? { prompt: record.prompt } : {}),
    ...(record.dataUpdatedAt !== undefined ? { dataUpdatedAt: record.dataUpdatedAt } : {}),
    charts,
    dsl: record.dsl,
  };
}

/** 批量导出：按入参顺序投影，缺失 id 归入 missing（调用方澄清） */
export function buildExportPayload(
  records: DashboardRecord[],
  requestedIds: string[],
): DashboardExportPayload {
  const byId = new Map(records.map((r) => [r.id, r]));
  return {
    contractVersion: EXPORT_CONTRACT_VERSION,
    exportedAt: Date.now(),
    sourceApp: "analytics",
    dashboards: requestedIds.filter((id) => byId.has(id)).map((id) => buildExportEntry(byId.get(id)!)),
    missing: requestedIds.filter((id) => !byId.has(id)),
  };
}
