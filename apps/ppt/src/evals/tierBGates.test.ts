import { describe, it, expect } from "vitest";
import {
  evaluatePptRun,
  PASS_RATE_DROP_TOLERANCE,
  STEPS_SPIKE_MULTIPLIER,
  type PptFixtureMetric,
  type PptBaselineState,
} from "./tierBGates";

const fx = (style: string, passed: boolean, steps: number): PptFixtureMetric => ({
  style,
  passed,
  steps,
});
const baseline = (bestPassRate?: number, perStyle?: PptBaselineState["perStyle"]): PptBaselineState => ({
  bestPassRate,
  perStyle,
});

describe("tierBGates 评估闸门（纯函数层，无 Key 常跑）", () => {
  it("L1 兼容：全过 + 无基线 → 零违规，锚点推进到 1", () => {
    const r = evaluatePptRun([fx("classic", true, 10), fx("swiss", true, 12)], {});
    expect(r.violations).toEqual([]);
    expect(r.passRate).toBe(1);
    expect(r.nextBaseline.bestPassRate).toBe(1);
    expect(r.nextBaseline.perStyle?.classic.minSteps).toBe(10);
  });

  it("L2 棘轮：通过率较锚点下降超容差 → 红；容差内 → 绿", () => {
    const b = baseline(1.0);
    const drop = evaluatePptRun(
      Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 10, 10)), // 10/12 ≈ 0.833
      b,
    );
    expect(drop.violations.some((v) => v.code === "pass-rate-drop")).toBe(true);

    const within = evaluatePptRun(
      Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 12 - Math.floor(12 * PASS_RATE_DROP_TOLERANCE - 0.01), 10)),
      b,
    );
    expect(within.violations.some((v) => v.code === "pass-rate-drop")).toBe(false);
  });

  it("L2 边界硬化：恰在容差边界（FP epsilon）不误红", () => {
    const b = baseline(1.0);
    // 12 夹具全过 = 1.0；11/12 ≈ 0.9167 > 1 - 0.05 = 0.95？否——构造 24 夹具掉 1 个
    const r = evaluatePptRun(
      Array.from({ length: 24 }, (_, i) => fx(`s${i}`, i < 23, 10)), // 23/24 ≈ 0.958 > 0.95
      b,
    );
    expect(r.violations.some((v) => v.code === "pass-rate-drop")).toBe(false);
  });

  it("L3 尖峰：步数超基线最小值 2 倍 → 红；首轮无锚点不红", () => {
    const b = baseline(undefined, { classic: { minSteps: 8 } });
    const spike = evaluatePptRun([fx("classic", true, 17)], b);
    expect(spike.violations.some((v) => v.code === "steps-spike")).toBe(true);

    const ok = evaluatePptRun([fx("classic", true, 16)], b);
    expect(ok.violations).toEqual([]); // 16 ≤ 8×2

    const noAnchor = evaluatePptRun([fx("editorial", true, 99)], {});
    expect(noAnchor.violations).toEqual([]);
  });

  it("基线推进：退化 run 不抬每风格锚（防棘轮上抬）", () => {
    const b = baseline(undefined, { classic: { minSteps: 8 } });
    const r = evaluatePptRun(
      [fx("classic", false, 30), fx("swiss", true, 20)],
      b,
    );
    expect(r.nextBaseline.perStyle?.classic.minSteps).toBe(8); // 未通过：不更新
    expect(r.nextBaseline.perStyle?.swiss.minSteps).toBe(20); // 通过：收敛到本次
  });
});
