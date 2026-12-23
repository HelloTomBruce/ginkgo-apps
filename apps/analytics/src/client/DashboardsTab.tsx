"use client";

/**
 * 侧栏「看板」Tab 面板（analytics 自持，AppSidebarTabProps.Component 插槽）：
 * 收藏库列表 / 快照导入 / 预览（DashboardPreviewDialog）/ 行内重命名 / 删除 /
 * 模板互转 / 用模板新建（换源选择）。列表数据经 useDashboardLibrary 走应用
 * 自有 REST（/api/apps/<id>/dashboards，宿主 catch-all 分发到 httpHandlers）。
 *
 * v2 归账（基座 grid-layout-plan §6）：看板收藏面板整体自 analytics 自持——
 * 基座侧栏不再内置任何看板面板；钉选 / 重新分析已随基座清理移除（用户裁决）。
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  MoreHorizontal,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { Hint } from "@ginkgolab/components/ui/hint";
import type { AppSidebarTabProps, RendererAction } from "@ginkgolab/app-sdk";
import { analyticsManifest } from "../manifestMeta";
import { useDashboardLibrary } from "../dashboard-lib/dashboard/useDashboardLibrary";
import {
  downloadDashboardSnapshot,
  parseDashboardSnapshot,
} from "../dashboard-lib/dashboard/dashboardSnapshot";
import type { DashboardRecord, DashboardSummary } from "../dashboard-lib/dashboard/dashboardTypes";
import { DashboardPreviewDialog, type PreviewRefreshResult } from "./DashboardPreviewDialog";
import { formatRelativeTime, useAnalyticsT } from "./i18n";

/** 模板换源选择用：GET /api/datasources 的 sources 项（应用消费侧契约子集） */
interface SourceView {
  id: string;
  name: string;
  enabled?: boolean;
}

export function DashboardsTab({ appId, onSelectPrompt, request, notify }: AppSidebarTabProps) {
  const t = useAnalyticsT();
  // 旧宿主可能未注入 request/notify：裸 fetch / 静默兜底（面板降级但仍可用）
  const notifyFn = notify ?? (() => {});
  // request 经 ref 收敛成稳定函数，避免取数 effect 因宿主非稳定引用反复重拉
  const requestRef = useRef(request);
  useEffect(() => {
    requestRef.current = request;
  }, [request]);
  const stableRequest = useCallback(
    (path: string, init?: RequestInit) =>
      requestRef.current ? requestRef.current(path, init) : fetch(path, init),
    [],
  );

  const { summaries, get, favorite, rename, remove, refreshOne, toggleTemplate, createFromTemplate } =
    useDashboardLibrary({
      baseUrl: `/api/apps/${analyticsManifest.id}/dashboards`,
      appId,
      request: stableRequest,
    });

  // 只读预览：点击查看时拉取完整记录（含 dsl）
  const [preview, setPreview] = useState<DashboardRecord | null>(null);
  // 快照导入：隐藏 file input（选择后清空 value，允许重复导入同一文件）
  const importFileRef = useRef<HTMLInputElement>(null);

  const handlePreview = useCallback(
    async (id: string) => {
      const record = await get(id);
      if (record) {
        setPreview(record);
      } else {
        notifyFn(t("dashboards.toast.notFound"), "error");
      }
    },
    [get, notifyFn, t],
  );

  const handleRename = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      const ok = await rename(id, title);
      if (ok) {
        notifyFn(t("dashboards.toast.renamed"), "success");
        // 预览弹窗标题读的是打开时拉取的完整记录快照，rename 只刷新列表摘要，
        // 须同步回写预览记录（id 守卫：勿覆盖切换后的其他看板）
        setPreview((prev) => (prev?.id === id ? { ...prev, title } : prev));
      } else {
        notifyFn(t("dashboards.toast.renameFailed"), "error");
      }
      return ok;
    },
    [rename, notifyFn, t],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      const ok = await remove(id);
      notifyFn(
        ok ? t("dashboards.toast.deleted") : t("dashboards.toast.deleteFailed"),
        ok ? "success" : "error",
      );
      if (ok) setPreview(null);
    },
    [remove, notifyFn, t],
  );

  const handleExport = useCallback(
    async (id: string) => {
      const record = await get(id);
      if (!record) {
        notifyFn(t("dashboards.toast.notFound"), "error");
        return;
      }
      try {
        await downloadDashboardSnapshot(record);
        notifyFn(t("dashboards.toast.exported"), "success");
      } catch {
        notifyFn(t("dashboards.toast.exportFailed"), "error");
      }
    },
    [get, notifyFn, t],
  );

  // 导入快照：客户端解析校验（JSON 可解析 + dsl 非空）→ 落库（origin 置空，视为手动导入）
  const handleImport = useCallback(
    async (file: File) => {
      const text = await file.text().catch(() => null);
      if (text === null) {
        notifyFn(t("dashboards.toast.readFileFailed"), "error");
        return;
      }
      const verdict = parseDashboardSnapshot(text);
      if (!verdict.ok) {
        notifyFn(verdict.error, "error");
        return;
      }
      const res = await favorite({ ...verdict.value, appId: analyticsManifest.id });
      if (res.ok) {
        notifyFn(t("dashboards.toast.imported"), "success");
      } else {
        notifyFn(res.error || t("dashboards.toast.importFailed"), "error");
      }
    },
    [favorite, notifyFn, t],
  );

  const handleToggleTemplate = useCallback(
    async (id: string) => {
      const result = await toggleTemplate(id);
      notifyFn(
        result.ok
          ? t("dashboards.toast.templateUpdated")
          : (result.error ?? t("dashboards.toast.operationFailed")),
        result.ok ? "success" : "error",
      );
    },
    [toggleTemplate, notifyFn, t],
  );

  // 用模板新建（M3-4）：换源选择（多源时序号输入，与旧基座交互对齐）→ from-template 派生
  const handleCreateFromTemplate = useCallback(
    async (templateId: string) => {
      let enabled: SourceView[] = [];
      try {
        const res = await stableRequest("/api/datasources", { cache: "no-store" });
        if (res.ok) {
          const body = (await res.json().catch(() => null)) as { sources?: unknown } | null;
          enabled = Array.isArray(body?.sources)
            ? (body!.sources as SourceView[]).filter(
                (s) => s && typeof s.id === "string" && s.enabled !== false,
              )
            : [];
        }
      } catch {
        enabled = [];
      }
      if (enabled.length === 0) {
        notifyFn(t("dashboards.toast.noSources"), "error");
        return;
      }
      const picked =
        enabled.length === 1
          ? enabled[0].id
          : window.prompt(
              `${t("dashboards.toast.pickSource")}\n${enabled
                .map((s, i) => `${i + 1}. ${s.name} (${s.id})`)
                .join("\n")}`,
            );
      if (!picked) return;
      const targetSourceId = enabled.length === 1 ? enabled[0].id : enabled[Number(picked) - 1]?.id;
      if (!targetSourceId) {
        notifyFn(t("dashboards.toast.invalidSource"), "error");
        return;
      }
      const result = await createFromTemplate(templateId, targetSourceId);
      if (!result.ok) {
        notifyFn(result.error ?? t("dashboards.toast.createFromTemplateFailed"), "error");
        return;
      }
      notifyFn(t("dashboards.toast.createdFromTemplate"), "success");
      if (result.newId) void handlePreview(result.newId);
    },
    [stableRequest, createFromTemplate, handlePreview, notifyFn, t],
  );

  // 活看板数据刷新：重放 queries（零 LLM）→ 重新拉取完整记录回写预览
  const handlePreviewRefresh = useCallback(
    async (id: string): Promise<PreviewRefreshResult> => {
      const res = await refreshOne(id);
      if (!res.ok) return res;
      const record = await get(id);
      if (!record) {
        return { ok: false as const, error: t("dashboards.toast.notFound") };
      }
      setPreview(record);
      return { ok: true as const, record, stale: res.stale };
    },
    [refreshOne, get, t],
  );

  // 预览内交互组件动作：注入输入框（不自动发送），并关闭预览让用户看到输入区
  const handlePreviewAction = useCallback(
    (action: RendererAction) => {
      onSelectPrompt?.(action.prompt);
      setPreview(null);
    },
    [onSelectPrompt],
  );

  return (
    <div className="flex flex-col min-h-0 space-y-1">
      <div className="flex items-center justify-between gap-2 px-1 pb-1 shrink-0">
        <div className="text-11 font-semibold text-foreground-faint uppercase tracking-wider truncate">
          {t("dashboards.title")}
        </div>
        <Hint label={t("dashboards.importHint")}>
          <button
            onClick={() => importFileRef.current?.click()}
            aria-label={t("dashboards.importAction")}
            className="shrink-0 flex items-center gap-1 text-11 text-muted-foreground hover:text-brand-fg px-1.5 py-1 rounded-lg hover:bg-brand-soft transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t("dashboards.importAction")}</span>
          </button>
        </Hint>
        <input
          ref={importFileRef}
          type="file"
          accept=".json,application/json"
          aria-label={t("dashboards.importHint")}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImport(file);
            e.target.value = "";
          }}
        />
      </div>
      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
        {summaries.length === 0 ? (
          <div className="text-center py-10 px-3 text-xs text-foreground-faint leading-relaxed">
            <Star className="w-5 h-5 mx-auto mb-2 text-foreground-faint" />
            {t("dashboards.empty")}
            <br />
            {t("dashboards.emptyGuideA")}{" "}
            <span className="text-warning-fg">{t("dashboards.emptyGuideStar")}</span>{" "}
            {t("dashboards.emptyGuideB")}
          </div>
        ) : (
          summaries.map((d) => (
            <DashboardListItem
              key={d.id}
              dashboard={d}
              onPreview={handlePreview}
              onRename={handleRename}
              onDelete={handleDelete}
              onExport={handleExport}
              onToggleTemplate={handleToggleTemplate}
              onCreateFromTemplate={handleCreateFromTemplate}
            />
          ))
        )}
      </div>

      <DashboardPreviewDialog
        dashboard={preview}
        onClose={() => setPreview(null)}
        onRename={handleRename}
        onDelete={handleDelete}
        onRefresh={handlePreviewRefresh}
        onAction={handlePreviewAction}
        notify={notifyFn}
      />
    </div>
  );
}

/** 看板收藏列表项：外露仅「查看」，其余操作收纳进「...」下拉菜单（删除二次确认在菜单内完成） */
function DashboardListItem({
  dashboard,
  onPreview,
  onRename,
  onDelete,
  onExport,
  onToggleTemplate,
  onCreateFromTemplate,
}: {
  dashboard: DashboardSummary;
  onPreview: (id: string) => void;
  onRename: (id: string, title: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  onExport: (id: string) => Promise<void>;
  /** 存为模板（收藏）/ 取消模板（模板） */
  onToggleTemplate: (id: string) => Promise<void>;
  /** 用模板新建（仅模板项出现） */
  onCreateFromTemplate: (id: string) => Promise<void>;
}) {
  const t = useAnalyticsT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(dashboard.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);

  // 菜单关闭（任意路径）时复位删除确认态
  const closeMenu = () => {
    setMenuOpen(false);
    setConfirmDelete(false);
  };

  // 菜单外点击 / Escape 关闭
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const saveRename = async () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== dashboard.title) {
      const ok = await onRename(dashboard.id, trimmed);
      if (ok) setEditing(false);
      return;
    }
    setEditing(false);
  };

  const runMenuAction = (action: () => Promise<void>) => {
    closeMenu();
    setBusy(true);
    void action().finally(() => setBusy(false));
  };

  const menuItemClass =
    "w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-muted transition-colors disabled:opacity-40 disabled:pointer-events-none";

  return (
    <div
      onClick={() => !editing && !busy && onPreview(dashboard.id)}
      className="group relative flex items-center justify-between p-2.5 rounded-xl text-xs cursor-pointer transition-all border border-transparent hover:bg-muted/80 text-foreground-subtle"
    >
      <div className="min-w-0 flex-1 pr-1">
        {editing ? (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveRename();
                if (e.key === "Escape") setEditing(false);
              }}
              aria-label={t("dashboards.renameNamed", { name: dashboard.title })}
              className="flex-1 min-w-0 px-2 py-1 bg-surface-sunken border border-brand-border-strong rounded-lg focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              onClick={() => void saveRename()}
              aria-label={t("dashboards.rename")}
              className="p-1 rounded text-success-fg hover:bg-success-soft"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <Star className="w-3 h-3 text-warning-fg fill-current shrink-0" />
              <span className="font-medium truncate">{dashboard.title}</span>
              {dashboard.kind === "template" && (
                <span className="shrink-0 px-1 py-0.5 rounded bg-brand-soft text-brand-fg text-2xs font-medium">
                  {t("dashboards.template")}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-11 text-foreground-faint truncate">
              {dashboard.prompt ? dashboard.prompt : t("dashboards.noPrompt")}
            </div>
            {/* 第 3 行：时间信息（收藏时间 + 数据时间，中点分隔） */}
            <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-foreground-faint">
              <span className="shrink-0" title={new Date(dashboard.updatedAt).toLocaleString()}>
                {formatRelativeTime(dashboard.updatedAt, t)}
              </span>
              {dashboard.dataUpdatedAt !== undefined && (
                <>
                  <span className="text-foreground-faint">·</span>
                  <span
                    className="shrink-0 text-success-fg/80"
                    title={new Date(dashboard.dataUpdatedAt).toLocaleString()}
                  >
                    {t("dashboards.data")} {formatRelativeTime(dashboard.dataUpdatedAt, t)}
                  </span>
                </>
              )}
            </div>
            {/* 第 4 行：数据源徽章（多源只显首个 +「+N」，全量悬停可见） */}
            {dashboard.sourceNames && dashboard.sourceNames.length > 0 && (
              <div className="mt-1 flex items-center gap-1 min-w-0">
                <span className="px-1 py-0.5 rounded bg-muted text-2xs text-foreground-faint truncate">
                  {dashboard.sourceNames[0]}
                </span>
                {dashboard.sourceNames.length > 1 && (
                  <span
                    className="shrink-0 text-2xs text-foreground-faint cursor-default"
                    title={dashboard.sourceNames.join(" / ")}
                  >
                    +{dashboard.sourceNames.length - 1}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 行内操作：仅外露「查看」；其余收纳进「...」菜单（编辑态隐藏；点击不冒泡到行预览） */}
      {!editing && (
        <div
          className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
            menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <Hint label={t("dashboards.preview")}>
            <button
              onClick={() => onPreview(dashboard.id)}
              aria-label={t("dashboards.previewNamed", { name: dashboard.title })}
              className="p-1.5 rounded-lg text-foreground-faint hover:text-brand-fg hover:bg-brand-soft"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </Hint>

          <div className="relative" ref={menuRef}>
            <Hint label={t("dashboards.noActions")}>
              <button
                onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
                aria-label={t("dashboards.moreActionsNamed", { name: dashboard.title })}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="p-1.5 rounded-lg text-foreground-faint hover:text-foreground-subtle hover:bg-muted"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </Hint>

            {menuOpen && (
              <div
                role="menu"
                aria-label={t("dashboards.menuNamed", { name: dashboard.title })}
                className="absolute right-0 top-full mt-1 z-30 w-40 rounded-xl border border-border bg-card shadow-lg py-1"
              >
                <button
                  role="menuitem"
                  onClick={() => runMenuAction(() => onToggleTemplate(dashboard.id))}
                  aria-label={
                    dashboard.kind === "template"
                      ? t("dashboards.removeTemplateNamed", { name: dashboard.title })
                      : t("dashboards.saveTemplateNamed", { name: dashboard.title })
                  }
                  className={menuItemClass}
                >
                  <Bookmark className="w-3.5 h-3.5 text-foreground-faint" />
                  <span>
                    {dashboard.kind === "template"
                      ? t("dashboards.removeTemplate")
                      : t("dashboards.saveTemplate")}
                  </span>
                </button>
                {dashboard.kind === "template" && (
                  <button
                    role="menuitem"
                    onClick={() => runMenuAction(() => onCreateFromTemplate(dashboard.id))}
                    aria-label={t("dashboards.createFromTemplateNamed", { name: dashboard.title })}
                    className={menuItemClass}
                  >
                    <Copy className="w-3.5 h-3.5 text-foreground-faint" />
                    <span>{t("dashboards.createFromTemplate")}</span>
                  </button>
                )}
                <button
                  role="menuitem"
                  onClick={() => runMenuAction(() => onExport(dashboard.id))}
                  aria-label={t("dashboards.exportNamed", { name: dashboard.title })}
                  className={menuItemClass}
                >
                  <Download className="w-3.5 h-3.5 text-foreground-faint" />
                  <span>{t("dashboards.export")}</span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    closeMenu();
                    setDraft(dashboard.title);
                    setEditing(true);
                  }}
                  aria-label={t("dashboards.renameNamed", { name: dashboard.title })}
                  className={menuItemClass}
                >
                  <Edit3 className="w-3.5 h-3.5 text-foreground-faint" />
                  <span>{t("dashboards.rename")}</span>
                </button>
                <div className="my-1 border-t border-border-subtle" />
                {confirmDelete ? (
                  <button
                    role="menuitem"
                    onClick={() => runMenuAction(() => onDelete(dashboard.id))}
                    aria-label={t("dashboards.confirmDeleteNamed", { name: dashboard.title })}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-danger-fg bg-danger-soft hover:bg-danger-soft-hover transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t("dashboards.confirmDelete")}</span>
                  </button>
                ) : (
                  <button
                    role="menuitem"
                    onClick={() => setConfirmDelete(true)}
                    aria-label={t("dashboards.deleteNamed", { name: dashboard.title })}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-danger-fg hover:bg-danger-soft transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t("dashboards.deleteFavorite")}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
