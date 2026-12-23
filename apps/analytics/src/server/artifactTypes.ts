/**
 * 产物域宿主侧结构契约（原 server/index.ts 内联声明，Phase 1 / T1.2 迁入）：
 * 宿主注入其存储单例与刷新引擎时向上转型所用，包不依赖宿主类型。
 */

/** 看板记录的结构投影（宿主 DashboardRecord 的最小结构契约，宿主注入时向上转型） */
export interface AnalyticsDashboardRecordLike {
  id: string;
  appId?: string;
  title: string;
  dsl: string;
  queries?: Array<{
    id: string;
    sourceId: string;
    kind: "sql" | "tool";
    payload: string;
  }>;
  bindings?: Record<string, string>;
  transforms?: Record<string, unknown>;
  dataUpdatedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** 产物服务依赖（宿主注入其存储单例与刷新引擎；缺省 = 不启用产物协议） */
export interface AnalyticsArtifactServices {
  /** 看板收藏存储（摘要列表/详情读取） */
  dashboards: {
    list(filter?: { appId?: string }): Promise<Array<Omit<AnalyticsDashboardRecordLike, "dsl">>>;
    get(id: string): Promise<AnalyticsDashboardRecordLike | null>;
  };
  /** 活看板刷新引擎（宿主 src/lib/dashboardRefresh 的 refreshDashboard） */
  refreshDashboard?: (
    record: AnalyticsDashboardRecordLike,
    gateway: unknown,
    defaultSourceId?: string,
  ) => Promise<
    | { ok: true; dsl: string; stale: string[] }
    | {
        ok: false;
        reason: "readonly" | "dsl-invalid" | "replay-failed" | "source-unavailable";
        error: string;
        sourceId?: string;
      }
  >;
}
