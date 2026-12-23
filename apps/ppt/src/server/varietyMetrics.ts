/**
 * 版式分布多样性度量（P5 闭环）：量化松绑/赋能是否真的提升了产出多样性——
 * variety.test 以此断言（样本 deck 的版式分布熵下限），防"矫枉过正"与
 * "松绑无效"两个方向的静默失败。
 *
 * 熵口径：Shannon 熵归一化（H / log2(种类数)∈[0,1]）——1 = 均匀分布，
 * 0 = 全部同版式。连页重复惩罚：连续相同版式的 run 数越多熵越低，天然覆盖
 * "连续同版式 ≤2" 的设计纪律。
 */
import type { SlideSpec } from "../pptSpec";

export interface VarietyReport {
  /** 版式种类数 */
  distinct: number;
  /** 总页数 */
  total: number;
  /** 归一化 Shannon 熵（0-1；越大越多样） */
  entropy: number;
  /** 最长连续同版式 run */
  maxRun: number;
}

export function layoutVariety(spec: Pick<SlideSpec, "pages">): VarietyReport {
  const layouts = spec.pages.map((p) => p.layout as string);
  const total = layouts.length;
  const counts = new Map<string, number>();
  for (const l of layouts) counts.set(l, (counts.get(l) ?? 0) + 1);
  const distinct = counts.size;

  let entropy = 0;
  if (total > 0 && distinct > 1) {
    for (const c of counts.values()) {
      const p = c / total;
      entropy -= p * Math.log2(p);
    }
    entropy /= Math.log2(distinct);
  }

  let maxRun = 0;
  let run = 0;
  let prev = "";
  for (const l of layouts) {
    run = l === prev ? run + 1 : 1;
    prev = l;
    maxRun = Math.max(maxRun, run);
  }

  return { distinct, total, entropy, maxRun };
}

/** 多样性达标判定（阈值显式命名，variety.test 消费）：
 * ≥6 页的 deck：种类 ≥4、熵 ≥0.6、最长连跑 ≤2 */
export const VARIETY_MIN_PAGES = 6;
export const VARIETY_MIN_DISTINCT = 4;
export const VARIETY_MIN_ENTROPY = 0.6;
export const VARIETY_MAX_RUN = 2;

export function varietyViolations(spec: Pick<SlideSpec, "pages">): string[] {
  const r = layoutVariety(spec);
  const violations: string[] = [];
  if (r.total >= VARIETY_MIN_PAGES) {
    if (r.distinct < VARIETY_MIN_DISTINCT)
      violations.push(`版式种类 ${r.distinct} < ${VARIETY_MIN_DISTINCT}`);
    if (r.entropy < VARIETY_MIN_ENTROPY)
      violations.push(`版式分布熵 ${r.entropy.toFixed(2)} < ${VARIETY_MIN_ENTROPY}`);
    if (r.maxRun > VARIETY_MAX_RUN)
      violations.push(`最长连续同版式 ${r.maxRun} 页 > ${VARIETY_MAX_RUN}`);
  }
  return violations;
}
