"use client";

/**
 * 收藏看板只读预览弹窗（analytics 自持，v2 归账自基座 DashboardPreviewModal 迁入）：
 * 全屏 PlainDialog 内以 UiSpecRenderer 渲染快照 DSL。头部支持行内重命名 /
 * 活看板数据刷新（零 LLM 重放）/ 导出快照 / 复制 DSL / 删除（二次确认）。
 *
 * 用 PlainDialog（零 Radix 依赖，满足插件 IIFE 约束，ppt 同款）：
 * Escape / 点击遮罩 / 焦点陷阱 / 初始焦点 / body 滚动锁由原语统一承担。
 * 交互组件的动作经 onAction 注入输入框（不自动发送），与消息流看板行为区分。
 * 钉选 / 重新分析已随基座清理移除（用户裁决 2026-12-21）。
 */
import React, { useState } from "react";
import { Check, Copy, Download, Edit3, RefreshCw, Star, Trash2, X } from "lucide-react";
import { PlainDialog } from "@ginkgolab/components/ui/dialog-plain";
import { Hint } from "@ginkgolab/components/ui/hint";
import { UiSpecRenderer } from "@ginkgolab/components";
import type { RendererAction } from "@ginkgolab/app-sdk";
import { analyticsLibrary } from "../dashboard-lib/index";
import { downloadDashboardSnapshot } from "../dashboard-lib/dashboard/dashboardSnapshot";
import type { DashboardRecord } from "../dashboard-lib/dashboard/dashboardTypes";
import { formatRelativeTime, useAnalyticsT } from "./i18n";

/** 预览内刷新结果：成功附刷新后的完整记录与 stale 组件列表（由父层接线 get+refresh） */
export type PreviewRefreshResult =
  | { ok: true; record: DashboardRecord; stale: string[] }
  | { ok: false; error: string };

export interface DashboardPreviewDialogProps {
  /** 待预览的完整收藏记录；null 不渲染 */
  dashboard: DashboardRecord | null;
  onClose: () => void;
  onRename: (id: string, title: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  /** 活看板数据刷新（零 LLM 重放 queries）；父层负责回写最新记录到 dashboard prop */
  onRefresh: (id: string) => Promise<PreviewRefreshResult>;
  /** 交互组件动作：注入输入框（不自动发送），由父层接线 */
  onAction: (action: RendererAction) => void;
  /** 交互反馈（宿主 toast；缺省静默） */
  notify?: (message: string, tone?: "success" | "error" | "info") => void;
}

export function DashboardPreviewDialog({
  dashboard,
  onClose,
  onRename,
  onDelete,
  onRefresh,
  onAction,
  notify,
}: DashboardPreviewDialogProps) {
  const t = useAnalyticsT();
  // 行内重命名与删除确认的本地状态；换预览目标（id 变化）时在 render 期复位
  // （setState-during-render 官方模式，替代 effect 内同步 setState）
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lastId, setLastId] = useState(dashboard?.id);
  // 刷新进行中 / 部分组件过期（stale）徽标；换预览目标一并复位
  const [refreshing, setRefreshing] = useState(false);
  const [staleIds, setStaleIds] = useState<string[]>([]);

  if (dashboard && dashboard.id !== lastId) {
    setLastId(dashboard.id);
    setEditing(false);
    setConfirmDelete(false);
    setDraft(dashboard.title);
    setRefreshing(false);
    setStaleIds([]);
  }

  if (!dashboard) return null;

  // 活看板判定：带 queries 才能刷新（v0.1 旧快照只读）；derived 组件随主查询重算
  const canRefresh = (dashboard.queries?.length ?? 0) > 0;

  const handleRefresh = async () => {
    if (!canRefresh || refreshing) return;
    setRefreshing(true);
    try {
      const res = await onRefresh(dashboard.id);
      if (res.ok) {
        // stale 组件保留旧值 → 头部徽标提示；全部成功则清除
        setStaleIds(res.stale);
        notify?.(
          res.stale.length > 0
            ? t("dashboards.preview.toastRefreshedStale", { count: res.stale.length })
            : t("dashboards.preview.toastRefreshed"),
          res.stale.length > 0 ? "info" : "success"
        );
      } else {
        setStaleIds([]);
        notify?.(res.error, "error");
      }
    } catch {
      // onRefresh 接线链路异常兜底：不让「刷新中…」态静默吞掉错误
      setStaleIds([]);
      notify?.(t("dashboards.preview.toastRefreshFailed"), "error");
    } finally {
      setRefreshing(false);
    }
  };

  const startRename = () => {
    setDraft(dashboard.title);
    setEditing(true);
  };

  const saveRename = async () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== dashboard.title) {
      const ok = await onRename(dashboard.id, trimmed);
      if (!ok) {
        notify?.(t("dashboards.toast.renameFailed"), "error");
        setEditing(false);
        return;
      }
    }
    setEditing(false);
  };

  // 导出快照：下载 <title>.ginkgo.json（记录完整 JSON）
  const handleExportSnapshot = async () => {
    try {
      await downloadDashboardSnapshot(dashboard);
      notify?.(t("dashboards.toast.exported"), "success");
    } catch {
      notify?.(t("dashboards.toast.exportFailed"), "error");
    }
  };

  // 复制 DSL：剪贴板（可粘贴到任意编辑器留存）
  const handleCopyDsl = async () => {
    try {
      await navigator.clipboard.writeText(dashboard.dsl);
      notify?.(t("dashboards.toast.copied"), "success");
    } catch {
      notify?.(t("dashboards.toast.copyFailed"), "error");
    }
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    await onDelete(dashboard.id);
  };

  return (
    <PlainDialog
      open
      onClose={onClose}
      label={t("dashboards.preview.aria", { title: dashboard.title })}
      panelClassName="gk-dashboard-preview bg-card border border-border rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden"
    >
      {/* 插件布局关键尺寸用 scoped style 兜底：宿主 Tailwind 的 content 扫描
          不含外仓应用源码，本组件私有的尺寸类不会进入宿主 CSS（ComponentCatalogModal
          同款处理）。gk- 前缀避免与宿主类冲突；token 色彩仍走语义类。 */}
      <style>{`
        .gk-dashboard-preview { max-width: min(72rem, calc(100% - 2rem)); max-height: calc(100vh - 4rem); }
      `}</style>

      {/* 头部：标题（行内重命名）+ 元信息 + 操作 */}
      <div className="flex items-start justify-between gap-3 p-4 border-b border-border shrink-0">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void saveRename();
                  if (e.key === "Escape") setEditing(false);
                }}
                aria-label={t("dashboards.preview.titleAria")}
                className="flex-1 min-w-0 px-2 py-1 text-sm bg-surface-sunken border border-brand-border-strong rounded-lg focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <button
                onClick={() => void saveRename()}
                aria-label={t("dashboards.rename")}
                className="p-1.5 rounded-lg text-success-fg hover:bg-success-soft"
              >
                <Check className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 text-warning-fg fill-current shrink-0" />
              <h2 className="font-semibold text-sm truncate">{dashboard.title}</h2>
              <Hint label={t("dashboards.rename")}>
                <button
                  onClick={startRename}
                  aria-label={t("dashboards.preview.renameAria")}
                  className="p-1 rounded text-foreground-faint hover:text-brand-fg hover:bg-brand-soft shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </Hint>
            </div>
          )}
          <div className="mt-1 flex items-center gap-2 text-11 text-foreground-faint flex-wrap">
            <span>
              {t("dashboards.favoritedAt", {
                time: formatRelativeTime(dashboard.updatedAt, t),
              })}
            </span>
            {dashboard.dataUpdatedAt !== undefined && (
              <span title={new Date(dashboard.dataUpdatedAt).toLocaleString()}>
                {t("dashboards.preview.dataTime", {
                  time: formatRelativeTime(dashboard.dataUpdatedAt, t),
                })}
              </span>
            )}
            {staleIds.length > 0 && (
              <span
                data-testid="stale-badge"
                title={t("dashboards.preview.staleTitle", {
                  names: staleIds.join(" / "),
                })}
                className="px-1.5 py-0.5 rounded bg-warning-soft-strong text-warning-fg-strong font-medium"
              >
                {t("dashboards.preview.staleBadge", { count: staleIds.length })}
              </span>
            )}
            {dashboard.sourceNames && dashboard.sourceNames.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-muted">
                {dashboard.sourceNames.join(" / ")}
              </span>
            )}
            {dashboard.prompt && (
              <span className="truncate max-w-md" title={dashboard.prompt}>
                {dashboard.prompt}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Hint
            label={
              canRefresh
                ? t("dashboards.preview.refreshHint")
                : t("dashboards.preview.refreshHintStatic")
            }
          >
            <button
              onClick={handleRefresh}
              disabled={!canRefresh || refreshing}
              aria-label={t("dashboards.preview.refreshData")}
              data-testid="refresh-data"
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-success-border text-success-fg hover:bg-success-soft transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>
                {refreshing
                  ? t("dashboards.preview.refreshing")
                  : t("dashboards.preview.refreshData")}
              </span>
            </button>
          </Hint>
          <Hint label={t("dashboards.preview.downloadHint")}>
            <button
              onClick={handleExportSnapshot}
              aria-label={t("dashboards.export")}
              className="p-1.5 rounded-lg text-foreground-faint hover:text-brand-fg hover:bg-brand-soft transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
          </Hint>
          <Hint label={t("dashboards.preview.copyHint")}>
            <button
              onClick={handleCopyDsl}
              aria-label={t("dashboards.preview.copyAria")}
              className="p-1.5 rounded-lg text-foreground-faint hover:text-brand-fg hover:bg-brand-soft transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
          </Hint>
          {confirmDelete ? (
            <button
              onClick={handleDelete}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-danger-solid hover:bg-danger-solid-hover text-danger-on-solid font-medium transition-colors"
            >
              {t("dashboards.confirmDelete")}
            </button>
          ) : (
            <Hint label={t("dashboards.deleteFavorite")}>
              <button
                onClick={() => setConfirmDelete(true)}
                aria-label={t("dashboards.deleteFavorite")}
                className="p-1.5 rounded-lg text-foreground-faint hover:text-danger-fg hover:bg-danger-soft transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </Hint>
          )}
          <Hint label={t("dashboards.preview.closeHint")}>
            <button
              onClick={onClose}
              aria-label={t("dashboards.preview.closeAria")}
              className="p-1.5 rounded-lg text-foreground-faint hover:text-foreground-subtle hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </Hint>
        </div>
      </div>

      {/* 快照看板本体（只读渲染；动作注入输入框不自动发送） */}
      <div className="flex-1 overflow-y-auto p-5 bg-surface-sunken/60">
        <UiSpecRenderer
          content={dashboard.dsl}
          isStreaming={false}
          onAction={onAction}
          library={analyticsLibrary}
        />
      </div>
    </PlainDialog>
  );
}
