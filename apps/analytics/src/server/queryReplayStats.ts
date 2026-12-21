import path from "node:path";
import { createJsonRmw, warnJsonRmwFailure, type JsonRmw } from "./jsonRmw";
import { resolveAnalyticsStorageDirs } from "./storage";

/**
 * 查询重放重试遥测（计数面，plan.md Task 12 实跑修正版）。
 *
 * 背景：刷新重放是 compute-only 确定性通道（零 LLM）。T12 原案「报错回灌 LLM
 * 修正」与该基石冲突（成本/延迟/Key 依赖/重放确定性），实跑修正为：执行层
 * 瞬时故障（连接抖动/超时/锁冲突）**原样重试一次**（确定性，无 LLM）+ 本模块
 * 计数。字段名级 SQL 重写同样不做（表名提取脆弱，属基座 datasources 能力位）。
 *
 * 键语义（只记次数，**不记录查询内容**）：
 * - retries   触发重试的次数（首次执行抛错后进入第二次尝试）
 * - repaired  重试成功次数（瞬时故障被消化）
 * - exhausted 重试后仍失败次数（转入既有降级语义：组件 stale / 整体 replay-failed）
 * 重试有效率 = repaired / (repaired + exhausted)。
 *
 * 存储：共享 jsonRmw 原语（写队列串行化，评审 Required 1 修复）；定位纯增强面
 * ——读降级空表，写失败仅告警，绝不阻塞刷新链路。
 */
export interface ReplayStats {
  retries: number;
  repaired: number;
  exhausted: number;
  updatedAt?: number;
}

const KEYS = ["retries", "repaired", "exhausted"] as const;
type StatKey = (typeof KEYS)[number];

const store: JsonRmw<ReplayStats> = createJsonRmw<ReplayStats>({
  fileName: "query-replay-stats.json",
  defaultDir: () => path.join(resolveAnalyticsStorageDirs().dataDir, "usage"),
  empty: () => ({ retries: 0, repaired: 0, exhausted: 0 }),
  reviver: (raw) => {
    const rec = raw as ReplayStats;
    const stats: ReplayStats = { retries: 0, repaired: 0, exhausted: 0 };
    for (const key of KEYS) {
      if (typeof rec[key] === "number" && Number.isFinite(rec[key])) stats[key] = rec[key];
    }
    stats.updatedAt = rec.updatedAt;
    return stats;
  },
  logTag: "queryReplayStats",
});

function bump(key: StatKey, dir?: string): Promise<void> {
  return store.update((state) => {
    state[key] += 1;
    state.updatedAt = Date.now();
    return state;
  }, dir);
}

export function recordReplayRetry(dir?: string): Promise<void> {
  return bump("retries", dir).catch((err) => warnJsonRmwFailure("queryReplayStats", "retries 计数", err));
}

export function recordReplayRepaired(dir?: string): Promise<void> {
  return bump("repaired", dir).catch((err) => warnJsonRmwFailure("queryReplayStats", "repaired 计数", err));
}

export function recordReplayExhausted(dir?: string): Promise<void> {
  return bump("exhausted", dir).catch((err) => warnJsonRmwFailure("queryReplayStats", "exhausted 计数", err));
}

export async function getReplayStats(dir?: string): Promise<ReplayStats> {
  return store.read(dir);
}
