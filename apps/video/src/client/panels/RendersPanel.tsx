"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
/** 成片 Tab：渲染产物列表（下载链接 + 内嵌播放器）+ 最近失败归因卡（T5）。 */
import { useVideoT } from "../i18n";
import { formatBytes, workspaceFileUrl, type RenderItem } from "../workspaceTypes";

/** GET video_render_failure（dispatchAction 投影）负载 */
interface FailurePayload {
  none?: boolean;
  stale?: boolean;
  error?: string;
  attribution?: { category: string; label: string; advice: string; affectedFiles: string[] } | null;
}

export function RendersPanel({
  renders,
  appId,
  sessionId,
}: {
  renders: RenderItem[];
  appId: string;
  sessionId: string;
}) {
  const t = useVideoT();
  // T5 归因卡（增强面）：拉取最近一次失败渲染的分类归因；失败已过时
  // （后续渲染成功）/ 无失败 / fetch 失败 → 不渲染卡片
  const [failure, setFailure] = useState<FailurePayload | null>(null);
  const [failureLoaded, setFailureLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/apps/video/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "video_render_failure" }),
    })
      .then((res) => (res.ok ? (res.json() as Promise<FailurePayload>) : null))
      .then((body) => {
        if (!cancelled) {
          setFailure(body);
          setFailureLoaded(true);
        }
      })
      .catch(() => {
        /* 静默：归因卡是增强面 */
        setFailureLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const showFailure = failureLoaded && failure != null && failure.none !== true && failure.stale !== true;

  return (
    <div className="flex flex-col gap-4">
      {showFailure && (
        <div
          className="rounded-xl border p-3 space-y-1.5"
          style={{
            borderColor: "rgba(239, 68, 68, 0.35)",
            backgroundColor: "rgba(239, 68, 68, 0.08)",
          }}
          data-testid="render-failure-card"
        >
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#b91c1c" }}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {t("workspace.renderFailureTitle")}
            {failure?.attribution && (
              <span
                className="text-2xs px-2 py-0.5 rounded-full border shrink-0"
                style={{ color: "#b91c1c", borderColor: "rgba(239, 68, 68, 0.35)" }}
              >
                {failure.attribution.label}
              </span>
            )}
          </div>
          {failure?.attribution && (
            <div className="text-11 text-foreground-subtle" style={{ lineHeight: 1.5 }}>
              {failure.attribution.advice}
            </div>
          )}
          {failure?.attribution?.affectedFiles && failure.attribution.affectedFiles.length > 0 && (
            <div className="text-11 text-foreground-faint truncate">
              {t("workspace.renderFailureFiles", {
                files: failure.attribution.affectedFiles.join("、"),
              })}
            </div>
          )}
          {failure?.error && (
            <details className="text-11 text-muted-foreground">
              <summary className="cursor-pointer">{t("common.rawError")}</summary>
              <pre className="mt-1 whitespace-pre-wrap break-all">{failure.error}</pre>
            </details>
          )}
        </div>
      )}
      {renders.length === 0 ? (
        <div>{t("common.noRendersYet")}</div>
      ) : (
        renders.map((r) => {
          const url = workspaceFileUrl(appId, sessionId, r.path);
          return (
            <div key={r.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline gap-2">
                <span className="font-medium text-foreground">{r.name}</span>
                <span className="text-11">{formatBytes(r.sizeBytes)}</span>
                {url && (
                  <a href={url} download={r.name} className="text-brand-fg text-11 hover:underline">
                    {t("workspace.renderDownload")}
                  </a>
                )}
              </div>
              {url && (
                // 沙箱产物经宿主只读投影直出（raw MIME 白名单含 video/mp4，Range 206 已支持）
                <video controls src={url} className="w-full max-h-72 rounded-lg bg-black" />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
