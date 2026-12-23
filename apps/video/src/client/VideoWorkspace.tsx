"use client";

/**
 * 视频工坊工作台（npm 安装形态，经 clientEntry IIFE 送达）——装配壳：
 * 工具栏 + Tab 行 + 七面板切换 + 灯箱挂载。
 *
 * 样式与交互对齐平台设计体系：Tailwind 语义 token（bg-card / text-foreground /
 * text-brand-fg / bg-muted），亮暗双套跟随宿主系统，零硬编码色值——与
 * PptWorkspace 同构的薄壳姿态：只读投影沙箱产物，写操作永远走「对话 → agent」。
 * 数据全部经宿主签发的 request 走动作分发网关（POST /api/apps/video/action）。
 *
 * 模块结构（DP3 拆分，主壳 ≤300 行）：
 * - workspaceTypes.ts                 共享类型与纯工具
 * - parseTimeline.ts / parseCheck.ts  纯函数解析器（可直测）
 * - useWorkspaceActions               动作网关 + 清单/预览/工程切换编排
 * - useVariableForm                   变量表单草稿状态机
 * - panels/*                          七个展示型面板（props 注入，无自有动作）
 *
 * 文案（i18n P4 接入，design 同款机制）：经 useVideoT 自持双语字典；Tab
 * 判别值改 ASCII key，显示 label 经 "common.tab*" 字典。
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Clapperboard,
  Film,
  Images,
  LayoutGrid,
  ListChecks,
  ListTree,
  MonitorPlay,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import type { AppWorkspaceProps } from "@ginkgolab/app-sdk";
import { WorkspaceTabs, type WorkspaceTabItem } from "@ginkgolab/components/ui/tabs";
// 插件 IIFE 内无宿主 react-dom：下拉用零依赖 Select（自绘 listbox，无 Portal/
// 原生弹层）——Radix Select 的 Portal 在插件 shim 环境会崩
import { Select } from "@ginkgolab/components/ui/select";
import { useVideoT } from "./i18n";
import { useWorkspaceActions } from "./useWorkspaceActions";
import { useVariableForm } from "./useVariableForm";
import type { Tab } from "./workspaceTypes";
import { OverviewPanel } from "./panels/OverviewPanel";
import { PreviewPanel } from "./panels/PreviewPanel";
import { StoryboardPanel } from "./panels/StoryboardPanel";
import { SnapshotLightbox } from "./panels/SnapshotLightbox";
import { VariablesPanel } from "./panels/VariablesPanel";
import { TimelinePanel } from "./panels/TimelinePanel";
import { CheckPanel } from "./panels/CheckPanel";
import { RendersPanel } from "./panels/RendersPanel";

/** Tab 定义（ASCII 判别值 + 字典键 + 图标）：label 渲染时经 t 解析，视觉由平台 WorkspaceTabs 原语统一 */
const TAB_DEFS: { value: Tab; key: string; icon: ReactNode }[] = [
  { value: "overview", key: "common.tabOverview", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { value: "preview", key: "common.tabPreview", icon: <MonitorPlay className="w-3.5 h-3.5" /> },
  { value: "storyboard", key: "common.tabStoryboard", icon: <Images className="w-3.5 h-3.5" /> },
  { value: "variables", key: "common.tabVariables", icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  { value: "timeline", key: "common.tabTimeline", icon: <ListTree className="w-3.5 h-3.5" /> },
  { value: "check", key: "common.tabCheck", icon: <ListChecks className="w-3.5 h-3.5" /> },
  { value: "renders", key: "common.tabRenders", icon: <Film className="w-3.5 h-3.5" /> },
];

export function VideoWorkspace({ appId, sessionId, request, onClose }: AppWorkspaceProps) {
  const t = useVideoT();
  const actions = useWorkspaceActions(appId, sessionId, request);
  const vars = useVariableForm(actions.callAction, actions.setError, actions.reloadSnapshots);
  const [tab, setTab] = useState<Tab>("overview");
  const appIdStr = String(appId ?? "video");
  const tabs: WorkspaceTabItem<Tab>[] = TAB_DEFS.map((d) => ({
    value: d.value,
    label: t(d.key),
    icon: d.icon,
  }));

  const reloadSnapshots = actions.reloadSnapshots;
  // 故事板自动同步：Agent 在对话中生成关键帧后，工作台无需手动刷新；
  // 进入该 Tab 立即重拉 + 停留期间轻量轮询（隐藏标签页不轮询）。
  useEffect(() => {
    if (tab !== "storyboard") return;
    void reloadSnapshots();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void reloadSnapshots();
    }, 5000);
    return () => clearInterval(timer);
  }, [tab, reloadSnapshots]);

  /** Tab 级懒加载编排：预览拉链接、变量拉声明、时间线/检查按缓存直通 CLI */
  const loadTab = useCallback(
    async (next: Tab) => {
      if (next === "preview" && !actions.previewUrl && !actions.previewLoading) void actions.loadPreview();
      if (next === "variables") {
        vars.setVarSavedMsg(null); // 初次进 Tab 清上次保存提示（保存路径内的加载不清）
        void vars.loadVariables();
      }
      if ((next === "timeline" && !actions.timeline) || (next === "check" && !actions.check)) {
        actions.setTabLoading(next);
        try {
          if (next === "timeline") {
            const r = await actions.callAction("video_timeline");
            actions.setTimeline(r?.output ?? r?.error ?? t("workspace.timelineEmpty"));
            actions.setTimelineLabels(r?.labels ?? {});
          } else {
            const r = await actions.callAction("video_check");
            actions.setCheck(r?.output ?? r?.error ?? t("workspace.checkEmpty"));
          }
        } finally {
          actions.setTabLoading(null);
        }
      }
    },
    [actions, vars, t],
  );

  return (
    <div
      className="flex flex-col h-full bg-card border-l border-border select-none min-w-0"
      data-testid="video-workspace"
    >
      {/* 顶部工具栏（PptWorkspace 同款紧凑形态） */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/40 gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clapperboard className="w-4 h-4 text-brand-fg shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">{t("common.brandTitle")}</span>
          {/* 工程选择器：多工程时显示（单工程「自动」与唯一项等价，不渲染降噪） */}
          {actions.projects.length > 1 && (
            <Select
              value={actions.activeProject}
              onChange={actions.switchProject}
              options={[
                { value: "", label: t("common.projectAuto") },
                ...actions.projects.map((p) => ({ value: p.dir, label: p.title })),
              ]}
              className="w-40"
              title={t("common.projectSelectTitle")}
              ariaLabel={t("common.projectSelectAria")}
              testId="video-project-select"
            />
          )}
          <span className="text-2xs bg-muted px-1.5 rounded-full text-foreground-subtle shrink-0">
            {actions.projects.length > 0
              ? t("common.projectsRendersBadge", {
                  projects: actions.projects.length,
                  renders: actions.renders.length,
                })
              : t("common.noProjects")}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void actions.refresh()}
            disabled={actions.loading}
            className="p-1.5 text-foreground-subtle hover:text-foreground hover:bg-muted rounded-md transition-colors disabled:opacity-30"
            title={t("common.refreshProjects")}
            data-testid="video-refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${actions.loading ? "animate-spin" : ""}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-foreground-subtle hover:text-foreground hover:bg-muted rounded-md transition-colors text-xs"
              title={t("common.collapseWorkspace")}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Tab 行（平台 WorkspaceTabs 原语：托盘 + 激活片，与通用助手工作台一致） */}
      <div className="px-3 pt-2">
        <WorkspaceTabs
          tabs={tabs}
          value={tab}
          onChange={(next) => {
            setTab(next);
            void loadTab(next);
          }}
        />
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-auto p-4 text-xs text-foreground-subtle space-y-3">
        {actions.error && <div className="text-danger-fg">{actions.error}</div>}

        {tab === "overview" && <OverviewPanel projects={actions.projects} renders={actions.renders} />}

        {tab === "preview" && (
          <PreviewPanel
            previewUrl={actions.previewUrl}
            previewLoading={actions.previewLoading}
            error={actions.error}
            onLoad={() => void actions.loadPreview()}
            onStop={() => void actions.stopPreview()}
            onCopy={actions.copyPreviewLink}
            copied={actions.copiedLink}
          />
        )}

        {tab === "storyboard" && (
          <StoryboardPanel
            snapshots={actions.snapshots}
            appId={appIdStr}
            sessionId={actions.sid}
            onOpenLightbox={actions.setPreviewIdx}
          />
        )}

        {tab === "variables" && <VariablesPanel form={vars} />}

        {tab === "timeline" && (
          <TimelinePanel
            timeline={actions.timeline}
            labels={actions.timelineLabels}
            loading={actions.tabLoading === "timeline"}
          />
        )}

        {tab === "check" && <CheckPanel check={actions.check} loading={actions.tabLoading === "check"} />}

        {tab === "renders" && (
          <RendersPanel renders={actions.renders} appId={appIdStr} sessionId={actions.sid} />
        )}
      </div>

      {/* 关键帧大图预览（灯箱自含键盘交互；下标状态归 actions） */}
      {actions.previewIdx != null && (
        <SnapshotLightbox
          snapshots={actions.snapshots}
          index={actions.previewIdx}
          onNavigate={actions.setPreviewIdx}
          onClose={() => actions.setPreviewIdx(null)}
          appId={appIdStr}
          sessionId={actions.sid}
        />
      )}
    </div>
  );
}
