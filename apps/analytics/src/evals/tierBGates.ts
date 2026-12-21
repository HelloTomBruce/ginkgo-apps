/**
 * Tier-B 评估闸门（纯函数层，无 Key 也可测）。
 *
 * 背景：闸门判定逻辑原先内联在 tier-b.real-model.test.ts 的 run 级汇总里，
 * 无 Key 环境（CI 默认）整组跳过——判定逻辑本身零覆盖，容差语义改坏了也
 * 无人知。本模块把判定抽为纯函数 + 显式命名常量，单测在无 Key 环境常跑
 * （tierBGates.test.ts），真模型测试只做装配。
 *
 * 分层语义（与 plan.md Task 1 对齐）：
 * - L1 结构成功：每题硬断言（看板产出 + schema 解析），留在真模型测试内；
 * - L2 合规率闸门：本轮 passRate 不得低于**黄金锚点**（历史最优 passRate）
 *   超容差——对比锚点而非上一次 run，防止慢退化棘轮下滑（每次降一点、
 *   每次都绿、最终大幅劣化从未红过）；
 * - L3 轨迹闸门：单题步数 / token 超基线倍数即红（尖峰检测，慢爬升由
 *   预算闸门兜底）。
 */

/** 浮点容差：合规率边界比较的 epsilon 硬化（1 - 0.95 这类边界值不因 FP 抖动误红） */
const RATE_EPSILON = 1e-9;

/** 合规率较黄金锚点最大允许下降（5pt；比 plan 初稿的 10pt 严，沿用 WS-13 既有口径） */
export const PASS_RATE_DROP_TOLERANCE = 0.05;

/** 单题步数超基线（上一次通过 run）倍数阈值，超过即红 */
export const STEPS_SPIKE_MULTIPLIER = 2;

/** 单题 token 总量（prompt + completion）超基线倍数阈值，超过即红 */
export const TOKEN_SPIKE_MULTIPLIER = 2;

export interface GateMetric {
  steps: number;
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
}

export interface RunSummary {
  passRate: number;
  /** 历史最优合规率（黄金锚点）；旧版 summary 无此字段时回退 passRate */
  bestPassRate?: number;
}

/**
 * L2 合规率闸门：本轮 passRate 不得低于黄金锚点减容差。
 * @throws 下降超容差时抛错（消息含锚点 / 本轮 / 下降幅度，供人工判断是否更新基线）
 */
export function assertPassRateWithinTolerance(currentPassRate: number, golden: RunSummary): void {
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
 * L3 轨迹闸门：单题步数 / token 较基线尖峰即红。基线缺失（首次运行该题）
 * 或字段缺失时静默通过（无锚不判）。
 * @returns null = 通过；字符串 = 违规描述（供上层断言消息）
 */
export function findTrajectoryViolation(current: GateMetric, baseline: GateMetric): string | null {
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
  return null;
}

function tokenTotal(m: GateMetric): number | null {
  if (m.totalPromptTokens === undefined || m.totalCompletionTokens === undefined) return null;
  return m.totalPromptTokens + m.totalCompletionTokens;
}

/** 汇总落盘：黄金锚点 = max(旧锚点, 本轮)——只升不降，杜绝棘轮下滑 */
export function nextGoldenSummary(prev: RunSummary | undefined, currentPassRate: number): RunSummary {
  const goldenRate = Math.max(prev?.bestPassRate ?? 0, prev?.passRate ?? 0, currentPassRate);
  return { passRate: currentPassRate, bestPassRate: goldenRate };
}
