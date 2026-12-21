import path from "node:path";
import { createJsonRmw } from "./jsonRmw";

/**
 * 渲染成本预告与偏差遥测（plan-video.md Task 4）。
 *
 * 预告：帧总量 = 时长 × fps；区间耗时 = 帧数 × 每帧基准秒数区间（标定常量，
 * 首轮实测后校准）。区间（非点值）以吸收机器性能差异。
 *
 * 偏差遥测：实际耗时落在预告区间之外时分类计数（faster/within/slower），
 * 校准数据源（常量调整依据）。键 = jobId 去重（每作业只记一次），**不记录
 * 查询内容或工程路径**。
 *
 * 环境解析纪律：与 tools.resolveWorkspaceRoot 同款（GINKGO_HOME / GINKGO_DATA_DIR /
 * GINKGO_RESOLVED_HOME / cwd 兜底），保证遥测与工作区同一存储根。
 */

/** 默认帧率（HyperFrames 工程未显式声明时的行业常规值） */
export const DEFAULT_FPS = 30;
/** 每帧渲染耗时基准区间（秒/帧）——含合成 seek 与编码摊销；实测后校准 */
export const SECONDS_PER_FRAME_MIN = 0.8;
export const SECONDS_PER_FRAME_MAX = 2.5;

export interface RenderEstimate {
  durationSec: number;
  fps: number;
  frames: number;
  minSec: number;
  maxSec: number;
  /** 人类可读区间（工具结果直接可用） */
  human: string;
}

function humanDuration(sec: number): string {
  if (sec >= 60) return `${(sec / 60).toFixed(1)} 分钟`;
  return `${Math.round(sec)} 秒`;
}

/** 成本预告：durationSec（秒）+ fps → 帧总量 + 区间耗时（秒）+ 人类可读文案 */
export function estimateRenderCost(durationSec: number, fps = DEFAULT_FPS): RenderEstimate {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const frames = Math.max(1, Math.ceil(safeDuration * fps));
  const minSec = Math.round(frames * SECONDS_PER_FRAME_MIN);
  const maxSec = Math.round(frames * SECONDS_PER_FRAME_MAX);
  return {
    durationSec: safeDuration,
    fps,
    frames,
    minSec,
    maxSec,
    human: `${humanDuration(minSec)} ~ ${humanDuration(maxSec)}`,
  };
}

/** 偏差遥测存储（jsonRmw 串行化原语；dir 可注入供测试） */
export interface RenderEstimateStats {
  predictions: number;
  faster: number;
  withinRange: number;
  slower: number;
  /** 最近一次 实际/预告上限 比值（校准参考） */
  lastRatio?: number;
}

const statsStore = createJsonRmw<RenderEstimateStats>({
  fileName: "render-estimate-stats.json",
  defaultDir: () => {
    const explicit =
      process.env.GINKGO_HOME?.trim() ||
      process.env.GINKGO_DATA_DIR?.trim() ||
      process.env.GINKGO_RESOLVED_HOME?.trim();
    const root = explicit ? path.resolve(explicit) : process.cwd();
    return path.join(root, "data", "usage");
  },
  empty: () => ({ predictions: 0, faster: 0, withinRange: 0, slower: 0 }),
  reviver: (raw) => {
    const rec = raw as RenderEstimateStats;
    return rec && typeof rec.predictions === "number"
      ? (rec as RenderEstimateStats)
      : { predictions: 0, faster: 0, withinRange: 0, slower: 0 };
  },
  logTag: "renderEstimate",
});

/** jobId 去重（每作业的预告/结果只记一次；进程内 Set 即可——遥测非跨进程契约） */
const seenPredictions = new Set<string>();
const seenOutcomes = new Set<string>();

export function recordRenderPrediction(jobId: string, dir?: string): Promise<void> {
  if (seenPredictions.has(jobId)) return Promise.resolve();
  seenPredictions.add(jobId);
  return statsStore
    .update((s) => ({ ...s, predictions: s.predictions + 1 }), dir)
    .catch((err) => console.warn(`[renderEstimate] predictions 计数落盘失败:`, err));
}

/** 实际落区间分类：faster（快于下限）/ withinRange / slower（超上限，标定偏乐观） */
export function recordRenderOutcome(
  jobId: string,
  actualSec: number,
  predictedMaxSec: number | undefined,
  minSec?: number,
  dir?: string,
): Promise<void> {
  if (seenOutcomes.has(jobId) || !Number.isFinite(actualSec) || actualSec <= 0) return Promise.resolve();
  seenOutcomes.add(jobId);
  const ratio = predictedMaxSec ? actualSec / predictedMaxSec : undefined;
  return statsStore
    .update((s) => {
      const next = { ...s };
      const min =
        minSec ??
        (predictedMaxSec ? predictedMaxSec / (SECONDS_PER_FRAME_MAX / SECONDS_PER_FRAME_MIN) : undefined);
      if (min != null && actualSec < min) next.faster += 1;
      else if (predictedMaxSec != null && actualSec <= predictedMaxSec) next.withinRange += 1;
      else next.slower += 1;
      if (ratio != null && Number.isFinite(ratio)) next.lastRatio = Number(ratio.toFixed(3));
      return next;
    }, dir)
    .catch((err) => console.warn(`[renderEstimate] outcome 计数落盘失败:`, err));
}

export async function getRenderEstimateStats(dir?: string): Promise<RenderEstimateStats> {
  return statsStore.read(dir);
}
