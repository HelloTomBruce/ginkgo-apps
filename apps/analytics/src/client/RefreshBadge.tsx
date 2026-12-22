"use client";

import React, { useState } from "react";
import { Hint } from "@ginkgolab/components/ui/hint";
import { useAnalyticsT } from "./i18n";

/**
 * T2 刷新失败感知徽标（OQ2 拍板最小面；评审 Consider 2 自 AnalysisCanvas 提取）：
 * 活看板从应用 REST 读旁路刷新状态，渲染 stale/partial 徽标。
 * fetch 失败静默——徽标是增强面，REST 不可达不阻塞画布。
 */
interface RefreshStatusPayload {
  dashboard?: { refreshStatus?: "ok" | "partial" | "failed" };
}

// 文案 key 引用（i18n 字典解析）；颜色保持内联（token 不可覆盖的增强面徽标）
const REFRESH_BADGE: Record<
  "partial" | "failed",
  { textKey: string; tipKey: string; fg: string; bg: string; border: string }
> = {
  failed: {
    textKey: "badge.failedText",
    tipKey: "badge.failedTip",
    fg: "#b91c1c",
    bg: "rgba(239, 68, 68, 0.12)",
    border: "rgba(239, 68, 68, 0.35)",
  },
  partial: {
    textKey: "badge.partialText",
    tipKey: "badge.partialTip",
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
  const t = useAnalyticsT();
  const status = useDashboardRefreshStatus(id, isLive);
  if (!status) return null;
  const badge = REFRESH_BADGE[status];
  return (
    <Hint label={t(badge.tipKey)}>
      <span
        className="inline-flex items-center rounded-full px-2 py-0.5 text-2xs shrink-0"
        style={{
          color: badge.fg,
          backgroundColor: badge.bg,
          border: `1px solid ${badge.border}`,
        }}
      >
        {t(badge.textKey)}
      </span>
    </Hint>
  );
}
