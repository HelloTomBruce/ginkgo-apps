import { describe, it, expect } from "vitest";
import {
  evaluatePptRun,
  failureQuotaOf,
  PASS_RATE_DROP_TOLERANCE,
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

  it("failureQuotaOf：比例容差的配额换算", () => {
    expect(failureQuotaOf(12)).toBe(1); // ceil(12×0.05)=1 → 单夹具 flake 不红
    expect(failureQuotaOf(24)).toBe(2);
    expect(failureQuotaOf(0)).toBe(0);
  });

  it("L2 棘轮（失败配额语义，评审 R1）：12 夹具掉 1 个不红；掉 2 个红", () => {
    const b = baseline(1.0);
    const oneFlake = evaluatePptRun(
      Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 11, 10)), // 11/12
      b,
    );
    expect(oneFlake.violations.some((v) => v.code === "pass-rate-drop")).toBe(false);

    const twoFlakes = evaluatePptRun(
      Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 10, 10)), // 10/12
      b,
    );
    expect(twoFlakes.violations.some((v) => v.code === "pass-rate-drop")).toBe(true);
    // R2：红 run 不推进锚点（bestPassRate 保持 1.0 而非降至 0.833）
    expect(twoFlakes.nextBaseline.bestPassRate).toBe(1.0);
  });

  it("L2 配额随夹具数缩放：24 夹具容 2 个失败（ceil(24×0.05)=2）", () => {
    const b = baseline(1.0);
    const r = evaluatePptRun(
      Array.from({ length: 24 }, (_, i) => fx(`s${i}`, i < 22, 10)), // 失败 2
      b,
    );
    expect(r.violations.some((v) => v.code === "pass-rate-drop")).toBe(false);
    const r2 = evaluatePptRun(
      Array.from({ length: 24 }, (_, i) => fx(`s${i}`, i < 21, 10)), // 失败 3
      b,
    );
    expect(r2.violations.some((v) => v.code === "pass-rate-drop")).toBe(true);
  });

  it("锚点 0（历史全失败）：持平 run 不红；违规红不推进，锚点保持 0", () => {
    const b = baseline(0);
    // 单夹具失败 = 通过率 0 与锚点持平：失败 1 ≤ 配额 ceil(1×0.05)=1，不红
    const flat = evaluatePptRun([fx("classic", false, 10)], b);
    expect(flat.violations).toEqual([]);
    expect(flat.nextBaseline.bestPassRate).toBe(0);

    // 锚点 0 时 L2 永不红（配额恒 ≥ 失败数仅当全失败）；perStyle 推进照常
    const mixed = evaluatePptRun([fx("classic", true, 10)], b);
    expect(mixed.violations).toEqual([]);
    expect(mixed.nextBaseline.bestPassRate).toBe(1);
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

  it("绿 run 基线推进：退化夹具不抬锚，通过夹具收敛", () => {
    const b = baseline(undefined, { classic: { minSteps: 8 } });
    // 无锚点（L2 不判）：classic 退化 30 不抬锚（未通过），swiss 通过收敛 20
    const r = evaluatePptRun([fx("classic", false, 30), fx("swiss", true, 20)], b);
    expect(r.nextBaseline.perStyle?.classic.minSteps).toBe(8);
    expect(r.nextBaseline.perStyle?.swiss.minSteps).toBe(20);
  });

  it("R2：违规红 run 不推进任何锚点（含 L3 perStyle）", () => {
    const b = baseline(1.0, { classic: { minSteps: 8 } });
    // 12 夹具掉 2 个（L2 红）+ classic 步数 20（若推进将收紧尖峰锚）
    const fixtures = [
      fx("classic", true, 20),
      ...Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 10, 10)),
    ];
    const r = evaluatePptRun(fixtures, b);
    expect(r.violations.length).toBeGreaterThan(0);
    // 红 run：锚点整体原样（classic 保持 8 而非 20，swiss 不新增）
    expect(r.nextBaseline.perStyle?.classic.minSteps).toBe(8);
    expect(r.nextBaseline.perStyle?.swiss).toBeUndefined();
  });

  it("R2：违规红 run 不推进任何锚点（含 L3 perStyle）", () => {
    const b = baseline(1.0, { classic: { minSteps: 8 } });
    // 12 夹具掉 2 个（红）+ classic 步数 20（超尖峰线但不影响判定优先级）
    const fixtures = [
      fx("classic", true, 20),
      ...Array.from({ length: 12 }, (_, i) => fx(`s${i}`, i < 10, 10)),
    ];
    const r = evaluatePptRun(fixtures, b);
    expect(r.violations.length).toBeGreaterThan(0);
    // 红 run：perStyle 锚不收紧（classic 保持 8 而非 20）
    expect(r.nextBaseline.perStyle?.classic.minSteps).toBe(8);
  });
});
