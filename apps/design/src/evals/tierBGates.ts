/**
 * Tier-B 评估闸门（纯函数层，无 Key 也可测）——design 版。
 *
 * 对齐 analytics / ppt 的 tierBGates 分层语义：
 * - L1 结构成功：每夹具硬断言（design_canvas_check + design_system_check
 *   全绿 problems === 0），留在真模型测试内；
 * - L2 合规率闸门：本轮 passRate 不得低于**黄金锚点**（历史最优 passRate）
 *   超容差——对比锚点而非上一次 run，防慢退化棘轮下滑；
 * - L3 轨迹闸门：单夹具步数 / token / 自愈重试次数超基线倍数即红。
 *
 * 自愈重试口径：单源复用 server/selfHeal.ts 的 countHealRetries（首个 check
 * 是初始校验，其后均为修复再验，canvas / 设计系统两侧取和）。
 */

import { countHealRetries } from "../server/selfHeal";

/** 浮点容差：合规率边界比较的 epsilon 硬化 */
const RATE_EPSILON = 1e-9;

/** 合规率较黄金锚点最大允许下降（5pt，与 analytics / ppt 同口径） */
export const PASS_RATE_DROP_TOLERANCE = 0.05;

/**
 * 失败配额（对齐 ppt 评审 R1）：比例容差在小夹具数下被量化吞掉——
 * design 仅 3 夹具，单夹具失败 = 33pt 降幅必红，单夹具 flake 永红。
 * 以失败配额表达：ceil(总数 × 容差)，ceil(3×0.05)=1 → 单夹具 flake 不红。
 */
export function failureQuotaOf(total: number): number {
  return Math.max(0, Math.ceil(total * PASS_RATE_DROP_TOLERANCE - 1e-9));
}

/** 单夹具步数超基线（上一次通过 run）倍数阈值，超过即红 */
export const STEPS_SPIKE_MULTIPLIER = 2;

/** 单夹具 token 总量（prompt + completion）超基线倍数阈值，超过即红 */
export const TOKEN_SPIKE_MULTIPLIER = 2;

/** 单夹具自愈重试次数超基线倍数阈值，超过即红 */
export const HEAL_RETRY_SPIKE_MULTIPLIER = 2;

export interface DesignGateMetric {
  steps: number;
  /** 工具调用总数（轨迹观测面，不进闸门阈值） */
  toolCalls?: number;
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  /** design_canvas_check 调用总数 */
  canvasCheckCalls: number;
  /** design_system_check 调用总数 */
  systemCheckCalls: number;
}

export interface DesignRunSummary {
  passRate: number;
  /** 历史最优合规率（黄金锚点）；旧版 summary 无此字段时回退 passRate */
  bestPassRate?: number;
}

export { countHealRetries };

/**
 * L2 合规率闸门：本轮 passRate 不得低于黄金锚点减容差。
 * @throws 下降超容差时抛错（消息含锚点 / 本轮 / 下降幅度）
 */
export function assertPassRateWithinTolerance(currentPassRate: number, golden: DesignRunSummary): void {
  const goldenRate = golden.bestPassRate ?? golden.passRate;
  const drop = goldenRate - currentPassRate;
  if (drop > PASS_RATE_DROP_TOLERANCE + RATE_EPSILON) {
    throw new Error(
      `终态合规率较黄金锚点下降 ${(drop * 100).toFixed(1)}pt（阈值 ${PASS_RATE_DROP_TOLERANCE * 100}pt）：` +
        `锚点 ${goldenRate.toFixed(3)} → 本轮 ${currentPassRate.toFixed(3)}。` +
        `若为模型正常波动或刻意模型切换，请人工更新基线（见 README 基线更新流程）`,
    );
  }
}

/**
 * L3 轨迹闸门：单夹具步数 / token / 自愈重试次数较基线尖峰即红。
 * 基线缺失（首次运行该夹具）或字段缺失时静默通过（无锚不判）。
 * @returns null = 通过；字符串 = 违规描述（供上层断言消息）
 */
export function findTrajectoryViolation(
  current: DesignGateMetric,
  baseline: DesignGateMetric,
): string | null {
  if (baseline.steps > 0 && current.steps > baseline.steps * STEPS_SPIKE_MULTIPLIER) {
    return `步数尖峰：基线 ${baseline.steps} → 本轮 ${current.steps}（>${STEPS_SPIKE_MULTIPLIER}×）`;
  }
  const baselineTokens = tokenTotal(baseline);
  const currentTokens = tokenTotal(current);
  if (
    baselineTokens !== null &&
    currentTokens !== null &&
    currentTokens > baselineTokens * TOKEN_SPIKE_MULTIPLIER
  ) {
    return `token 尖峰：基线 ${baselineTokens} → 本轮 ${currentTokens}（>${TOKEN_SPIKE_MULTIPLIER}×）`;
  }
  const baselineHeal = countHealRetries(baseline);
  const currentHeal = countHealRetries(current);
  if (baselineHeal > 0 && currentHeal > baselineHeal * HEAL_RETRY_SPIKE_MULTIPLIER) {
    return `自愈重试尖峰：基线 ${baselineHeal} → 本轮 ${currentHeal}（>${HEAL_RETRY_SPIKE_MULTIPLIER}×）`;
  }
  return null;
}

function tokenTotal(m: DesignGateMetric): number | null {
  if (m.totalPromptTokens === undefined || m.totalCompletionTokens === undefined) return null;
  return m.totalPromptTokens + m.totalCompletionTokens;
}

/** 汇总落盘：黄金锚点 = max(旧锚点, 本轮)——只升不降，杜绝棘轮下滑 */
export function nextGoldenSummary(
  prev: DesignRunSummary | undefined,
  currentPassRate: number,
): DesignRunSummary {
  const goldenRate = Math.max(prev?.bestPassRate ?? 0, prev?.passRate ?? 0, currentPassRate);
  return { passRate: currentPassRate, bestPassRate: goldenRate };
}
