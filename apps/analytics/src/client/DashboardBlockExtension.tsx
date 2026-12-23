"use client";

/**
 * 消息内容块扩展（MessageBlockExtension 槽位，analytics 自持实现）：
 * ` ```ginkgo ` 围栏块的操作条——收藏到看板库 / 导出 PDF（打印链路）。
 *
 * v2 归账（基座 grid-layout-plan §6）：看板工具条整体自 analytics 自持——
 * 宿主只提供领域中立的通用槽位（MessageBlockExtensionProps），工具条 UI、
 * 收藏库 REST、活看板捕获（captureDashboardQueries）全部在本应用包内闭环。
 * 钉选 / 重新分析已随基座清理移除（用户裁决 2026-12-21）。
 *
 * 其余内容块（kind/text、其它 language）不渲染任何东西——扩展按块类型自行
 * 决定挂载什么，宿主零应用语义。
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Printer, Sparkles, Star } from "lucide-react";
import { Hint } from "@ginkgolab/components/ui/hint";
import type { MessageBlockExtensionProps } from "@ginkgolab/app-sdk";
import { analyticsManifest } from "../manifestMeta";
import { captureDashboardQueries } from "../dashboard-lib/dashboard/dashboardCapture";
import { useDashboardLibrary } from "../dashboard-lib/dashboard/useDashboardLibrary";
import { useAnalyticsT } from "./i18n";

/** 部署令牌由宿主 request 通道携带（authedFetch），hook 侧 authHeaders 恒空 */
const NO_AUTH_HEADERS = () => ({});

export function DashboardBlockExtension(props: MessageBlockExtensionProps) {
  // 宿主可能对任意内容块渲染本扩展：仅 ginkgo 围栏块挂看板工具条。
  // 判定放在 hooks 之前的外层（本组件不再调 hook），内层组件保持 hook 顺序稳定。
  if (props.kind !== "fenced" || props.language !== "ginkgo") return null;
  return <GinkgoDashboardToolbar {...props} />;
}

function GinkgoDashboardToolbar({
  raw,
  messageId,
  sessionId,
  isStreaming,
  request,
  notify,
  onPrint,
  precedingPrompt,
  activeSources,
  toolCalls,
}: MessageBlockExtensionProps) {
  const t = useAnalyticsT();
  // 宿主传入的 request 可能是非稳定引用（如内联箭头）：经 ref 收敛成稳定函数，
  // 避免 useDashboardLibrary 的取数 effect 因依赖变化反复重拉列表
  const requestRef = useRef(request);
  useEffect(() => {
    requestRef.current = request;
  }, [request]);
  const stableRequest = useCallback((path: string, init?: RequestInit) => requestRef.current(path, init), []);

  const { summaries, favorite } = useDashboardLibrary({
    baseUrl: `/api/apps/${analyticsManifest.id}/dashboards`,
    appId: analyticsManifest.id,
    authHeaders: NO_AUTH_HEADERS,
    request: stableRequest,
  });

  // 收藏状态按 origin.messageId 判定（同消息重复收藏 = 服务端覆盖更新）
  const favorited = summaries.some((s) => s.origin?.messageId === messageId);
  const [pending, setPending] = useState(false);

  const handleFavorite = useCallback(async () => {
    if (isStreaming || pending || !raw) return;
    setPending(true);
    try {
      // 活看板生成期捕获（P2-A）：该消息自身的工具调用记录 → queries/bindings；
      // 捕获失败静默降级为纯快照收藏（引擎内部吞错，绝不阻塞收藏主流程）
      const capture = captureDashboardQueries(
        raw,
        toolCalls ?? [],
        (activeSources ?? []).map((s) => ({ id: s.id })),
      );
      const wasFavorited = favorited;
      const res = await favorite({
        appId: analyticsManifest.id,
        dsl: raw,
        prompt: precedingPrompt,
        sourceNames: activeSources?.map((s) => s.name),
        origin: { messageId, ...(sessionId ? { sessionId } : {}) },
        ...(capture.queries.length > 0
          ? {
              queries: capture.queries,
              bindings: capture.bindings,
              ...(capture.transforms ? { transforms: capture.transforms } : {}),
            }
          : {}),
      });
      if (res.ok) {
        notify?.(
          wasFavorited ? t("dashboard.toast.favoriteUpdated") : t("dashboard.toast.favorited"),
          "success",
        );
      } else {
        notify?.(res.error || t("dashboard.toast.favoriteFailed"), "error");
      }
    } finally {
      setPending(false);
    }
  }, [
    isStreaming,
    pending,
    raw,
    toolCalls,
    activeSources,
    favorited,
    favorite,
    precedingPrompt,
    sessionId,
    messageId,
    notify,
    t,
  ]);

  return (
    <div className="no-print flex items-center justify-between text-xs font-semibold text-foreground-faint uppercase tracking-wider">
      <div className="flex items-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-brand-fg" />
        <span>{t("dashboard.title")}</span>
      </div>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={handleFavorite}
          disabled={isStreaming || pending}
          aria-label={
            favorited ? t("dashboard.favoritedAria") : t("dashboard.favoriteAria", { id: messageId })
          }
          title={favorited ? t("dashboard.favoritedTitle") : t("dashboard.favoriteTitle")}
          className={`flex items-center gap-1 text-2xs normal-case tracking-normal px-1.5 py-0.5 rounded transition-colors disabled:opacity-40 disabled:pointer-events-none ${
            favorited
              ? "text-warning-fg hover:bg-warning-soft"
              : "text-foreground-faint hover:text-warning-fg hover:bg-warning-soft"
          }`}
        >
          {pending ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Star className={`w-3 h-3 ${favorited ? "fill-current" : ""}`} />
          )}
          <span>{favorited ? t("dashboard.favorited") : t("dashboard.favorite")}</span>
        </button>
        {onPrint ? (
          <Hint label={t("dashboard.exportPdfHint")}>
            <button
              type="button"
              onClick={() => onPrint()}
              disabled={isStreaming}
              aria-label={t("dashboard.exportPdfAria", { id: messageId })}
              className="flex items-center gap-1 text-2xs normal-case tracking-normal text-foreground-faint hover:text-brand-fg px-1.5 py-0.5 rounded hover:bg-brand-soft disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <Printer className="w-3 h-3" />
              <span>{t("dashboard.exportPdf")}</span>
            </button>
          </Hint>
        ) : null}
      </div>
    </div>
  );
}
