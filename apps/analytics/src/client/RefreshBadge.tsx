"use client";

import React, { useState } from "react";
import { Hint } from "@ginkgolab/components/ui/hint";

/**
 * T2 刷新失败感知徽标（OQ2 拍板最小面；评审 Consider 2 自 AnalysisCanvas 提取）：
 * 活看板从应用 REST 读旁路刷新状态，渲染 stale/partial 徽标。
 * fetch 失败静默——徽标是增强面，REST 不可达不阻塞画布。
 */
interface RefreshStatusPayload {
  dashboard?: { refreshStatus?: "ok" | "partial" | "failed" };
}

const REFRESH_BADGE: Record<
  "partial" | "failed",
  { text: string; tip: string; fg: string; bg: string; border: string }
> = {
  failed: {
    text: "数据未更新",
    tip: "上次刷新失败：取数查询重放失败，看板数据保持原样；建议基于原提问重新分析",
    fg: "#b91c1c",
    bg: "rgba(239, 68, 68, 0.12)",
    border: "rgba(239, 68, 68, 0.35)",
  },
  partial: {
    text: "部分组件未更新",
    tip: "上次刷新部分组件数据未回填（源异常或查询已失效），其余数据已更新",
    fg: "#92400e",
    bg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(245, 158, 11, 0.4)",
  },
};

function useDashboardRefreshStatus(id: string | undefined, isLive: boolean | undefined) {
  const [status, setStatus] = useState<"partial" | "failed" | undefined>(undefined);
  React.useEffect(() => {
    if (!id || !isLive) return;
    let cancelled = false;
    setStatus(undefined);
    fetch(`/api/apps/analytics/dashboards/${id}`)
      .then((res) => (res.ok ? (res.json() as Promise<RefreshStatusPayload>) : null))
      .then((body) => {
        if (cancelled) return;
        const s = body?.dashboard?.refreshStatus;
        if (s === "partial" || s === "failed") setStatus(s);
      })
      .catch(() => {
        // 静默：REST 不可达时不渲染徽标，画布主链路不受影响
      });
    return () => {
      cancelled = true;
    };
  }, [id, isLive]);
  return status;
}

export function DashboardRefreshBadge({ id, isLive }: { id?: string; isLive?: boolean }) {
  const status = useDashboardRefreshStatus(id, isLive);
  if (!status) return null;
  const badge = REFRESH_BADGE[status];
  return (
    <Hint label={badge.tip}>
      <span
        className="inline-flex items-center rounded-full px-2 py-0.5 text-2xs shrink-0"
        style={{
          color: badge.fg,
          backgroundColor: badge.bg,
          border: `1px solid ${badge.border}`,
        }}
      >
        {badge.text}
      </span>
    </Hint>
  );
}
