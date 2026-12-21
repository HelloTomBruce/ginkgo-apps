// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import {
  evalPlanSuggestion,
  resetPlanSuggestions,
  PLAN_SUGGEST_ROW_THRESHOLD,
  PLAN_SUGGEST_TABLE_COUNT,
} from "./modeSuggestion";

describe("evalPlanSuggestion（会话一次语义，T10）", () => {
  beforeEach(() => {
    resetPlanSuggestions();
  });

  it("大源（行数 ≥ 阈值）→ 建议且原因含行数量级", () => {
    const result = evalPlanSuggestion({ sourceId: "pg1", totalRows: 150_000, tableCount: 2 });
    expect(result.suggest).toBe(true);
    expect(result.reason).toContain("150,000");
    expect(result.reason).toContain("数据量较大");
  });

  it("表数 ≥ 阈值同样命中（原因表数口径）", () => {
    const result = evalPlanSuggestion({ sourceId: "pg2", tableCount: PLAN_SUGGEST_TABLE_COUNT + 1 });
    expect(result.suggest).toBe(true);
    expect(result.reason).toContain("张表");
  });

  it("小源 → 不建议且不占用会话一次额度", () => {
    const first = evalPlanSuggestion({ sourceId: "pg3", totalRows: 1_234, tableCount: 1 });
    expect(first.suggest).toBe(false);
    // 未占用额度：同源画像变大后（下一轮）仍可建议
    const later = evalPlanSuggestion({ sourceId: "pg3", totalRows: PLAN_SUGGEST_ROW_THRESHOLD + 1 });
    expect(later.suggest).toBe(true);
  });

  it("会话一次：同源第二次调用不再建议（重复提问不重复打扰）", () => {
    expect(evalPlanSuggestion({ sourceId: "pg1", totalRows: 150_000 }).suggest).toBe(true);
    expect(evalPlanSuggestion({ sourceId: "pg1", totalRows: 150_000 }).suggest).toBe(false);
    resetPlanSuggestions();
    expect(evalPlanSuggestion({ sourceId: "pg1", totalRows: 150_000 }).suggest).toBe(true);
  });

  it("画像缺维度（undefined）→ 不建议（不猜测）", () => {
    expect(evalPlanSuggestion({ sourceId: "pg4" }).suggest).toBe(false);
    expect(evalPlanSuggestion({ sourceId: "pg4", totalRows: Number.NaN }).suggest).toBe(false);
  });

  it("阈值边界：恰好等于阈值即建议", () => {
    expect(evalPlanSuggestion({ sourceId: "pg5", totalRows: PLAN_SUGGEST_ROW_THRESHOLD }).suggest).toBe(true);
    expect(evalPlanSuggestion({ sourceId: "pg6", tableCount: PLAN_SUGGEST_TABLE_COUNT }).suggest).toBe(true);
    resetPlanSuggestions();
  });
});
