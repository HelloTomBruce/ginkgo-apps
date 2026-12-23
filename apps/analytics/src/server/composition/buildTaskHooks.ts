import type { AppTaskFinishEvent } from "@ginkgolab/app-sdk";
import { countComponentOccurrences, incrementComponentUsage } from "../componentUsage";
import { extractPlanMethods } from "../planExtractor";

/**
 * 任务收尾钩子（AppServerContract.onTaskFinish，原 server/index.ts 内联逻辑
 * Phase 1 / T1.1 迁入）：plan 阶段从最终文本提取结构化 methods，登记为
 * pendingPlan；全模式组件使用计数（T9 遥测计数面，键 = 组件名不打内容）。
 */
export function buildTaskHooks() {
  return async function onTaskFinish(event: AppTaskFinishEvent): Promise<void> {
    const { sessionId, mode, finalText, sessions } = event;
    if (mode !== "plan" && finalText) {
      try {
        const names = countComponentOccurrences(finalText);
        if (names.length > 0) {
          await incrementComponentUsage(names);
          console.log(`[analytics:usage] components=${names.join(",")}`);
        }
      } catch {
        /* 遥测绝不阻塞任务收尾 */
      }
    }
    if (mode !== "plan" || !sessionId || !sessions) return;
    const planIds = extractPlanMethods(finalText ?? "");
    if (planIds.length > 0) {
      await sessions.updateContext(sessionId, { pendingPlan: { methodIds: planIds } }).catch(() => {});
    }
  };
}
