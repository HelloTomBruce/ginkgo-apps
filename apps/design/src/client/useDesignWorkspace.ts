"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import type { BoardDetail, DashboardArtifact } from "../server/cliBridge";
import { isDesignArtifact, buildFileTree, type FileTreeNode } from "./designArtifacts";
import type { StructuredAuditReport } from "../server/auditReport";
import { useDesignT } from "./i18n";

/** 设计状态接口数据（网关 action=status 返回） */
interface DesignStatusData {
  hasCanvas?: boolean;
  canvasTitle?: string;
  boardCount?: number;
  boardsDetail?: BoardDetail[];
  dashboards?: DashboardArtifact[];
  previewUrl?: string;
  systemPreviewUrl?: string;
  hasDesignSystem?: boolean;
  designSystem?: Record<string, unknown>;
  /** project/tokens.json 结构化内容（Token 可视化数据面） */
  tokens?: Record<string, unknown>;
}

/** 设计工坊文件清单项 */
export interface DesignFileItem {
  name: string;
  path: string;
  type?: string;
  size?: number;
  updatedAt?: number;
}

export interface UseDesignWorkspaceOptions {
  /** 当前会话 ID（网关归属权校验必需；缺省则不发起任何数据请求） */
  sessionId?: string;
  /** 当前应用 ID */
  appId?: string;
  /** 当前激活 Tab（files Tab 自动补查与 canvas Tab 探活轮询依赖） */
  activeTab: "canvas" | "data" | "system" | "files";
}

/**
 * 设计工坊工作台数据域 Hook：
 * 收拢状态、网关调用（单通道 /api/apps/design/action）、加载与探活轮询；
 * 渲染组件仅消费返回值，不含任何取数逻辑。
 *
 * 安全线约束：仅携带 sessionId/appId 标识符，工作区物理目录一律由
 * 服务端网关按会话归属解析，客户端不透传任何文件系统路径。
 */
export function useDesignWorkspace({ sessionId, appId, activeTab }: UseDesignWorkspaceOptions) {
  const t = useDesignT();
  // 翻译函数经 ref 供稳定 useCallback 内部读取：useDesignT 每渲染返回新闭包
  // （语言切换重渲染设计），若直连依赖链（sendAppAction→loadDesignStatus→
  // refreshAll→mount effect），每次渲染依赖全变 → effect 以渲染速度自循环
  // （实测 1150 请求/秒 + 按钮「正在启动」闪烁）。ref 保持语言响应性且链稳定。
  const tRef = useRef(t);
  tRef.current = t;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [systemPreviewUrl, setSystemPreviewUrl] = useState<string | null>(null);
  const [canvasTitle, setCanvasTitle] = useState<string>("");
  const [boardCount, setBoardCount] = useState<number>(0);
  const [boardsDetail, setBoardsDetail] = useState<BoardDetail[]>([]);
  const [dashboards, setDashboards] = useState<DashboardArtifact[]>([]);
  const [selectedDashboardId, setSelectedDashboardId] = useState<string | null>(null);
  const [dashboardHtml, setDashboardHtml] = useState<string>("");
  const [hasCanvas, setHasCanvas] = useState<boolean>(false);
  const [hasDesignSystem, setHasDesignSystem] = useState<boolean>(false);
  const [designSystemData, setDesignSystemData] = useState<Record<string, unknown> | null>(null);
  /** project/tokens.json 结构化内容（Token 可视化三视图数据面；缺失为 null 走引导态） */
  const [tokensData, setTokensData] = useState<Record<string, unknown> | null>(null);
  const [auditReport, setAuditReport] = useState<string | null>(null);
  const [auditPassed, setAuditPassed] = useState<boolean | null>(null);
  /** audit 结构化报告（解析失败为 null → 面板回落原文，不吞） */
  const [auditStructured, setAuditStructured] = useState<StructuredAuditReport | null>(null);
  const [files, setFiles] = useState<DesignFileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  /** 最近一次工作台动作（启停服务等）的失败原因：直接展示在 UI，不再只落 console */
  const [actionError, setActionError] = useState<string | null>(null);
  const pollTriesRef = useRef(0);

  const fileTree = useMemo(() => buildFileTree(files), [files]);

  // 当前激活的数据看板对象
  const activeDashboard = useMemo(() => {
    return dashboards.find((d) => d.id === selectedDashboardId) || dashboards[0] || null;
  }, [dashboards, selectedDashboardId]);

  // 通用网关调用（单通道：POST /api/apps/design/action）
  const sendAppAction = useCallback(
    async (action: string, payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> => {
      if (!sessionId) {
        throw new Error(tRef.current("hook.noSessionId"));
      }
      const res = await fetch("/api/apps/design/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload, sessionId, appId }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new Error(
          `${tRef.current("hook.gatewayFail", { action, status: res.status })}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        );
      }
      return (await res.json()) as Record<string, unknown>;
    },
    [sessionId, appId],
  );

  // 1. 加载设计状态
  // quiet：后台探活轮询专用——不驱动全局 isLoading（启动按钮渲染该状态，
  // 2.5s 探测一次会让按钮在「正在启动/立即启动」间闪烁）；用户手点刷新
  // 保持忙碌反馈。
  const loadDesignStatus = useCallback(
    async (opts?: { quiet?: boolean }) => {
      if (!sessionId) return;
      try {
        if (!opts?.quiet) setIsLoading(true);
        const data = (await sendAppAction("status")) as DesignStatusData;
        setHasCanvas(Boolean(data.hasCanvas));
        if (data.canvasTitle) setCanvasTitle(data.canvasTitle);
        setBoardCount(data.boardCount || 0);
        if (Array.isArray(data.boardsDetail)) {
          setBoardsDetail(data.boardsDetail);
        }
        if (Array.isArray(data.dashboards)) {
          setDashboards(data.dashboards);
          // 函数式更新：已选中时返回同一引用（零 state 变更）——避免把
          // selectedDashboardId 挂进本回调依赖造成身份链每轮抖动
          if (data.dashboards.length > 0) {
            const firstDashboardId = data.dashboards[0].id;
            setSelectedDashboardId((prev) => prev ?? firstDashboardId);
          }
        }
        if (data.previewUrl) setPreviewUrl(data.previewUrl);
        if (data.systemPreviewUrl) setSystemPreviewUrl(data.systemPreviewUrl);
        setHasDesignSystem(Boolean(data.hasDesignSystem));
        if (data.designSystem) setDesignSystemData(data.designSystem);
        // tokens.json 内容每次 status 刷新即覆盖（含删除后的清空，不做陈旧缓存）
        setTokensData(data.tokens ?? null);
      } catch (err) {
        console.error("Failed to load design status:", err);
      } finally {
        setIsLoading(false);
      }
    },
    [sendAppAction, sessionId],
  );

  // 2. 加载工作区文件树（设计产物清单）
  const loadFiles = useCallback(async () => {
    if (!sessionId) return;
    const query = new URLSearchParams({ appId: appId || "design", sessionId });
    try {
      const res = await fetch(`/api/workspace?${query.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.files)) {
        // 过滤目录项，且严格只保留设计工坊专属产物（project/ 下画板、数据看板、Tokens规范等）
        const designFiles = (data.files as DesignFileItem[]).filter(
          (f) => f.type !== "directory" && isDesignArtifact(f.path),
        );
        setFiles(designFiles);
        if (designFiles.length > 0) {
          setSelectedFile((prev) => {
            if (prev && designFiles.some((f) => f.path === prev)) return prev;
            return designFiles[0].path;
          });
        } else {
          setSelectedFile(null);
        }
      }
    } catch {
      // ignore
    }
  }, [appId, sessionId]);

  // 3. 读取单个文件内容
  const loadFileContent = useCallback(
    async (filePath: string): Promise<string> => {
      if (!sessionId) return "";
      const query = new URLSearchParams({ filePath, appId: appId || "design", sessionId });
      try {
        const res = await fetch(`/api/workspace?${query.toString()}`);
        if (res.ok) {
          const data = await res.json();
          return (data.content as string) || "";
        }
      } catch {
        // ignore
      }
      return "";
    },
    [appId, sessionId],
  );

  // 刷新全部（状态 + 产物清单）
  const refreshAll = useCallback(async () => {
    await Promise.allSettled([loadDesignStatus(), loadFiles()]);
  }, [loadDesignStatus, loadFiles]);

  // 初始化加载
  useEffect(() => {
    let isCancelled = false;
    void (async () => {
      if (!isCancelled) {
        await refreshAll();
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [refreshAll]);

  // 切到 files Tab 且列表为空时，自动补查刷新文件树
  useEffect(() => {
    let isCancelled = false;
    if (activeTab === "files" && sessionId && files.length === 0) {
      void (async () => {
        if (!isCancelled) {
          await loadFiles();
        }
      })();
    }
    return () => {
      isCancelled = true;
    };
  }, [activeTab, sessionId, files.length, loadFiles]);

  // 读取选中文件的内容（用于 Files Tab）
  useEffect(() => {
    let isCancelled = false;
    if (!selectedFile) return;
    void (async () => {
      const content = await loadFileContent(selectedFile);
      if (!isCancelled) {
        setFileContent(content);
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [selectedFile, loadFileContent]);

  // 读取选中 Claude Data 看板的 HTML 内容
  useEffect(() => {
    let isCancelled = false;
    void (async () => {
      if (!activeDashboard?.relativePath) {
        if (!isCancelled) setDashboardHtml("");
        return;
      }
      const content = await loadFileContent(activeDashboard.relativePath);
      if (!isCancelled) {
        setDashboardHtml(content);
      }
    })();
    return () => {
      isCancelled = true;
    };
  }, [activeDashboard, loadFileContent]);

  // 智能探活轮询：处于画板或规范 Tab 且对应服务 URL 为空时，定时探测服务是否由 Agent 或后台启动
  useEffect(() => {
    const needsCanvasPoll = activeTab === "canvas" && !previewUrl;
    const needsSystemPoll = activeTab === "system" && hasDesignSystem && !systemPreviewUrl;

    if (!needsCanvasPoll && !needsSystemPoll) {
      pollTriesRef.current = 0;
      return;
    }
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (pollTriesRef.current >= 12) {
        clearInterval(interval);
        return;
      }
      pollTriesRef.current += 1;
      void loadDesignStatus({ quiet: true });
    }, 2500);
    return () => clearInterval(interval);
  }, [activeTab, previewUrl, systemPreviewUrl, hasDesignSystem, loadDesignStatus]);

  // 网关动作失败约定：HTTP 200 但 body 带非空 error 字段（如 CLI 依赖/产物校验失败）
  const throwIfActionError = useCallback((data: Record<string, unknown>) => {
    if (typeof data.error === "string" && data.error.trim()) {
      throw new Error(data.error.trim());
    }
  }, []);

  // 4. 启动画板预览服务
  const handleStartServe = useCallback(async () => {
    setActionError(null);
    try {
      setIsLoading(true);
      const data = await sendAppAction("serve");
      throwIfActionError(data);
      if (typeof data.url === "string") {
        setPreviewUrl(data.url);
      }
    } catch (err) {
      console.error("Failed to start serve:", err);
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [sendAppAction, throwIfActionError]);

  // 5. 停止画板预览服务
  const handleStopServe = useCallback(async () => {
    setActionError(null);
    try {
      setIsLoading(true);
      const data = await sendAppAction("stop");
      throwIfActionError(data);
      setPreviewUrl(null);
    } catch (err) {
      console.error("Failed to stop serve:", err);
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [sendAppAction, throwIfActionError]);

  // 6. 启动设计系统预览服务 (claude-design-system open)
  const handleStartSystemServe = useCallback(async () => {
    setActionError(null);
    try {
      setIsLoading(true);
      const data = await sendAppAction("serve_system");
      throwIfActionError(data);
      if (typeof data.url === "string") {
        setSystemPreviewUrl(data.url);
      }
    } catch (err) {
      console.error("Failed to start system serve:", err);
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [sendAppAction, throwIfActionError]);

  // 7. 停止设计系统预览服务 (claude-design-system stop)
  const handleStopSystemServe = useCallback(async () => {
    setActionError(null);
    try {
      setIsLoading(true);
      const data = await sendAppAction("stop_system");
      throwIfActionError(data);
      setSystemPreviewUrl(null);
    } catch (err) {
      console.error("Failed to stop system serve:", err);
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  }, [sendAppAction, throwIfActionError]);

  const clearActionError = useCallback(() => setActionError(null), []);

  // 8. 执行设计系统 Token 审查
  const handleRunAudit = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await sendAppAction("audit");
      setAuditReport(typeof data.report === "string" ? data.report : t("audit.noReportFallback"));
      setAuditPassed(Boolean(data.passed));
      setAuditStructured(
        data.structured && typeof data.structured === "object"
          ? (data.structured as StructuredAuditReport)
          : null,
      );
    } catch (err) {
      setAuditReport(`${t("audit.runFail")}: ${String(err)}`);
      setAuditPassed(false);
      // 清空上一轮结构化结果：失败时面板只显示失败原文，
      // 不让旧审查的违规表/使用率冒充本轮结果
      setAuditStructured(null);
    } finally {
      setIsLoading(false);
    }
  }, [sendAppAction, t]);

  return {
    // 数据
    previewUrl,
    systemPreviewUrl,
    canvasTitle,
    boardCount,
    boardsDetail,
    dashboards,
    selectedDashboardId,
    dashboardHtml,
    hasCanvas,
    hasDesignSystem,
    designSystemData,
    tokensData,
    auditReport,
    auditPassed,
    auditStructured,
    files,
    selectedFile,
    fileContent,
    isLoading,
    actionError,
    // 派生
    fileTree,
    activeDashboard,
    // 动作
    loadDesignStatus,
    loadFiles,
    refreshAll,
    setSelectedDashboardId,
    setSelectedFile,
    handleStartServe,
    handleStopServe,
    handleStartSystemServe,
    handleStopSystemServe,
    handleRunAudit,
    clearActionError,
  };
}

export type { FileTreeNode };
