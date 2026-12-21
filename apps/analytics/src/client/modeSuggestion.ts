"use client";

/**
 * 分析模式自动路由（plan.md Task 10，T11 画像面消费方）。
 *
 * 问题：direct/plan 靠用户手动切，首次面对复杂数据源的新手不知道该用规划
 * 模式（先探查确认再出看板）。本模块按画像信号给出**建议**（非强制——
 * 熟手可忽略），规则显式可解释：
 * - 行数量级 ≥ PLAN_SUGGEST_ROW_THRESHOLD，或
 * - 画像表数 ≥ PLAN_SUGGEST_TABLE_COUNT
 * 命中且本会话未提示过该源 → 建议（去重靠会话内 Set：重复提问不重复打扰）。
 *
 * 落点：SourcePicker 下拉（提问入口辅助件），纯文案建议行，不改变任何模式
 * 状态（模式切换是宿主会话能力，应用不越权）。
 */

/** 行数量级建议阈值（画像 COUNT 聚合所得，非精确值） */
export const PLAN_SUGGEST_ROW_THRESHOLD = 100_000;
/** 表数量建议阈值 */
export const PLAN_SUGGEST_TABLE_COUNT = 5;

const suggestedThisSession = new Set<string>();

export interface PlanSuggestionInput {
  sourceId: string;
  /** 画像行数量级（全表合计；画像不可得时 undefined → 不建议） */
  totalRows?: number;
  /** 画像表数 */
  tableCount?: number;
}

export interface PlanSuggestion {
  suggest: boolean;
  /** 命中原因（建议文案的数据依据；不建议时 undefined） */
  reason?: string;
}

/**
 * 评估并占用一次建议机会：命中且本会话未提示过 → suggest + 原因，同时记录
 * （同源不重复建议）；未命中/已提示/画像缺维度 → 不建议。调用即消费（幂等
 * 由调用方保证只在拿到画像后调用一次）。
 */
export function evalPlanSuggestion(input: PlanSuggestionInput): PlanSuggestion {
  if (suggestedThisSession.has(input.sourceId)) return { suggest: false };
  const rows =
    typeof input.totalRows === "number" && Number.isFinite(input.totalRows) ? input.totalRows : undefined;
  const tables =
    typeof input.tableCount === "number" && Number.isFinite(input.tableCount) ? input.tableCount : undefined;
  const large = rows !== undefined && rows >= PLAN_SUGGEST_ROW_THRESHOLD;
  const manyTables = tables !== undefined && tables >= PLAN_SUGGEST_TABLE_COUNT;
  if (!large && !manyTables) return { suggest: false };
  suggestedThisSession.add(input.sourceId);
  return {
    suggest: true,
    reason: large ? `数据量较大（${rows!.toLocaleString()} 行）` : `包含 ${tables} 张表`,
  };
}

/** 测试与会话重置用 */
export function resetPlanSuggestions(): void {
  suggestedThisSession.clear();
}
