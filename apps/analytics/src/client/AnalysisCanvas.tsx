"use client";

import { useState } from "react";
import { Pin, X, Maximize2, Minimize2, Printer, Layers, Sparkles } from "lucide-react";
import { UiSpecRenderer } from "@ginkgolab/components";
import { DashboardScopeProvider } from "../dashboard-lib/charts/filterBus";
import { analyticsLibrary } from "../dashboard-lib/index";
import type { AppWorkspaceProps } from "@ginkgolab/app-sdk";
import { Hint } from "@ginkgolab/components/ui/hint";
import { DashboardRefreshBadge } from "./RefreshBadge";
import { FollowupPanel } from "./FollowupPanel";
import { useAnalyticsT } from "./i18n";

export interface CanvasDashboardData {
  id: string;
  title?: string;
  dsl: string;
  isLive?: boolean;
}

/**
 * 数据分析画布工作台 Props：
 * 直接复用平台插槽契约 AppWorkspaceProps（组合根以 AppWorkspaceProps 注入，
 * 自定义较窄签名会造成契约漂移），不再本地重复声明同名字段。
 */
export type AnalysisCanvasProps = AppWorkspaceProps;

export function AnalysisCanvas({
  data: rawData,
  onClose,
  onAction,
  onPrint,
  isExpanded: controlledExpanded,
  onToggleExpand,
}: AnalysisCanvasProps) {
  const data = rawData as CanvasDashboardData | null;
  const t = useAnalyticsT();
  const [internalExpanded, setInternalExpanded] = useState(false);

  // T4 追问交互（OQ3 拍板：收进「继续分析」按钮，不常驻）；面板与刷新徽标
  // 已提取为独立组件（评审 Consider 2），本组件只做组装。
  const [followupOpen, setFollowupOpen] = useState(false);

  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const handleToggleExpand = () => {
    if (onToggleExpand) {
      onToggleExpand();
    } else {
      setInternalExpanded((v) => !v);
    }
  };

  return (
    <aside
      aria-label={t("canvas.title")}
      className={`flex flex-col border-l border-border bg-card transition-all duration-panel overflow-hidden shrink-0 ${
        isExpanded && controlledExpanded === undefined
          ? "fixed inset-0 z-50 bg-card/95 backdrop-blur-md"
          : "h-full w-full"
      }`}
    >
      {/* 画布顶部工具栏 */}
      <header className="h-14 border-b border-border px-5 flex items-center justify-between shrink-0 bg-surface-sunken/40">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-brand-soft border border-brand-border flex items-center justify-center text-brand-fg shrink-0">
            <Pin className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-foreground truncate max-w-[200px] sm:max-w-xs">
              {data?.title || t("canvas.title")}
            </h3>
            <span className="text-2xs text-muted-foreground flex items-center gap-1">
              {data?.isLive ? t("canvas.statusLive") : t("canvas.statusCollab")}
            </span>
          </div>
          <DashboardRefreshBadge id={data?.id} isLive={data?.isLive} />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {data && onAction && data.id && (
            <Hint label={t("canvas.followupHint")}>
              <button
                type="button"
                onClick={() => setFollowupOpen((v) => !v)}
                aria-label={t("canvas.followup")}
                aria-expanded={followupOpen}
                className={`p-1.5 rounded-lg transition-colors ${
                  followupOpen
                    ? "text-brand-fg bg-brand-soft"
                    : "text-foreground-subtle hover:text-foreground hover:bg-muted"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </Hint>
          )}
          {data && onPrint && (
            <Hint label={t("canvas.printHint")}>
              <button
                type="button"
                onClick={() => onPrint(data.id)}
                aria-label={t("canvas.printAria")}
                className="p-1.5 text-foreground-subtle hover:text-foreground rounded-lg hover:bg-muted transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </Hint>
          )}
          <Hint label={isExpanded ? t("canvas.restoreHint") : t("canvas.expandHint")}>
            <button
              type="button"
              onClick={handleToggleExpand}
              aria-label={isExpanded ? t("canvas.restoreAria") : t("canvas.expandAria")}
              className="p-1.5 text-foreground-subtle hover:text-foreground rounded-lg hover:bg-muted transition-colors"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </Hint>
          <Hint label={t("canvas.closeHint")}>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("canvas.closeAria")}
              className="p-1.5 text-foreground-subtle hover:text-foreground rounded-lg hover:bg-muted transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </Hint>
        </div>
      </header>

      {/* T4 追问面板（OQ3：收进「继续分析」按钮，不常驻） */}
      {followupOpen && data && onAction && data.id && (
        <FollowupPanel dashboardId={data.id} onAction={onAction} onClose={() => setFollowupOpen(false)} />
      )}

      {/* 画布内容区 */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-w-0">
        {!data ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground select-none">
            <div className="w-12 h-12 rounded-2xl bg-surface-raised border border-border flex items-center justify-center mb-3">
              <Layers className="w-5 h-5 text-foreground-faint" />
            </div>
            <p className="text-xs">{t("canvas.ready")}</p>
            <p className="text-2xs mt-1 text-foreground-faint">{t("canvas.readyDesc")}</p>
          </div>
        ) : (
          <DashboardScopeProvider scopeId={data.id}>
            <div className="max-w-5xl mx-auto space-y-4">
              <UiSpecRenderer content={data.dsl} isStreaming={false} onAction={onAction} library={analyticsLibrary} />
            </div>
          </DashboardScopeProvider>
        )}
      </div>
    </aside>
  );
}
