"use client";

import { useState } from "react";
import { useAnalyticsT } from "./i18n";

/**
 * T4 追问面板（评审 Consider 2 自 AnalysisCanvas 提取）：
 * 占位示例 chips + 追问输入 + 发送/取消。发送 = onAction({ prompt,
 * params: { followupOf } })——params 走 actionPayload（SDK 契约：不持久化，
 * 不进保存面）；type 缺省 = 普通消息（无模式迁移副作用）。
 */
export interface FollowupPanelProps {
  /** 追问引用的看板 id（followupOf） */
  dashboardId: string;
  onAction: (action: { prompt: string; params?: Record<string, unknown> }) => void;
  onClose: () => void;
}

const CHIP_KEYS = ["followup.chipDimension", "followup.chipDrill"] as const;

export function FollowupPanel({ dashboardId, onAction, onClose }: FollowupPanelProps) {
  const t = useAnalyticsT();
  const [text, setText] = useState("");

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onAction({ prompt: trimmed, params: { followupOf: dashboardId } });
    onClose();
  };

  return (
    <div className="border-b border-border px-4 py-3 space-y-2 shrink-0" data-testid="followup-panel">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-2xs text-muted-foreground">{t("followup.examplesLabel")}</span>
        {CHIP_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setText(t(key))}
            className="text-2xs px-2 py-0.5 rounded-full border border-border text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors"
          >
            {t(key)}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          placeholder={t("followup.placeholder")}
          aria-label={t("followup.inputAria")}
          className="flex-1 h-8 px-3 text-xs rounded-lg border border-border bg-transparent text-foreground"
          style={{ minWidth: 0 }}
        />
        <button
          type="button"
          onClick={submit}
          disabled={!text.trim()}
          className="h-8 px-3 text-xs font-medium rounded-lg bg-brand-soft text-brand-fg border border-brand-border disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted transition-colors shrink-0"
        >
          {t("followup.send")}
        </button>
        <button
          type="button"
          onClick={() => {
            setText("");
            onClose();
          }}
          className="h-8 px-2 text-xs text-foreground-subtle hover:text-foreground rounded-lg hover:bg-muted transition-colors shrink-0"
        >
          {t("followup.cancel")}
        </button>
      </div>
    </div>
  );
}
