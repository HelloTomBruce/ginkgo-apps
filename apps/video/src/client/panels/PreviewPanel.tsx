"use client";

/**
 * 预览 Tab：L4 活预览（HyperFrames Studio 实时可交互预览）。
 * 形态为**独立窗口**（跨源嵌入受 Studio 安全策略限制，不走 iframe）：
 * 链接由服务端动作网关产出（会话级状态目录隔离，fragment 即本会话工程），
 * 客户端不做二次改写。
 * 文案经 useVideoT 自持双语字典（i18n P4 接入）。
 */
import { useVideoT } from "../i18n";

export function PreviewPanel({
  previewUrl,
  previewLoading,
  error,
  onLoad,
  onStop,
  onCopy,
  copied,
}: {
  previewUrl: string | null;
  previewLoading: boolean;
  error: string | null;
  onLoad: () => void;
  onStop: () => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const t = useVideoT();
  return (
    <div className="flex flex-col gap-3 h-full">
      <div className="flex items-center gap-2">
        <span className="text-11 text-foreground-subtle">{t("workspace.previewIntro")}</span>
        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onLoad}
            disabled={previewLoading}
            className="px-2.5 py-1 rounded-md border border-border text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40 text-11"
          >
            {previewLoading
              ? t("workspace.previewStarting")
              : previewUrl
                ? t("workspace.previewRefreshLink")
                : t("workspace.previewStart")}
          </button>
          {previewUrl && (
            <button
              type="button"
              onClick={onStop}
              className="px-2.5 py-1 rounded-md border border-border text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors text-11"
            >
              {t("workspace.previewStop")}
            </button>
          )}
        </span>
      </div>
      {error && <div className="text-danger-fg text-xs">{error}</div>}
      {previewUrl ? (
        <div className="rounded-md border border-border bg-muted/30 px-4 py-4 space-y-3">
          <div className="text-foreground font-medium text-sm">{t("workspace.previewRunning")}</div>
          <div className="font-mono text-11 text-foreground-subtle truncate">{previewUrl}</div>
          <div className="flex items-center gap-2 pt-1">
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener"
              className="px-3 py-1.5 rounded-md bg-foreground text-background text-xs font-medium hover:opacity-90 transition-opacity"
            >
              {t("workspace.previewOpenNewWindow")}
            </a>
            <button
              type="button"
              onClick={onCopy}
              className="px-3 py-1.5 rounded-md border border-border text-foreground-subtle hover:text-foreground transition-colors text-xs"
            >
              {copied ? t("workspace.previewCopied") : t("workspace.previewCopyLink")}
            </button>
          </div>
          <div className="text-11 text-foreground-subtle">{t("workspace.previewBestInWindow")}</div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-foreground-subtle rounded-md border border-border bg-muted/30 px-4 text-center">
          {previewLoading ? t("workspace.previewCompiling") : t("workspace.previewIdleGuidance")}
        </div>
      )}
    </div>
  );
}
