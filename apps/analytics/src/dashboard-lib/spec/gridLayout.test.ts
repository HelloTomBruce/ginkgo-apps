import { describe, it, expect } from "vitest";
import type { DashboardLayout, WidgetSpec } from "@ginkgolab/chart-spec";
import {
  componentMinFootprint,
  resolveMinPx,
  computeEffectiveRows,
  computeLayoutWarnings,
  MIN_ABSOLUTE_PX,
  DEFAULT_MIN_PX,
  LAYOUT_REFERENCE_PX,
} from "./gridLayout";

/** Grid 降级纯计算矩阵（P1，docs/grid-layout-plan.md §3.2）：规则 0–5 + 警告面 */

function layoutOf(
  rows: Array<Array<{ id: string; colSpan: number; minPxOverride?: number }>>,
  opts?: Partial<Pick<DashboardLayout, "columns" | "gap">>,
): DashboardLayout {
  return {
    columns: opts?.columns ?? 12,
    gap: opts?.gap ?? 4,
    rows: rows.map((widgets, i) => ({
      id: `r${i + 1}`,
      widgets: widgets.map((w) => ({ ...w })),
    })),
  };
}

function widgetsOf(
  defs: Record<string, Partial<WidgetSpec> & { type: WidgetSpec["type"] }>,
): Record<string, WidgetSpec> {
  return Object.fromEntries(Object.entries(defs).map(([id, w]) => [id, { title: id, ...w } as WidgetSpec]));
}

describe("resolveMinPx（规则 5 + 注册表）", () => {
  it("DataTable derive：7 列配置 → max(320, 7*90)=630（覆盖静态 480）", () => {
    const widget = widgetsOf({
      t: { type: "DataTable", chartConfig: { columns: [{}, {}, {}, {}, {}, {}, {}] } },
    }).t;
    expect(resolveMinPx(widget, {})).toBe(630);
  });

  it("minPxOverride 专家逃逸：允许低于注册表默认，但不低于可读极限 120", () => {
    const widget = widgetsOf({ t: { type: "AnalyticsChart" } }).t;
    expect(resolveMinPx(widget, { minPxOverride: 200 })).toBe(200);
    expect(resolveMinPx(widget, { minPxOverride: 50 })).toBe(MIN_ABSOLUTE_PX);
  });

  it("未标定类型不存在（全枚举已注册）且 DEFAULT_MIN_PX 兜底常量在位", () => {
    expect(Object.keys(componentMinFootprint).length).toBe(9);
    expect(DEFAULT_MIN_PX).toBe(240);
    expect(LAYOUT_REFERENCE_PX).toBe(1200);
  });
});

describe("computeEffectiveRows（规则 0–4）", () => {
  const widgets = widgetsOf({
    k1: { type: "MetricCard" },
    k2: { type: "MetricCard" },
    k3: { type: "MetricCard" },
    k4: { type: "MetricCard" },
    c1: { type: "AnalyticsChart" },
    t7: {
      type: "DataTable",
      chartConfig: { columns: [{}, {}, {}, {}, {}, {}, {}] },
    },
  });

  it("无测量环境 → passthrough：按声明布局渲染（旧行为零破坏，不做降级）", () => {
    const layout = layoutOf([
      [
        { id: "k1", colSpan: 3 },
        { id: "k2", colSpan: 3 },
        { id: "k3", colSpan: 3 },
        { id: "k4", colSpan: 3 },
      ],
      [{ id: "c1", colSpan: 6 }],
    ]);
    const eff = computeEffectiveRows(layout, widgets, null);
    expect(eff.mode).toBe("passthrough");
    expect(eff.degraded).toBe(false);
    expect(eff.lines).toHaveLength(2);
    expect(eff.lines[0].items.map((i) => i.span)).toEqual([3, 3, 3, 3]);
    expect(eff.lines[1].items[0].span).toBe(6);
  });

  it("宽容器：声明布局原样保留（无降级）", () => {
    const layout = layoutOf([
      [
        { id: "k1", colSpan: 3 },
        { id: "k2", colSpan: 3 },
        { id: "k3", colSpan: 3 },
        { id: "k4", colSpan: 3 },
      ],
      [{ id: "t7", colSpan: 12 }],
    ]);
    const eff = computeEffectiveRows(layout, widgets, 1200);
    expect(eff.mode).toBe("measured");
    expect(eff.degraded).toBe(false);
    // colPx=(1200-44)/12≈96.3；MetricCard span3≈289 ≥160 ✓；DataTable 整行 ✓
    expect(eff.lines).toHaveLength(2);
    expect(eff.lines[0].items.map((i) => i.span)).toEqual([3, 3, 3, 3]);
  });

  it("规则 2：min 侵犯 → 独占整行，同行后续顺延换行", () => {
    // 7 列 DataTable(derive 630) 放 span 3（预估 ~289 < 630）→ 整行升级；
    // 同行的 MetricCard（span 9，预估 ~868 ≥160）在后继行排布
    const layout = layoutOf([
      [
        { id: "t7", colSpan: 3 },
        { id: "k1", colSpan: 9 },
      ],
    ]);
    const eff = computeEffectiveRows(layout, widgets, 1200);
    expect(eff.degraded).toBe(true);
    expect(eff.lines).toHaveLength(2);
    expect(eff.lines[0].items).toHaveLength(1);
    expect(eff.lines[0].items[0]).toMatchObject({ id: "t7", span: 12, fullRow: true });
    expect(eff.lines[1].items[0]).toMatchObject({ id: "k1", span: 9, fullRow: false });
  });

  it("规则 3：行内累计 span 溢出 → 顺延换行", () => {
    const layout = layoutOf([
      [
        { id: "c1", colSpan: 8 },
        { id: "k1", colSpan: 8 },
      ],
    ]);
    const eff = computeEffectiveRows(layout, widgets, 1200);
    // c1 span8 留在首行；k1 wanted 8 > 剩余 4 → 换行
    expect(eff.lines).toHaveLength(2);
    expect(eff.lines[0].items[0].id).toBe("c1");
    expect(eff.lines[1].items[0].id).toBe("k1");
    expect(eff.degraded).toBe(true);
  });

  it("规则 4：多件同时 min 侵犯 → 各自独占整行堆叠（单列保底）", () => {
    const layout = layoutOf([
      [
        { id: "t7", colSpan: 6 },
        { id: "t7b", colSpan: 6 },
      ],
    ]);
    const w7 = widgetsOf({
      t7b: { type: "DataTable", chartConfig: { columns: [{}, {}, {}, {}, {}, {}, {}] } },
    });
    const eff = computeEffectiveRows(layout, { ...widgets, ...w7 }, 400);
    // colPx=(400-44)/12≈29.7 → 任何 span 都 < 630 → 各自整行
    expect(eff.lines).toHaveLength(2);
    for (const line of eff.lines) {
      expect(line.items).toHaveLength(1);
      expect(line.items[0].fullRow).toBe(true);
    }
  });

  it("缺失 widget 引用的 item 被跳过（校验面另行告警）", () => {
    const layout = layoutOf([
      [
        { id: "ghost", colSpan: 6 },
        { id: "k1", colSpan: 6 },
      ],
    ]);
    const eff = computeEffectiveRows(layout, widgets, 1200);
    expect(eff.lines).toHaveLength(1);
    expect(eff.lines[0].items.map((i) => i.id)).toEqual(["k1"]);
  });
});

describe("computeLayoutWarnings（校验面）", () => {
  it("min 侵犯 → 带建议的警告（参照提案 §4 示例口径）", () => {
    const t7 = widgetsOf({
      t7: { type: "DataTable", chartConfig: { columns: [{}, {}, {}, {}, {}, {}, {}] } },
    }).t7;
    const layout = layoutOf([[{ id: "t7", colSpan: 3 }]]);
    const warnings = computeLayoutWarnings(layout, widgetsOf({ t7 }), {
      containerPx: 1200,
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0].widgetType).toBe("DataTable");
    expect(warnings[0].reason).toContain("630");
    expect(warnings[0].suggestion).toContain("colSpan");
  });

  it("colSpan 超列数 → 溢出警告；缺失引用 → 引用警告；干净布局 → 空数组", () => {
    const widgets = widgetsOf({ k1: { type: "MetricCard" } });
    const layout = layoutOf([[{ id: "k1", colSpan: 15 }], [{ id: "ghost", colSpan: 4 }]]);
    const warnings = computeLayoutWarnings(layout, widgets, { containerPx: 1200 });
    expect(warnings.some((w) => w.reason.includes("超出栅格列数"))).toBe(true);
    expect(warnings.some((w) => w.reason.includes("不存在的部件 id"))).toBe(true);

    const clean = computeLayoutWarnings(layoutOf([[{ id: "k1", colSpan: 12 }]]), widgets, {
      containerPx: 1200,
    });
    expect(clean).toEqual([]);
  });
});
