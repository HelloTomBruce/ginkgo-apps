import { describe, it, expect } from "vitest";
import { builtinMethodCards, loadBuiltinCards } from "./cards";
import { METHOD_ID_RE } from "./types";

describe("内置方法卡", () => {
  it("恰好 10 张且 id 唯一、全部符合 id 规范", () => {
    expect(builtinMethodCards).toHaveLength(10);
    const ids = builtinMethodCards.map((c) => c.id);
    expect(new Set(ids).size).toBe(10);
    for (const id of ids) expect(METHOD_ID_RE.test(id)).toBe(true);
  });

  it("每张卡字段完整：name/when/steps≥2/chartPairing≥1/guidance 非空", () => {
    for (const c of builtinMethodCards) {
      expect(c.name.trim().length).toBeGreaterThan(0);
      expect(c.when.trim().length).toBeGreaterThan(0);
      expect(c.steps.length).toBeGreaterThanOrEqual(2);
      expect(c.chartPairing.length).toBeGreaterThanOrEqual(1);
      expect(c.executeGuidance.trim().length).toBeGreaterThan(40);
    }
  });

  it("每张内置卡都带 presetQuery（推荐列表由它生成），且不含具体数据源名", () => {
    for (const c of builtinMethodCards) {
      expect(c.presetQuery?.trim().length).toBeGreaterThan(0);
      // 数据源全部由用户配置，预设提问不得绑定具体产品名
      expect(c.presetQuery).not.toMatch(/禅道|zentao|gitlab|jira/i);
    }
  });

  it("chartPairing 组件名均为 PascalCase（组件库键形态）", () => {
    for (const c of builtinMethodCards) {
      for (const name of c.chartPairing) {
        expect(name).toMatch(/^[A-Z][A-Za-z]+$/);
      }
    }
  });

  it("PRD 配对表落地：关键方法 → 关键组件", () => {
    const byId = new Map(builtinMethodCards.map((c) => [c.id, c]));
    expect(byId.get("trend")?.chartPairing).toContain("AnalyticsChart");
    expect(byId.get("trend")?.chartPairing).toContain("SpecChart");
    expect(byId.get("funnel")?.chartPairing).toContain("FunnelChart");
    expect(byId.get("cohort")?.chartPairing).toContain("ContributionHeatmap");
    expect(byId.get("anomaly")?.chartPairing).toContain("InsightBox");
    expect(byId.get("anomaly")?.chartPairing).toContain("SpecChart");
    expect(byId.get("attribution")?.chartPairing).toEqual(
      expect.arrayContaining(["FocusLayout", "ComparisonLayout"]),
    );
    expect(byId.get("goal-gap")?.chartPairing).toContain("GaugeProgress");
  });

  it("M1 语义图表接线：pareto 引导 SpecChart combo（末位指标=累计占比线）", () => {
    const byId = new Map(builtinMethodCards.map((c) => [c.id, c]));
    expect(byId.get("pareto")?.chartPairing).toContain("SpecChart");
    expect(byId.get("pareto")?.executeGuidance).toMatch(/combo/);
    expect(byId.get("pareto")?.executeGuidance).toMatch(/LAST measure/);
  });
});

describe("loadBuiltinCards 严格加载器（T5：坏卡显式报错，不静默吞）", () => {
  const goodCard = {
    id: "sample",
    name: "示例卡",
    when: "何时用",
    presetQuery: "示例提问",
    steps: ["步骤一", "步骤二"],
    chartPairing: ["SpecChart"],
    executeGuidance: "示例指导文本",
  };

  it("合法卡集 → 原样加载（presetQuery 可选缺省）", () => {
    const cards = loadBuiltinCards([goodCard, { ...goodCard, id: "sample-2", presetQuery: undefined }]);
    expect(cards).toHaveLength(2);
    expect(cards[0].presetQuery).toBe("示例提问");
    expect("presetQuery" in cards[1]).toBe(false);
  });

  it("非数组顶层 → 报错", () => {
    expect(() => loadBuiltinCards({ id: "x" })).toThrowError(/必须是数组/);
  });

  it("缺必填字段 → 报错并定位到 cards.data.json[i] 与字段名", () => {
    const bad = { ...goodCard } as Record<string, unknown>;
    delete bad.chartPairing;
    expect(() => loadBuiltinCards([bad])).toThrowError(/cards\.data\.json\[0\].*chartPairing/);
  });

  it("id 不合规（大写开头）→ 报错", () => {
    expect(() => loadBuiltinCards([{ ...goodCard, id: "Bad_Id" }])).toThrowError(/id 不合规/);
  });

  it("重复 id → 报错", () => {
    expect(() => loadBuiltinCards([goodCard, { ...goodCard }])).toThrowError(/重复 id/);
  });

  it("steps/chartPairing 非字符串数组 → 报错", () => {
    expect(() => loadBuiltinCards([{ ...goodCard, steps: "不是数组" }])).toThrowError(/steps/);
    expect(() => loadBuiltinCards([{ ...goodCard, chartPairing: [] }])).toThrowError(/chartPairing/);
    expect(() => loadBuiltinCards([{ ...goodCard, chartPairing: ["SpecChart", 42] }])).toThrowError(
      /chartPairing/,
    );
  });

  it("空数组 → 报错（至少需要一张卡）", () => {
    expect(() => loadBuiltinCards([])).toThrowError(/至少需要一张卡/);
  });
});
