/**
 * 自愈闭环上限与遥测（纯逻辑，无 node 依赖——prompt 与 server 共享单源）：
 *
 * check 失败 → 修复 → 重试是自愈闭环。无上限时「死循环修不好」会烧轮次：
 * - 上限显式常量（本地校验毫秒级成本低，上限宽配 3 次）；
 * - prompt 注入同一常量生成的指令段（单源，改常量 prompt 自动同步）；
 * - 超限后指令：停下汇报已尝试修复与剩余 issues，交用户决策（非硬失败）；
 * - 遥测：按工作区记录 check 失败 / 自愈重试计数（只记次数不记内容），
 *   经 status 动作投影；Tier-B eval 的自愈重试次数与遥测同源
 *   （都来自 check 工具调用流，见 evals/tierBGates.ts countHealRetries）。
 */

/** 自愈重试上限：同一 check 工具的非首次重调超过该次数即应停下求助 */
export const SELF_HEAL_RETRY_LIMIT = 3;

/** 超限后注入 prompt 的求助指令（常量同源生成） */
export function selfHealPromptSection(): string {
  return [
    `**自愈闭环上限（硬规则）**：同一个 check 工具（design_canvas_check / design_system_check）的「修复后再验」重试累计不得超过 ${SELF_HEAL_RETRY_LIMIT} 次。`,
    `超过 ${SELF_HEAL_RETRY_LIMIT} 次仍有 problems 时，**必须停止修复循环**：向用户汇报已尝试的修复方式与剩余 issues 清单，征询处理决策（改设计 / 放宽校验预期 / 人工介入），不得继续盲改。`,
  ].join("\n");
}

/** 单工作区自愈遥测计数（进程内，只记次数不记内容） */
export interface HealStats {
  /** check 调用总次数（含首次） */
  checkCalls: number;
  /** check 红的次数 */
  failedChecks: number;
  /** 修复后再验次数（自愈重试口径与 Tier-B eval 同源：checkCalls - 首次） */
  healRetries: number;
  /** 是否已超限（累计红超过 SELF_HEAL_RETRY_LIMIT） */
  overLimit: boolean;
}

const counters = new Map<string, HealStats>();

function emptyStats(): HealStats {
  return { checkCalls: 0, failedChecks: 0, healRetries: 0, overLimit: false };
}

/**
 * 记录一次 check 结果（tools 层的 check 工具执行时调用）。
 *
 * 口径说明（与 prompt 指令段「累计不得超过」一致）：failedChecks 是工作区
 * 全生命周期的**累计**红次数，不按连续段清零——跨多次用户轮次也累计。
 * check 全绿只复位 overLimit（新闭环起步），failedChecks 保留供遥测；
 * overLimit 表示累计红已超上限，应停下求助。
 */
export function recordCheckOutcome(workspaceDir: string, problems: number): HealStats {
  const key = workspaceDir;
  const stats = counters.get(key) ?? emptyStats();
  stats.checkCalls += 1;
  if (problems === 0) {
    // 全绿：自愈闭环终结，复位超限信号；累计红保留（遥测口径，不连续清零）
    stats.overLimit = false;
    stats.healRetries = Math.max(0, stats.checkCalls - 1);
    counters.set(key, stats);
    return { ...stats };
  }
  stats.failedChecks += 1;
  stats.healRetries = Math.max(0, stats.checkCalls - 1);
  stats.overLimit = stats.failedChecks > SELF_HEAL_RETRY_LIMIT;
  counters.set(key, stats);
  return { ...stats };
}

/** 读取工作区自愈遥测（无记录返回零值） */
export function getHealStats(workspaceDir: string): HealStats {
  return { ...(counters.get(workspaceDir) ?? emptyStats()) };
}

/**
 * 自愈重试次数口径（单源，Tier-B eval 的 countHealRetries 复用本函数）：
 * 首个 check 是初始校验，其后每次 check 重调均为「修复后再验」——
 * healRetries = max(0, check 调用总数 - 1)，canvas / 设计系统两侧分别计数取和。
 * 注：连续多次全绿也会计入（简化口径，文档已声明），超限判定不消费此字段。
 */
export function countHealRetries(metric: {
  canvasCheckCalls?: number;
  systemCheckCalls?: number;
}): number {
  const canvas = Math.max(0, (metric.canvasCheckCalls ?? 0) - ((metric.canvasCheckCalls ?? 0) > 0 ? 1 : 0));
  const system = Math.max(0, (metric.systemCheckCalls ?? 0) - ((metric.systemCheckCalls ?? 0) > 0 ? 1 : 0));
  return canvas + system;
}
