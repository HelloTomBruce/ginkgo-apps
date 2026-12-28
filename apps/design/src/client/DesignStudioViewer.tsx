"use client";

import React, { useState, useCallback, useMemo } from "react";
import {
  Palette,
  Laptop,
  Tablet,
  Smartphone,
  RotateCw,
  ExternalLink,
  Play,
  Square,
  ShieldCheck,
  FileCode,
  Layers,
  Sparkles,
  Maximize2,
  Minimize2,
  X,
  AlertCircle,
  BarChart3,
  Eye,
  Code2,
  ChevronRight,
  Folder,
  FolderOpen,
} from "lucide-react";

import { getDesignFileIcon, type FileTreeNode, type DesignStudioTab } from "./designArtifacts";
import { useDesignWorkspace } from "./useDesignWorkspace";
import { TokenVisualization } from "./TokenVisualization";
import { AuditPanel } from "./AuditPanel";
import { useDesignT } from "./i18n";

export type { DesignStudioTab, FileTreeNode };
export { isDesignArtifact, buildFileTree } from "./designArtifacts";

export interface DesignStudioViewerProps {
  /** 当前会话 ID（网关归属校验与数据拉取唯一凭据） */
  sessionId?: string;
  /** 当前应用 ID */
  appId?: string;
  onClose?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  [key: string]: unknown;
}

interface FileTreeNodeItemProps {
  node: FileTreeNode;
  level?: number;
  selectedFile: string | null;
  collapsedDirs: Record<string, boolean>;
  onToggleDir: (dirPath: string) => void;
  onSelectFile: (filePath: string) => void;
}

function FileTreeNodeItem({
  node,
  level = 0,
  selectedFile,
  collapsedDirs,
  onToggleDir,
  onSelectFile,
}: FileTreeNodeItemProps) {
  const isDir = node.type === "directory";
  const isCollapsed = Boolean(collapsedDirs[node.path]);
  const isSelected = selectedFile === node.path;

  if (isDir) {
    return (
      <div className="select-none">
        {/* 插件私有截断宽度类（max-w-[..]）不进宿主 CSS——scoped style 兜底 */}
        <style>{`.gk-ds-name { max-width: 110px; } @media (min-width: 640px) { .gk-ds-name { max-width: 180px; } } .gk-ds-meta { max-width: 180px; }`}</style>
        <button
          type="button"
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${level * 12 + 6}px` }}
          className="w-full flex items-center gap-1.5 py-1 px-1.5 rounded-md text-xs text-foreground-subtle hover:text-foreground hover:bg-muted/60 transition-colors text-left"
          title={node.path}
        >
          <ChevronRight
            className={`w-3 h-3 transition-transform text-foreground-faint shrink-0 ${
              isCollapsed ? "" : "rotate-90"
            }`}
          />
          {isCollapsed ? (
            <Folder className="w-3.5 h-3.5 text-warning-fg shrink-0" />
          ) : (
            <FolderOpen className="w-3.5 h-3.5 text-warning-fg shrink-0" />
          )}
          <span className="truncate font-medium">{node.name}</span>
          {node.children.length > 0 && (
            <span className="text-2xs text-foreground-faint shrink-0 ml-auto">{node.children.length}</span>
          )}
        </button>

        {!isCollapsed && (
          <div className="space-y-0.5">
            {node.children.map((child) => (
              <FileTreeNodeItem
                key={child.path}
                node={child}
                level={level + 1}
                selectedFile={selectedFile}
                collapsedDirs={collapsedDirs}
                onToggleDir={onToggleDir}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${level * 12 + 18}px` }}
      className={`w-full flex items-center gap-1.5 py-1 px-1.5 rounded-md text-xs transition-colors text-left truncate font-mono ${
        isSelected
          ? "bg-primary text-primary-foreground font-medium shadow-xs"
          : "text-foreground-subtle hover:text-foreground hover:bg-muted/60"
      }`}
      title={node.path}
    >
      {getDesignFileIcon(node.path)}
      <span className="truncate">{node.name}</span>
    </button>
  );
}

export function DesignStudioViewer({
  sessionId,
  appId,
  onClose,
  isExpanded,
  onToggleExpand,
}: DesignStudioViewerProps) {
  const t = useDesignT();
  // ===== UI 本地状态（纯视图，不涉取数） =====
  const [activeTab, setActiveTab] = useState<DesignStudioTab>("canvas");
  const [viewportWidth, setViewportWidth] = useState<string>("100%");
  const [systemViewportWidth, setSystemViewportWidth] = useState<string>("100%");
  const [systemViewMode, setSystemViewMode] = useState<"preview" | "audit">("preview");
  const [selectedBoardKey, setSelectedBoardKey] = useState<string | null>(null);
  const [collapsedDirs, setCollapsedDirs] = useState<Record<string, boolean>>({});
  /** Token 可视化 vs 原文 JSON 切换（原文视图兜底，不吞结构） */
  const [showRawTokens, setShowRawTokens] = useState(false);

  const toggleDir = useCallback((dirPath: string) => {
    setCollapsedDirs((prev) => ({ ...prev, [dirPath]: !prev[dirPath] }));
  }, []);

  // ===== 数据域（状态 / 网关调用 / 加载 / 探活轮询全部收拢在 Hook 内） =====
  const {
    previewUrl,
    systemPreviewUrl,
    canvasTitle,
    boardCount,
    boardsDetail,
    dashboards,
    dashboardHtml,
    hasCanvas,
    hasDesignSystem,
    designSystemData,
    tokensData,
    auditReport,
    auditPassed,
    auditStructured,
    actionError,
    files,
    selectedFile,
    fileContent,
    isLoading,
    fileTree,
    activeDashboard,
    loadDesignStatus,
    refreshAll,
    setSelectedDashboardId,
    setSelectedFile,
    handleStartServe,
    handleStopServe,
    handleStartSystemServe,
    handleStopSystemServe,
    handleRunAudit,
    clearActionError,
  } = useDesignWorkspace({ sessionId, appId, activeTab });

  // 选中的画板详情
  const currentBoard = selectedBoardKey ? boardsDetail.find((b) => b.key === selectedBoardKey) || null : null;

  // 依据当前选中的画板动态计算预览地址：未选时为全景大画布，选中时直达单画板页面
  const effectivePreviewUrl = useMemo(() => {
    if (!previewUrl) return null;
    if (!selectedBoardKey) return previewUrl;
    const base = previewUrl.endsWith("/") ? previewUrl : `${previewUrl}/`;
    return `${base}project/${selectedBoardKey}`;
  }, [previewUrl, selectedBoardKey]);

  return (
    <aside
      role="complementary"
      aria-label={t("common.workshopLabel")}
      className={`flex flex-col bg-card border-l border-border h-full ${
        isExpanded ? "w-full" : "w-full max-w-full"
      }`}
    >
      {/* 顶部标题栏与全局操作 */}
      <header className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface-raised select-none shrink-0 gap-2">
        {/* 左侧应用/画板信息 */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-brand-soft text-brand-fg shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="gk-ds-name font-semibold text-xs text-foreground truncate">
                {canvasTitle || t("common.tabCanvas")}
              </span>
              {hasCanvas && (
                <span className="hidden xl:inline-flex px-1.5 py-0.5 text-2xs font-medium rounded-full bg-success-soft text-success-fg shrink-0">
                  {t("common.boardCountBadge", { n: boardCount })}
                </span>
              )}
            </div>
            <span className="text-2xs text-foreground-subtle truncate">Ginkgo Design Studio</span>
          </div>
        </div>

        {/* 顶部 L1 产物大类 Tab 切换器：响应式紧凑模式（大屏展示 2 字标签，窄屏纯 Icon，消除挤压） */}
        <nav
          aria-label={t("common.categoryNav")}
          className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border shrink-0"
        >
          <button
            onClick={() => setActiveTab("canvas")}
            title={t("canvas.tabTitle") + (boardCount > 0 ? ` (${boardCount})` : "")}
            aria-label={t("common.tabCanvasAria")}
            className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === "canvas"
                ? "bg-card text-foreground shadow-xs"
                : "text-foreground-subtle hover:text-foreground hover:bg-muted/40"
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t("common.tabCanvas")}</span>
            {boardCount > 0 && (
              <span className="px-1 rounded-full text-2xs font-mono bg-surface-sunken text-foreground-subtle leading-tight">
                {boardCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("data")}
            title={t("common.tabDataAria") + (dashboards.length > 0 ? ` (${dashboards.length})` : "")}
            aria-label={t("common.tabDataAria")}
            className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === "data"
                ? "bg-card text-foreground shadow-xs"
                : "text-foreground-subtle hover:text-foreground hover:bg-muted/40"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t("common.tabData")}</span>
            {dashboards.length > 0 && (
              <span className="px-1 rounded-full text-2xs font-mono bg-primary/10 text-brand-fg font-medium leading-tight">
                {dashboards.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("system")}
            title={t("system.tabTitle")}
            aria-label={t("common.tabSystemAria")}
            className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === "system"
                ? "bg-card text-foreground shadow-xs"
                : "text-foreground-subtle hover:text-foreground hover:bg-muted/40"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t("common.tabSystem")}</span>
          </button>

          <button
            onClick={() => setActiveTab("files")}
            title={t("files.tabTitle", { n: files.length })}
            aria-label={t("common.tabFilesAria")}
            className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === "files"
                ? "bg-card text-foreground shadow-xs"
                : "text-foreground-subtle hover:text-foreground hover:bg-muted/40"
            }`}
          >
            <FileCode className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t("common.tabFiles")}</span>
          </button>
        </nav>

        {/* 右侧窗口与刷新控制 */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              void refreshAll();
            }}
            disabled={isLoading}
            className="p-1.5 text-foreground-subtle hover:text-foreground hover:bg-muted rounded-md transition-colors"
            title={t("common.refreshWorkspace")}
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              className="p-1.5 text-foreground-subtle hover:text-foreground hover:bg-muted rounded-md transition-colors"
              title={isExpanded ? t("common.collapse") : t("common.expand")}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 text-foreground-subtle hover:text-foreground hover:bg-muted rounded-md transition-colors"
              title={t("common.closeWorkspace")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* 主体工作区 */}
      <div className="flex-1 overflow-hidden relative flex flex-col">
        {/* 工作台动作失败提示：启停服务等错误直接可见（不再只进 console） */}
        {actionError && (
          <div
            data-testid="design-action-error"
            role="alert"
            className="mx-3 mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-danger-soft border border-danger-border text-danger-fg text-xs shrink-0"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 break-words whitespace-pre-wrap">{actionError}</div>
            <button
              type="button"
              onClick={clearActionError}
              aria-label={t("common.dismissError")}
              className="p-0.5 rounded hover:bg-danger-soft-hover shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* ===================== TAB 1: 视觉画板 (Canvas Preview) ===================== */}
        {activeTab === "canvas" && (
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* L2 二级控制条：画板切换胶囊 + 视口切换 */}
            <div className="flex flex-col border-b border-border bg-surface-sunken/40 shrink-0 text-xs">
              {/* 画板多实例选择条 */}
              {boardsDetail.length > 0 && (
                <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border-subtle overflow-x-auto select-none">
                  <span className="text-11 text-foreground-subtle mr-1 shrink-0">
                    {t("canvas.switchLabel")}
                  </span>
                  <button
                    onClick={() => setSelectedBoardKey(null)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-11 font-medium transition-colors shrink-0 ${
                      selectedBoardKey === null
                        ? "bg-card text-foreground shadow-xs border border-border"
                        : "text-foreground-subtle hover:text-foreground hover:bg-muted/60"
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>{t("canvas.panorama", { n: boardCount })}</span>
                  </button>
                  {boardsDetail.map((board) => {
                    const isSelected = selectedBoardKey === board.key;
                    return (
                      <button
                        key={board.key}
                        onClick={() => setSelectedBoardKey(board.key)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-11 font-medium transition-colors shrink-0 ${
                          isSelected
                            ? "bg-card text-brand-fg shadow-xs border border-brand-fg/30 font-semibold"
                            : "text-foreground-subtle hover:text-foreground hover:bg-muted/60"
                        }`}
                        title={`${board.key} (${board.width}×${board.height})`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>{board.title}</span>
                        <span className="text-2xs text-foreground-faint font-mono">
                          {board.width}×{board.height}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 视口与服务操作条 */}
              <div className="flex items-center justify-between px-3 py-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-11 text-foreground-subtle mr-1">{t("canvas.viewportLabel")}</span>
                  <button
                    onClick={() => setViewportWidth("100%")}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                      viewportWidth === "100%"
                        ? "bg-card text-foreground shadow-xs border border-border"
                        : "text-foreground-subtle hover:text-foreground"
                    }`}
                    title={t("canvas.viewportDesktopTitle")}
                  >
                    <Laptop className="w-3 h-3" />
                    <span>{t("canvas.viewportDesktop")}</span>
                  </button>
                  <button
                    onClick={() => setViewportWidth("768px")}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                      viewportWidth === "768px"
                        ? "bg-card text-foreground shadow-xs border border-border"
                        : "text-foreground-subtle hover:text-foreground"
                    }`}
                    title={t("canvas.viewportTabletTitle")}
                  >
                    <Tablet className="w-3 h-3" />
                    <span>{t("canvas.viewportTablet")}</span>
                  </button>
                  <button
                    onClick={() => setViewportWidth("390px")}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                      viewportWidth === "390px"
                        ? "bg-card text-foreground shadow-xs border border-border"
                        : "text-foreground-subtle hover:text-foreground"
                    }`}
                    title={t("canvas.viewportMobileTitle")}
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>{t("canvas.viewportMobile")}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  {previewUrl ? (
                    <>
                      <button
                        onClick={() => void loadDesignStatus()}
                        className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-foreground-subtle hover:text-foreground hover:bg-muted"
                        title={t("canvas.refreshServe")}
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>{t("common.refresh")}</span>
                      </button>
                      <a
                        href={effectivePreviewUrl || previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-brand-fg hover:bg-brand-soft"
                        title={t("common.openExternal")}
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{t("common.newTabOpen")}</span>
                      </a>
                      <button
                        onClick={handleStopServe}
                        className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-danger-fg hover:bg-danger-soft"
                        title={t("canvas.stopServe")}
                      >
                        <Square className="w-3 h-3" />
                        <span>{t("common.stop")}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={handleStartServe}
                      disabled={isLoading}
                      className="flex items-center gap-1 px-2.5 py-0.5 text-11 font-medium rounded bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{t("canvas.startServe")}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* 画板 iframe 容器 */}
            <div className="flex-1 bg-surface-sunken p-4 overflow-auto flex items-center justify-center relative">
              {previewUrl ? (
                <div
                  className="h-full bg-card rounded-xl shadow-lg border border-border overflow-hidden transition-all duration-panel flex flex-col relative"
                  style={{ width: viewportWidth, maxWidth: "100%" }}
                >
                  {/* 单板聚焦提示浮条 */}
                  {currentBoard && (
                    <div className="px-3 py-1 bg-surface-raised border-b border-border flex items-center justify-between text-11 shrink-0">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        <Eye className="w-3.5 h-3.5 text-brand-fg" />
                        <span>
                          {t("canvas.focusBoard", { title: currentBoard.title, key: currentBoard.key })}
                        </span>
                        <span className="text-2xs text-foreground-subtle">
                          {t("canvas.boardSpec", { w: currentBoard.width, h: currentBoard.height })}px
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedFile(`project/${currentBoard.key}`);
                          setActiveTab("files");
                        }}
                        className="flex items-center gap-1 text-2xs text-brand-fg hover:underline"
                      >
                        <Code2 className="w-3 h-3" />
                        <span>{t("canvas.viewBoardCode")}</span>
                      </button>
                    </div>
                  )}

                  {/* 预览服务运行在独立本地端口（与宿主不同源），allow-same-origin
                      仅保留其自身 origin 的脚本能力，用于画板编辑器内部交互。
                      选中单板时直达单画板页面，未选中时展示全景大画布 */}
                  <iframe
                    title="Ginkgo Design Canvas Preview"
                    src={effectivePreviewUrl || previewUrl}
                    className="w-full h-full border-0 bg-transparent flex-1"
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center max-w-md p-8 rounded-2xl border border-dashed border-border bg-card">
                  <div className="w-12 h-12 rounded-xl bg-brand-soft text-brand-fg flex items-center justify-center mb-4">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-sm text-foreground mb-1">
                    {hasCanvas ? t("canvas.structureReady") : t("canvas.serveNotStarted")}
                  </h3>
                  <p className="text-xs text-foreground-subtle leading-relaxed mb-4">
                    {hasCanvas ? t("canvas.detectedBoards", { n: boardCount }) : t("canvas.emptyGuidance")}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleStartServe}
                      disabled={isLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity shadow-xs"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isLoading ? t("common.starting") : t("canvas.startServeNow")}</span>
                    </button>
                    <button
                      onClick={() => void loadDesignStatus()}
                      disabled={isLoading}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-muted text-foreground hover:bg-muted/80 transition-colors"
                    >
                      <RotateCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                      <span>{t("canvas.probeRefresh")}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 2: 数据看板 (Claude Data Dashboards) ===================== */}
        {activeTab === "data" && (
          <div className="flex-1 flex flex-col h-full overflow-hidden">
            {/* L2 二级控制条：多个数据看板切换胶囊 */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-surface-sunken/40 shrink-0 text-xs">
              <div className="flex items-center gap-1 overflow-x-auto select-none">
                <span className="text-11 text-foreground-subtle mr-1 shrink-0">{t("data.switchLabel")}</span>
                {dashboards.length > 0 ? (
                  dashboards.map((dash) => {
                    const isSelected = activeDashboard?.id === dash.id;
                    return (
                      <button
                        key={dash.id}
                        onClick={() => setSelectedDashboardId(dash.id)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-11 font-medium transition-colors shrink-0 ${
                          isSelected
                            ? "bg-card text-brand-fg shadow-xs border border-brand-fg/30 font-semibold"
                            : "text-foreground-subtle hover:text-foreground hover:bg-muted/60"
                        }`}
                        title={dash.relativePath}
                      >
                        <BarChart3 className="w-3 h-3" />
                        <span>{dash.title}</span>
                      </button>
                    );
                  })
                ) : (
                  <span className="text-11 text-foreground-faint">{t("data.noneDetected")}</span>
                )}
              </div>

              {activeDashboard && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="gk-ds-meta text-2xs text-foreground-subtle font-mono truncate">
                    {activeDashboard.relativePath}
                  </span>
                  <button
                    onClick={() => {
                      setSelectedFile(activeDashboard.relativePath);
                      setActiveTab("files");
                    }}
                    className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-foreground-subtle hover:text-foreground hover:bg-muted"
                    title={t("data.viewHtmlSource")}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>{t("data.viewSource")}</span>
                  </button>
                </div>
              )}
            </div>

            {/* 看板实时内嵌沙箱渲染器 */}
            <div className="flex-1 bg-surface-sunken p-4 overflow-hidden flex items-center justify-center">
              {activeDashboard && dashboardHtml ? (
                <div className="w-full h-full bg-card rounded-xl shadow-lg border border-border overflow-hidden flex flex-col">
                  {/* 安全线：srcdoc iframe 会继承宿主 origin，严禁携带 allow-same-origin——
                      否则模型生成的看板脚本可同源访问宿主 DOM 与 localStorage 凭据。
                      去掉该标志后脚本运行在 opaque origin，静态看板渲染不受影响。 */}
                  <iframe
                    title={`Claude Data - ${activeDashboard.title}`}
                    srcDoc={dashboardHtml}
                    className="w-full h-full border-0 bg-transparent flex-1"
                    sandbox="allow-scripts allow-forms allow-popups"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center max-w-md p-8 rounded-2xl border border-dashed border-border bg-card">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-brand-fg flex items-center justify-center mb-4">
                    <BarChart3 className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-sm text-foreground mb-1">
                    {dashboards.length > 0 ? t("data.loading") : t("data.noneProducts")}
                  </h3>
                  <p className="text-xs text-foreground-subtle leading-relaxed mb-4">
                    {dashboards.length > 0 ? t("data.readingSandbox") : t("data.emptyGuidance")}
                  </p>
                  <button
                    onClick={() => {
                      void refreshAll();
                    }}
                    disabled={isLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-muted text-foreground hover:bg-muted/80 transition-colors"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
                    <span>{t("data.rescan")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 3: 设计系统 (Design System) ===================== */}
        {activeTab === "system" && (
          <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
            {/* 顶部二级控制栏：服务控制、视口切换与视图模式切换 */}
            <div className="px-3 py-2 border-b border-border bg-surface-raised flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                {/* 视图模式胶囊切换 */}
                <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border">
                  <button
                    onClick={() => setSystemViewMode("preview")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                      systemViewMode === "preview"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-foreground-subtle hover:text-foreground"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t("system.previewMode")}</span>
                  </button>
                  <button
                    onClick={() => setSystemViewMode("audit")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                      systemViewMode === "audit"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-foreground-subtle hover:text-foreground"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{t("system.auditMode")}</span>
                  </button>
                </div>

                {systemPreviewUrl && systemViewMode === "preview" && (
                  <div className="hidden md:flex items-center gap-1 pl-2 border-l border-border">
                    <span className="text-11 text-foreground-subtle mr-1">{t("system.viewportLabel")}</span>
                    <button
                      onClick={() => setSystemViewportWidth("100%")}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                        systemViewportWidth === "100%"
                          ? "bg-card text-foreground shadow-xs border border-border"
                          : "text-foreground-subtle hover:text-foreground"
                      }`}
                      title={t("canvas.viewportDesktopTitle")}
                    >
                      <Laptop className="w-3 h-3" />
                      <span>{t("system.viewportDesktop")}</span>
                    </button>
                    <button
                      onClick={() => setSystemViewportWidth("768px")}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                        systemViewportWidth === "768px"
                          ? "bg-card text-foreground shadow-xs border border-border"
                          : "text-foreground-subtle hover:text-foreground"
                      }`}
                      title={t("canvas.viewportTabletTitle")}
                    >
                      <Tablet className="w-3 h-3" />
                      <span>{t("system.viewportTablet")}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 服务状态与启停控制 */}
              <div className="flex items-center gap-1.5">
                {systemPreviewUrl ? (
                  <>
                    <button
                      onClick={() => void loadDesignStatus()}
                      className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-foreground-subtle hover:text-foreground hover:bg-muted"
                      title={t("system.refreshStatus")}
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>{t("common.refresh")}</span>
                    </button>
                    <a
                      href={systemPreviewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-brand-fg hover:bg-brand-soft"
                      title={t("system.openExternal")}
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{t("common.newTabOpen")}</span>
                    </a>
                    <button
                      onClick={handleStopSystemServe}
                      className="flex items-center gap-1 px-2 py-0.5 text-11 rounded text-danger-fg hover:bg-danger-soft"
                      title={t("system.stopServe")}
                    >
                      <Square className="w-3 h-3" />
                      <span>{t("common.stop")}</span>
                    </button>
                  </>
                ) : (
                  hasDesignSystem && (
                    <button
                      onClick={handleStartSystemServe}
                      disabled={isLoading}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity shadow-xs"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isLoading ? t("common.starting") : t("system.startServe")}</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* 内容区 */}
            {systemViewMode === "preview" ? (
              <div className="flex-1 bg-surface-sunken p-4 overflow-auto flex items-center justify-center relative">
                {systemPreviewUrl ? (
                  <div
                    className="h-full bg-card rounded-xl shadow-lg border border-border overflow-hidden transition-all duration-panel flex flex-col relative"
                    style={{ width: systemViewportWidth, maxWidth: "100%" }}
                  >
                    <iframe
                      title="Ginkgo Design System Preview"
                      src={systemPreviewUrl}
                      className="w-full h-full border-0 bg-transparent flex-1"
                      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center max-w-md p-8 rounded-2xl border border-dashed border-border bg-card">
                    <div className="w-12 h-12 rounded-xl bg-brand-soft text-brand-fg flex items-center justify-center mb-4">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <h3 className="font-semibold text-sm text-foreground mb-1">
                      {hasDesignSystem ? t("system.dsReady") : t("system.noIndexFile")}
                    </h3>
                    <p className="text-xs text-foreground-subtle leading-relaxed mb-4">
                      {hasDesignSystem ? t("system.indexReadyGuidance") : t("system.emptyGuidance")}
                    </p>
                    {hasDesignSystem && (
                      <button
                        onClick={handleStartSystemServe}
                        disabled={isLoading}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity shadow-xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isLoading ? t("common.starting") : t("system.startServeNow")}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* 体检与 Tokens 视图 */
              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                {/* 设计规范审查 */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-brand-fg" />
                        <span>{t("system.auditTitle")}</span>
                      </h4>
                      <p className="text-11 text-foreground-subtle mt-0.5">{t("system.auditDesc")}</p>
                    </div>
                    <button
                      onClick={handleRunAudit}
                      disabled={isLoading}
                      className="px-3 py-1 text-xs font-medium rounded-lg bg-brand-soft text-brand-fg hover:bg-brand-soft-hover transition-colors"
                    >
                      {isLoading ? t("common.starting") : t("system.rerunAudit")}
                    </button>
                  </div>

                  {auditReport ? (
                    <AuditPanel
                      rawReport={auditReport}
                      structured={auditStructured}
                      passed={Boolean(auditPassed)}
                    />
                  ) : (
                    <div className="p-4 text-center rounded-lg border border-dashed border-border bg-surface-sunken/40">
                      <p className="text-xs text-foreground-subtle">{t("system.auditEmptyHint")}</p>
                    </div>
                  )}
                </div>

                {/* Design Tokens 可视化展示 */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                      <Palette className="w-4 h-4 text-primary" />
                      <span>{t("system.tokensWorkbenchTitle")}</span>
                    </h4>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setShowRawTokens((prev) => !prev)}
                        className="px-2 py-0.5 rounded text-2xs font-medium transition-colors bg-muted/60 text-foreground-subtle hover:text-foreground hover:bg-muted"
                        title={showRawTokens ? t("system.tokensBackToViz") : t("system.tokensViewRaw")}
                      >
                        {showRawTokens ? t("system.tokensViewViz") : t("audit.rawView")}
                      </button>
                      {hasDesignSystem && (
                        <span className="text-2xs px-2 py-0.5 rounded-full bg-brand-soft text-brand-fg font-medium">
                          {t("system.dsLoaded")}
                        </span>
                      )}
                    </div>
                  </div>

                  {showRawTokens ? (
                    <div className="bg-surface-sunken p-3 rounded-lg border border-border">
                      <span className="text-xs font-medium text-foreground block mb-2">
                        {t("system.tokensRawTitle")}
                      </span>
                      <pre className="text-11 font-mono text-foreground-subtle max-h-72 overflow-y-auto">
                        {JSON.stringify(tokensData ?? designSystemData ?? {}, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <TokenVisualization tokens={tokensData} />
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 4: 源码与文件树 ===================== */}
        {activeTab === "files" && (
          <div className="flex-1 flex h-full overflow-hidden">
            {/* 左侧层级文件树 */}
            <div className="w-60 border-r border-border bg-surface-sunken/40 flex flex-col shrink-0 select-none">
              <div className="px-3 py-2 border-b border-border flex items-center justify-between text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5">
                  <Folder className="w-3.5 h-3.5 text-warning-fg" />
                  <span>{t("files.treeTitle")}</span>
                </span>
                <span className="text-2xs text-foreground-subtle font-mono">
                  {t("common.filesCountBadge", { n: files.length })}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {fileTree.length > 0 ? (
                  fileTree.map((node) => (
                    <FileTreeNodeItem
                      key={node.path}
                      node={node}
                      selectedFile={selectedFile}
                      collapsedDirs={collapsedDirs}
                      onToggleDir={toggleDir}
                      onSelectFile={setSelectedFile}
                    />
                  ))
                ) : (
                  <div className="p-4 text-center text-xs text-foreground-subtle">{t("files.emptyTree")}</div>
                )}
              </div>
            </div>

            {/* 右侧文件代码预览 */}
            <div className="flex-1 flex flex-col h-full overflow-hidden bg-card">
              <div className="px-4 py-2 border-b border-border bg-surface-raised flex items-center justify-between text-xs font-mono text-foreground shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCode className="w-3.5 h-3.5 text-brand-fg shrink-0" />
                  <span className="truncate">{selectedFile || t("files.unselected")}</span>
                </div>
                {selectedFile && (
                  <span className="text-2xs text-foreground-subtle uppercase shrink-0">
                    {selectedFile.split(".").pop()}
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-auto p-4 bg-surface-sunken">
                {selectedFile ? (
                  <pre className="text-xs font-mono text-foreground whitespace-pre-wrap leading-relaxed select-text">
                    {fileContent || t("files.loading")}
                  </pre>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-foreground-subtle">
                    {t("files.pickHint")}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
