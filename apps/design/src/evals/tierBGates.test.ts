// @vitest-environment node
/**
 * Tier-B 闸门纯函数回归（无 Key 常跑）：
 * 真模型测试（tier-b.real-model.test.ts）无 Key 时整组跳过，判定逻辑本身
 * 的覆盖落在本文件——容差语义 / 尖峰阈值 / 自愈重试口径改坏了也有人知。
 */
import { describe, it, expect } from "vitest";
import {
  countHealRetries,
  findTrajectoryViolation,
  assertPassRateWithinTolerance,
  failureQuotaOf,
  nextGoldenSummary,
  PASS_RATE_DROP_TOLERANCE,
} from "./tierBGates";

describe("failureQuotaOf 失败配额（小夹具数量化保护，O1）", () => {
  it("design 3 夹具：配额 1（单夹具 flake 不红）", () => {
    expect(failureQuotaOf(3)).toBe(1);
  });

  it("12 夹具：配额 1（与 ppt 同口径）；0 夹具配额 0", () => {
    expect(failureQuotaOf(12)).toBe(1);
    expect(failureQuotaOf(0)).toBe(0);
  });

  it("2 夹具：配额 1（50% 失败容忍仍按上限 1 计）", () => {
    expect(failureQuotaOf(2)).toBe(1);
  });
});

describe("countHealRetries 自愈重试口径", () => {
  it("零 check 调用 = 零自愈", () => {
    expect(countHealRetries({ canvasCheckCalls: 0, systemCheckCalls: 0 })).toBe(0);
  });

  it("单个 check 是初始校验，不计自愈", () => {
    expect(countHealRetries({ canvasCheckCalls: 1, systemCheckCalls: 0 })).toBe(0);
    expect(countHealRetries({ canvasCheckCalls: 0, systemCheckCalls: 1 })).toBe(0);
  });

  it("其后每次 check 重调记一次自愈（两侧取和）", () => {
    expect(countHealRetries({ canvasCheckCalls: 3, systemCheckCalls: 1 })).toBe(2);
    expect(countHealRetries({ canvasCheckCalls: 1, systemCheckCalls: 4 })).toBe(3);
  });
});

describe("assertPassRateWithinTolerance L2 合规率闸门", () => {
  it("等于黄金锚点全绿", () => {
    expect(() => assertPassRateWithinTolerance(1, { passRate: 1, bestPassRate: 1 })).not.toThrow();
  });

  it("小幅下降（容差内）放行", () => {
    expect(() => assertPassRateWithinTolerance(0.96, { passRate: 1, bestPassRate: 1 })).not.toThrow();
  });

  it("恰好压在容差边界不因 FP 抖动误红", () => {
    const boundary = 1 - PASS_RATE_DROP_TOLERANCE;
    expect(() => assertPassRateWithinTolerance(boundary, { passRate: 1, bestPassRate: 1 })).not.toThrow();
  });

  it("下降超容差抛错，消息含锚点与本轮值", () => {
    expect(() => assertPassRateWithinTolerance(0.5, { passRate: 1, bestPassRate: 1 })).toThrow(
      /锚点 1\.000 → 本轮 0\.500/,
    );
  });

  it("旧版 summary 无 bestPassRate 时回退 passRate", () => {
    expect(() => assertPassRateWithinTolerance(0.9, { passRate: 0.92 })).not.toThrow();
    expect(() => assertPassRateWithinTolerance(0.8, { passRate: 0.92 })).toThrow();
  });
});

describe("findTrajectoryViolation L3 轨迹闸门", () => {
  const base = { canvasCheckCalls: 1, systemCheckCalls: 0 };

  it("基线缺失字段时静默通过（无锚不判）", () => {
    expect(findTrajectoryViolation({ ...base, steps: 999 }, { ...base, steps: 0 })).toBeNull();
  });

  it("步数超基线 2× 即红", () => {
    expect(findTrajectoryViolation({ ...base, steps: 21 }, { ...base, steps: 10 })).toMatch(/步数尖峰/);
    expect(findTrajectoryViolation({ ...base, steps: 20 }, { ...base, steps: 10 })).toBeNull();
  });

  it("token 总量超基线 2× 即红", () => {
    const prev = { ...base, steps: 5, totalPromptTokens: 1000, totalCompletionTokens: 1000 };
    expect(
      findTrajectoryViolation(
        { ...base, steps: 5, totalPromptTokens: 4100, totalCompletionTokens: 100 },
        prev,
      ),
    ).toMatch(/token 尖峰/);
    expect(
      findTrajectoryViolation({ ...base, steps: 5, totalPromptTokens: 4000, totalCompletionTokens: 0 }, prev),
    ).toBeNull();
  });

  it("自愈重试超基线 2× 即红", () => {
    const prev = { ...base, steps: 5, canvasCheckCalls: 3 }; // 基线自愈 2
    expect(findTrajectoryViolation({ ...base, steps: 5, canvasCheckCalls: 7 }, prev)).toMatch(/自愈重试尖峰/); // 本轮自愈 6 > 4
    expect(findTrajectoryViolation({ ...base, steps: 5, canvasCheckCalls: 5 }, prev)).toBeNull(); // 本轮自愈 4，边界不红
  });
});

describe("nextGoldenSummary 黄金锚点棘轮", () => {
  it("锚点只升不降", () => {
    expect(nextGoldenSummary({ passRate: 0.8, bestPassRate: 1 }, 0.6)).toEqual({
      passRate: 0.6,
      bestPassRate: 1,
    });
  });

  it("首轮无锚点时锚点 = 本轮", () => {
    expect(nextGoldenSummary(undefined, 0.9)).toEqual({ passRate: 0.9, bestPassRate: 0.9 });
  });
});
