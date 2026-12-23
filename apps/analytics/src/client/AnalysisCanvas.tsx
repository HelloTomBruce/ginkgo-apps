"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pin, X, Maximize2, Minimize2, Printer, Layers, Sparkles, Star, Check } from "lucide-react";
import { UiSpecRenderer } from "@ginkgolab/components";
import { DashboardScopeProvider, getFilterState, onFilterChange } from "../dashboard-lib/charts/filterBus";
import { analyticsLibrary } from "../dashboard-lib/index";
import type { AppWorkspaceProps } from "@ginkgolab/app-sdk";
import { Hint } from "@ginkgolab/components/ui/hint";
import { Select } from "@ginkgolab/components/ui/select";
import { DashboardRefreshBadge } from "./RefreshBadge";
import { FollowupPanel } from "./FollowupPanel";
import { useAnalyticsT } from "./i18n";
import { useDashboardWorkset } from "./useDashboardWorkset";
import { useDashboardLibrary } from "../dashboard-lib/dashboard/useDashboardLibrary";

/**
 * 数据分析画布工作台（工作台激活 M3）：
 * 内容源 = 看板工作集文件（dashboard_* 工具落盘的 dashboards/*.dash.json），
 * 支持多看板切换（§3.1：流式自动跟随 / 手动优先 / 筛选作用域随 activeId 隔离）。
 * Props 直接复用平台插槽契约 AppWorkspaceProps（组合根以 AppWorkspaceProps 注入，
 * 自定义较窄签名会造成契约漂移）。
 */
export type AnalysisCanvasProps = AppWorkspaceProps;

/** 宿主显式产物通道（预留）：props.data 优先于工作集文件（内容源兜底链第一级） */
export interface CanvasDashboardData {
  id: string;
  title?: string;
  dsl: string;
  isLive?: boolean;
}

export function AnalysisCanvas(props: AnalysisCanvasProps) {
  const {
    request,
    appId,
    sessionId,
    isStreaming,
    onClose,
    onAction,
    onPrint,
    isExpanded: controlledExpanded,
    onToggleExpand,
  } = props;
  const override = (props as { data?: CanvasDashboardData | null }).data;
  const t = useAnalyticsT();
  const [internalExpanded, setInternalExpanded] = useState(false);

  // T4 追问交互（OQ3 拍板：收进「继续分析」按钮，不常驻）
  const [followupOpen, setFollowupOpen] = useState(false);

  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const workset = useDashboardWorkset({ request, appId, sessionId, isStreaming });
  const record = workset.activeRecord;

  // M4 W2.1：当前作用域激活筛选（filterBus）——追问面板展示 + DATA-only 尾注上送
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>({});
  useEffect(() => {
    setActiveFilters(workset.activeId ? getFilterState(workset.activeId) : {});
    if (!workset.activeId) return;
    const off = onFilterChange(() => setActiveFilters(getFilterState(workset.activeId!)), workset.activeId);
    return off;
  }, [workset.activeId]);

  // 内容源兜底链：props.data（宿主显式通道）→ 工作集文件 → 空态
  const data = useMemo<CanvasDashboardData | null>(() => {
    if (override) return override;
    return record
      ? {
          id: record.id,
          title: record.title,
          dsl: record.dsl,
          isLive: record.queries !== undefined && record.queries.length > 0,
        }
      : null;
  }, [override, record]);

  // 收藏（M3 W4 修订）：走 useDashboardLibrary 正规通道（共享桶 + REST upsert），
  // origin.messageId = ws:<id> 使重复收藏幂等覆盖；成功/失败均有可见反馈。
  const [favState, setFavState] = useState<"idle" | "ok" | "error">("idle");
  // 评审 Co5：成功/失败反馈的 2s 定时器，卸载清理
  const favTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (favTimerRef.current !== null) window.clearTimeout(favTimerRef.current);
    },
    [],
  );
  const library = useDashboardLibrary({
    baseUrl: appId ? `/api/apps/${appId}/dashboards` : null,
    appId,
    request,
  });
  const favorited = data != null && library.summaries.some((s) => s.origin?.messageId === `ws:${data.id}`);
  const handleFavorite = () => {
    if (!data) return;
    void library
      .favorite({
        dsl: data.dsl,
        title: record?.title,
        prompt: record?.prompt,
        queries: record?.queries,
        bindings: record?.bindings,
        transforms: record?.transforms,
        origin: { sessionId, messageId: `ws:${data.id}` },
      })
      .then((result) => {
        setFavState(result.ok ? "ok" : "error");
        if (favTimerRef.current !== null) window.clearTimeout(favTimerRef.current);
        favTimerRef.current = window.setTimeout(() => setFavState("idle"), 2000);
      });
  };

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
      className={canvasShellClass(Boolean(isExpanded) && controlledExpanded === undefined)}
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
          {data && request && (
            <Hint label={favState === "error" ? t("canvas.favoriteFailed") : t("canvas.favoriteHint")}>
              <button
                type="button"
                onClick={handleFavorite}
                aria-label={t("canvas.favorite")}
                disabled={favState !== "idle"}
                className={`p-1.5 rounded-lg transition-colors ${
                  favorited || favState === "ok"
                    ? "text-brand-fg"
                    : favState === "error"
                      ? "text-warning-fg-strong"
                      : "text-foreground-subtle hover:text-foreground hover:bg-muted"
                }`}
              >
                {favState === "ok" ? <Check className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5" />}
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

      {/* 工作集切换（§3.1 修订：select 组件，展示看板标题而非 id） */}
      {workset.list.length > 1 && (
        <nav
          aria-label={t("canvas.workset")}
          className="border-b border-border px-3 py-1.5 flex items-center gap-2 shrink-0 bg-surface-sunken/20"
        >
          <Select
            value={workset.activeId ?? ""}
            onChange={(v) => workset.setActiveId(v)}
            ariaLabel={t("canvas.workset")}
            className="flex-1 min-w-0"
            options={workset.list.map((item) => ({
              value: item.id,
              label: workset.titles[item.id] ?? item.id,
            }))}
          />
          <span className="text-2xs text-muted-foreground shrink-0">{workset.list.length}</span>
        </nav>
      )}

      {/* 流式期新看板提示（手动优先模式下不强制跳转；聚合计数，点击看最新） */}
      {workset.pendingNewIds.length > 0 && (
        <button
          type="button"
          onClick={() => workset.setActiveId(workset.pendingNewIds[workset.pendingNewIds.length - 1])}
          className="px-4 py-1.5 text-2xs bg-brand-soft/60 text-brand-fg border-b border-brand-border text-left shrink-0"
        >
          {t("canvas.newDashboardAvailable", { count: workset.pendingNewIds.length })}
        </button>
      )}

      {/* T4 追问面板（OQ3：收进「继续分析」按钮，不常驻） */}
      {followupOpen && data && onAction && data.id && (
        <FollowupPanel
          dashboardId={data.id}
          activeFilters={activeFilters}
          onAction={onAction}
          onClose={() => setFollowupOpen(false)}
        />
      )}

      {/* 画布内容区 */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 min-w-0">
        {!data ? (
          workset.list.length === 0 && isStreaming ? (
            <CanvasStreamingState label={t("canvas.generating")} />
          ) : (
            <CanvasEmptyState ready={t("canvas.ready")} readyDesc={t("canvas.readyDesc")} />
          )
        ) : (
          <DashboardScopeProvider scopeId={data.id}>
            <div className="max-w-5xl mx-auto space-y-4">
              <UiSpecRenderer
                content={data.dsl}
                isStreaming={false}
                onAction={onAction}
                library={analyticsLibrary}
              />
            </div>
          </DashboardScopeProvider>
        )}
      </div>
    </aside>
  );
}

// ===== 形态拆分（Phase 4 / T4.2）：壳层样式与空态收敛，组件本体只管内容 =====

/** 壳层形态：普通停靠（右侧栏）vs 全屏覆盖（仅内部展开态可控时） */
function canvasShellClass(overlay: boolean): string {
  return `flex flex-col border-l border-border bg-card transition-all duration-panel overflow-hidden shrink-0 ${
    overlay ? "fixed inset-0 z-50 bg-card/95 backdrop-blur-md" : "h-full w-full"
  }`;
}

/** 空态（工作集为空）：引导发起分析 */
function CanvasEmptyState({ ready, readyDesc }: { ready: string; readyDesc: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground select-none">
      <div className="w-12 h-12 rounded-2xl bg-surface-raised border border-border flex items-center justify-center mb-3">
        <Layers className="w-5 h-5 text-foreground-faint" />
      </div>
      <p className="text-xs">{ready}</p>
      <p className="text-2xs mt-1 text-foreground-faint">{readyDesc}</p>
    </div>
  );
}

/** 流式生成占位（M3 W0.3：有未落盘看板生成中） */
function CanvasStreamingState({ label }: { label: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground select-none">
      <div className="w-12 h-12 rounded-2xl bg-brand-soft border border-brand-border flex items-center justify-center mb-3 animate-pulse">
        <Layers className="w-5 h-5 text-brand-fg" />
      </div>
      <p className="text-xs">{label}</p>
    </div>
  );
}
