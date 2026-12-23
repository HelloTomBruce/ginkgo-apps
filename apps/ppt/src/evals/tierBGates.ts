/**
 * Tier B 评估闸门（纯函数层，无 Key 环境常跑）——ppt 版（架构对齐 P2，照搬
 * analytics tierBGates 模式）。
 *
 * 背景：判定逻辑原先分散在 tier-b.real-model.test.ts 的逐夹具硬断言与
 * baselines 落盘里，聚合级闸门（通过率棘轮 / 轨迹尖峰）不存在——无 Key 环境
 * （CI 默认）整组跳过，判定语义改坏了无人知。本模块把判定抽为纯函数 + 显式
 * 命名常量，单测在无 Key 环境常跑（tierBGates.test.ts），真模型测试只做装配。
 *
 * 分层语义：
 * - L1 结构成功：每夹具硬断言（spec 落盘/校验/风格匹配/编译/双产物），留在
 *   真模型测试内（ppt 特有的确定性断言面）；
 * - L2 合规率闸门：本轮 12 夹具通过率不得低于**黄金锚点**（历史最优）超容差
 *   ——对比锚点而非上一次 run，防慢退化棘轮（每次降一点、每次都绿）；
 * - L3 轨迹闸门：单风格步数超基线最小值倍数即红（尖峰检测；token 量级大，
 *   只看步数——compile_deck 确定性秒级，步数是主要成本代理）。
 */

/** 浮点容差：合规率边界比较的 epsilon 硬化 */
const RATE_EPSILON = 1e-9;

/** 合规率较黄金锚点最大允许下降（5pt，沿用 analytics 既有口径） */
export const PASS_RATE_DROP_TOLERANCE = 0.05;

/** 单风格步数超基线最小值倍数阈值，超过即红 */
export const STEPS_SPIKE_MULTIPLIER = 2;

export interface PptFixtureMetric {
  style: string;
  passed: boolean;
  steps: number;
}

/** 基线持久化状态（与 baselines/<model>.json 的 runs 环共存，同文件分字段） */
export interface PptBaselineState {
  /** 历史最优 run 通过率（黄金锚点） */
  bestPassRate?: number;
  /** 每风格历史最小步数（通过 run 才更新，防退化 run 棘轮上抬基线） */
  perStyle?: Record<string, { minSteps: number }>;
}

export interface GateViolation {
  code: "pass-rate-drop" | "steps-spike";
  detail: string;
}

export interface GateEvaluation {
  violations: GateViolation[];
  passRate: number;
  /** 闸门通过后的基线状态（调用方写回 baselines 文件） */
  nextBaseline: PptBaselineState;
}

export function evaluatePptRun(
  fixtures: readonly PptFixtureMetric[],
  baseline: PptBaselineState,
): GateEvaluation {
  const violations: GateViolation[] = [];
  const total = fixtures.length;
  const passed = fixtures.filter((f) => f.passed).length;
  const passRate = total === 0 ? 1 : passed / total;

  // L2：合规率棘轮（黄金锚点）
  if (
    typeof baseline.bestPassRate === "number" &&
    passRate < baseline.bestPassRate - PASS_RATE_DROP_TOLERANCE - RATE_EPSILON
  ) {
    violations.push({
      code: "pass-rate-drop",
      detail: `通过率 ${passRate.toFixed(3)} 较黄金锚点 ${baseline.bestPassRate.toFixed(3)} 下降超容差 ${PASS_RATE_DROP_TOLERANCE}`,
    });
  }

  // L3：轨迹尖峰（有基线最小值且 > 0 才判；首轮无锚点不红）
  for (const f of fixtures) {
    const anchor = baseline.perStyle?.[f.style]?.minSteps;
    if (typeof anchor === "number" && anchor > 0 && f.steps > anchor * STEPS_SPIKE_MULTIPLIER) {
      violations.push({
        code: "steps-spike",
        detail: `${f.style}: steps ${f.steps} 超基线最小值 ${anchor} 的 ${STEPS_SPIKE_MULTIPLIER} 倍`,
      });
    }
  }

  // 基线推进：锚点只升不降；每风格最小步数仅在通过 run 上收敛（退化 run 不抬锚）
  const nextBaseline: PptBaselineState = {
    bestPassRate: Math.max(baseline.bestPassRate ?? 0, passRate) || undefined,
    perStyle: { ...(baseline.perStyle ?? {}) },
  };
  for (const f of fixtures) {
    if (!f.passed) continue;
    const prev = nextBaseline.perStyle?.[f.style];
    nextBaseline.perStyle = {
      ...nextBaseline.perStyle,
      [f.style]: { minSteps: Math.min(prev?.minSteps ?? Number.POSITIVE_INFINITY, f.steps) },
    };
  }

  return { violations, passRate, nextBaseline };
}
