"use client";

import { useState } from "react";
import { useAnalyticsT } from "./i18n";

/**
 * T4 追问面板（评审 Consider 2 自 AnalysisCanvas 提取；M4 W2.1 增补筛选上下文）：
 * 占位示例 chips + 追问输入 + 发送/取消。发送 = onAction({ prompt,
 * params: { followupOf } })——params 走 actionPayload（SDK 契约：不持久化，
 * 不进保存面）；type 缺省 = 普通消息（无模式迁移副作用）。
 *
 * M4 交互闭环：当前看板的激活筛选（filterBus getFilterState(scopeId)）以
 * DATA-only 尾注随追问上送——模型知道用户正在看哪个切片，追问不再丢上下文。
 * 筛选值来自前端交互（非指令），拼入 prompt 正文按数据口径呈现。
 */
export interface FollowupPanelProps {
  /** 追问引用的看板 id（followupOf） */
  dashboardId: string;
  /** 当前作用域激活的筛选（field → value；空 = 无筛选上下文） */
  activeFilters?: Record<string, string>;
  /** 预填模板（点图追问等入口注入，用户仍可改） */
  initialText?: string;
  onAction: (action: { prompt: string; params?: Record<string, unknown> }) => void;
  onClose: () => void;
}

const CHIP_KEYS = ["followup.chipDimension", "followup.chipDrill"] as const;

/** 单值清洗：剥离换行/控制字符（防伪造尾注外的 prompt 行）+ 120 字符上限 */
function sanitizeFilterValue(v: string): string {
  return (
    v
      // eslint-disable-next-line no-control-regex -- 剥离控制字符正是本函数目的
      .replace(/[\u0000-\u001f\u007f]+/g, " ")
      .trim()
      .slice(0, 120)
  );
}

/** 筛选上下文 DATA-only 尾注（随 prompt 正文上送，非结构化指令；评审 R4 清洗） */
function renderFilterSuffix(filters: Record<string, string>): string {
  const pairs = Object.entries(filters)
    .filter(([k, v]) => k.trim() && v.trim())
    .slice(0, 8)
    .map(([k, v]) => `${sanitizeFilterValue(k)}=${sanitizeFilterValue(v)}`);
  if (pairs.length === 0) return "";
  return `（当前看板筛选：${pairs.join("；")}）`;
}

export function FollowupPanel({
  dashboardId,
  activeFilters,
  initialText,
  onAction,
  onClose,
}: FollowupPanelProps) {
  const t = useAnalyticsT();
  const [text, setText] = useState(initialText ?? "");

  const filterSuffix = activeFilters ? renderFilterSuffix(activeFilters) : "";
  const hasFilters = filterSuffix !== "";

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onAction({
      prompt: filterSuffix ? `${trimmed}${filterSuffix}` : trimmed,
      params: { followupOf: dashboardId },
    });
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
        {hasFilters && (
          <button
            type="button"
            onClick={() => setText(t("followup.chipFiltered"))}
            className="text-2xs px-2 py-0.5 rounded-full border border-brand-border text-brand-fg bg-brand-soft/60 hover:bg-brand-soft transition-colors"
          >
            {t("followup.chipFiltered")}
          </button>
        )}
      </div>
      {hasFilters && (
        <div className="flex items-center gap-1.5 flex-wrap" aria-label={t("followup.filtersLabel")}>
          <span className="text-2xs text-muted-foreground">{t("followup.filtersLabel")}</span>
          {Object.entries(activeFilters ?? {})
            .slice(0, 6)
            .map(([k, v]) => (
              <span
                key={k}
                className="text-2xs px-1.5 py-0.5 rounded bg-muted text-foreground-subtle"
              >
                {sanitizeFilterValue(k)}={sanitizeFilterValue(v)}
              </span>
            ))}
        </div>
      )}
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
