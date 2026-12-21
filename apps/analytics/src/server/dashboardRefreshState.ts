import { createJsonRmw, warnJsonRmwFailure, type JsonRmw } from "./jsonRmw";
import { resolveAnalyticsStorageDirs } from "./storage";

/**
 * 活看板刷新状态旁路存储（本仓自治，不动基座 DashboardRecord 契约类型）。
 *
 * 背景：`DashboardRecord` / `DashboardSummary` 是平台契约类型
 * （@ginkgolab/components/dashboard），刷新失败留痕不能靠给平台类型加字段
 * （plan 原则 3：本仓自治）。因此状态落**旁路文件** `<dashboardsDir>/
 * refresh-state.json`（id → 状态），由 REST 投影层合并输出——记录文件零改动、
 * 旧记录零迁移，投影只增不改既有语义。
 *
 * 状态语义（OQ2 拍板的最小面）：
 * - "ok"      上次刷新全部组件回填成功
 * - "partial" 刷新成功但部分组件 stale（数据部分未更新）
 * - "failed"  上次刷新整体失败（重放失败/源不可用）——数据保持原样，这正是
 *             此前完全无痕的静默失败，本模块的核心消除对象
 * - 无条目    从未刷新（无徽标）
 *
 * 生命周期（评审 Consider 1）：upsert（新捕获=新数据）重置为 ok；remove
 * 清理条目（防孤儿无界增长）——见 httpRoutes 对应路由。
 *
 * 存储：共享 jsonRmw 原语（写队列串行化，评审 Required 1 修复）。定位增强面：
 * 读失败静默降级为无状态，写失败仅告警，绝不阻塞看板主链路。
 */
export type DashboardRefreshStatus = "ok" | "partial" | "failed";

interface RefreshStateEntry {
  status: DashboardRefreshStatus;
  at: number;
}

interface RefreshStateFile {
  states: Record<string, RefreshStateEntry>;
}

const store: JsonRmw<RefreshStateFile> = createJsonRmw<RefreshStateFile>({
  fileName: "refresh-state.json",
  defaultDir: () => resolveAnalyticsStorageDirs().dashboardsDir,
  empty: () => ({ states: {} }),
  reviver: (raw) => {
    const rec = raw as RefreshStateFile;
    return rec && typeof rec.states === "object" && rec.states ? rec : { states: {} };
  },
  logTag: "dashboardRefreshState",
});

function warn(action: string, err: unknown): void {
  warnJsonRmwFailure("dashboardRefreshState", action, err);
}

/** 读单条状态；任何异常（无文件/损坏）→ undefined，不阻塞主链路 */
export async function getRefreshStatus(
  id: string,
  dir?: string,
): Promise<DashboardRefreshStatus | undefined> {
  return (await store.read(dir)).states[id]?.status;
}

/** 批量读（list 投影一次读盘）；异常 → 空表 */
export async function getRefreshStatusMap(dir?: string): Promise<Record<string, DashboardRefreshStatus>> {
  const states = (await store.read(dir)).states;
  const out: Record<string, DashboardRefreshStatus> = {};
  for (const [id, entry] of Object.entries(states)) out[id] = entry.status;
  return out;
}

/** 写状态；写失败仅告警不抛出（状态是增强面，落盘失败不应让刷新请求本身失败） */
export async function setRefreshStatus(
  id: string,
  status: DashboardRefreshStatus,
  dir?: string,
): Promise<void> {
  try {
    await store.update((state) => {
      state.states[id] = { status, at: Date.now() };
      return state;
    }, dir);
  } catch (err) {
    warn(`状态落盘（${id} → ${status}）`, err);
  }
}

/** 清理条目（看板删除时调用，防孤儿无界增长）；写失败仅告警 */
export async function clearRefreshStatus(id: string, dir?: string): Promise<void> {
  try {
    await store.update((state) => {
      delete state.states[id];
      return state;
    }, dir);
  } catch (err) {
    warn(`状态清理（${id}）`, err);
  }
}
