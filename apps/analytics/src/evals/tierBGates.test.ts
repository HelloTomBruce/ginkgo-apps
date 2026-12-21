import { describe, it, expect } from "vitest";
import {
  PASS_RATE_DROP_TOLERANCE,
  STEPS_SPIKE_MULTIPLIER,
  TOKEN_SPIKE_MULTIPLIER,
  assertPassRateWithinTolerance,
  findTrajectoryViolation,
  nextGoldenSummary,
  type GateMetric,
  type RunSummary,
} from "./tierBGates";

/** 无 Key 环境常跑：闸门判定逻辑的回归基线（真模型测试只做装配，判定语义在此锁定） */
describe("tierBGates 纯函数闸门", () => {
  describe("assertPassRateWithinTolerance（L2 合规率闸门）", () => {
    it("锚点内通过：1.00 → 0.96（降 4pt < 5pt）", () => {
      expect(() => assertPassRateWithinTolerance(0.96, { passRate: 0.5, bestPassRate: 1.0 })).not.toThrow();
    });

    it("容差边界恰好通过：1.00 → 0.95（降 5pt = 阈值，不超）", () => {
      expect(() =>
        assertPassRateWithinTolerance(1.0 - PASS_RATE_DROP_TOLERANCE, {
          passRate: 1.0,
          bestPassRate: 1.0,
        }),
      ).not.toThrow();
    });

    it("超容差即红：1.00 → 0.94（降 6pt），消息含锚点与本轮值", () => {
      expect(() => assertPassRateWithinTolerance(0.94, { passRate: 0.94, bestPassRate: 1.0 })).toThrowError(
        /锚点 1\.000 → 本轮 0\.940/,
      );
    });

    it("旧版 summary 无 bestPassRate 字段时回退 passRate 作锚点", () => {
      expect(() => assertPassRateWithinTolerance(0.5, { passRate: 1.0 })).toThrowError(/锚点 1\.000/);
      expect(() => assertPassRateWithinTolerance(0.96, { passRate: 1.0 })).not.toThrow();
    });

    it("黄金锚点防棘轮下滑：连续小降最终触红（每次对比历史最优而非上次）", () => {
      // 历史最优 1.0；本轮哪怕上轮 0.96「看着只降一点」，本轮 0.94 仍对 1.0 判红
      expect(() => assertPassRateWithinTolerance(0.94, { passRate: 0.96, bestPassRate: 1.0 })).toThrow();
    });
  });

  describe("findTrajectoryViolation（L3 轨迹闸门）", () => {
    it("无基线（首次运行）静默通过", () => {
      const current: GateMetric = { steps: 9, totalPromptTokens: 50_000, totalCompletionTokens: 5_000 };
      expect(findTrajectoryViolation(current, { steps: 0 })).toBeNull();
    });

    it("基线字段缺失（旧记录无 token）只判步数不误报", () => {
      const baseline: GateMetric = { steps: 6 };
      const current: GateMetric = { steps: 7, totalPromptTokens: 999_999, totalCompletionTokens: 99_999 };
      expect(findTrajectoryViolation(current, baseline)).toBeNull();
    });

    it(`步数超 ${STEPS_SPIKE_MULTIPLIER}× 即红：6 → 13`, () => {
      expect(findTrajectoryViolation({ steps: 13 }, { steps: 6 })).toMatch(/步数尖峰/);
    });

    it(`步数恰在 ${STEPS_SPIKE_MULTIPLIER}× 内通过：6 → 12`, () => {
      expect(findTrajectoryViolation({ steps: 12 }, { steps: 6 })).toBeNull();
    });

    it(`token 总量超 ${TOKEN_SPIKE_MULTIPLIER}× 即红`, () => {
      const baseline: GateMetric = { steps: 6, totalPromptTokens: 10_000, totalCompletionTokens: 1_000 };
      const current: GateMetric = { steps: 6, totalPromptTokens: 21_000, totalCompletionTokens: 2_100 };
      expect(findTrajectoryViolation(current, baseline)).toMatch(/token 尖峰/);
    });

    it("token 在阈值内通过", () => {
      const baseline: GateMetric = { steps: 6, totalPromptTokens: 10_000, totalCompletionTokens: 1_000 };
      const current: GateMetric = { steps: 6, totalPromptTokens: 20_000, totalCompletionTokens: 2_000 };
      expect(findTrajectoryViolation(current, baseline)).toBeNull();
    });
  });

  describe("nextGoldenSummary（锚点只升不降）", () => {
    it("本轮更高则锚点上移", () => {
      const next: RunSummary = nextGoldenSummary({ passRate: 0.9, bestPassRate: 0.9 }, 1.0);
      expect(next).toEqual({ passRate: 1.0, bestPassRate: 1.0 });
    });

    it("本轮更低则锚点保持历史最优（棘轮防护落盘侧）", () => {
      const next: RunSummary = nextGoldenSummary({ passRate: 1.0, bestPassRate: 1.0 }, 0.9);
      expect(next).toEqual({ passRate: 0.9, bestPassRate: 1.0 });
    });

    it("首次运行（无历史）锚点 = 本轮", () => {
      expect(nextGoldenSummary(undefined, 0.9)).toEqual({ passRate: 0.9, bestPassRate: 0.9 });
    });

    it("旧版 summary 无 bestPassRate 时按 passRate 兜底", () => {
      const next: RunSummary = nextGoldenSummary({ passRate: 1.0 }, 0.96);
      expect(next).toEqual({ passRate: 0.96, bestPassRate: 1.0 });
    });
  });
});
