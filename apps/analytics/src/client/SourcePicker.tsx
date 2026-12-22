"use client";

import React, { useState, useRef, useEffect } from "react";
import { Database, Lock } from "lucide-react";
import { Checkbox } from "@ginkgolab/components/ui/checkbox";
import { evalPlanSuggestion } from "./modeSuggestion";
import { SourceProfileCard } from "./SourceProfileCard";
import { useAnalyticsT } from "./i18n";

export interface PickerSource {
  id: string;
  name: string;
  enabled: boolean;
}

/** T11b 画像卡负载（GET profile 投影；只读增强面，失败静默不渲染） */
interface ProfileTable {
  table: string;
  rowCount?: number | null;
  timeRange?: { field: string; min: string; max: string } | null;
  enums?: Array<{ field: string; top: Array<{ value: string; count: number }> }>;
}

interface ProfilePayload {
  available?: boolean;
  profile?: { tables?: ProfileTable[] };
}

export interface SourcePickerProps {
  /** 全量数据源列表（含禁用项，组件内部过滤） */
  sources?: PickerSource[];
  /** 当前会话选中的源 id；undefined = 全选 */
  selected?: string[];
  onChange?: (ids: string[]) => void;
  /** 会话开始后锁定：面板只读，仅可查看当前选择 */
  disabled?: boolean;
  className?: string;
  [key: string]: unknown;
}

/**
 * 会话级数据源多选器：勾选集即 session.enabledSources，改动立即写回。
 * 现已支持放置在输入栏底部工具行中，支持外部点击自动收起。
 */
export function SourcePicker({
  sources = [],
  selected,
  onChange = () => {},
  disabled,
  className = "",
}: SourcePickerProps) {
  const [open, setOpen] = useState(false);
  const t = useAnalyticsT();
  const containerRef = useRef<HTMLDivElement>(null);

  const enabled = sources.filter((s) => s.enabled !== false);
  const enabledIds = enabled.map((s) => s.id);
  const checkedIds = selected ?? enabledIds;
  const checkedCount = enabledIds.filter((id) => checkedIds.includes(id)).length;

  // T11b 画像卡：下拉展开时拉取关注源（单选即选中源；多选/全选取首个启用源）
  const focusSourceId = checkedIds.length === 1 ? checkedIds[0] : enabledIds[0];
  const [profileTable, setProfileTable] = useState<ProfileTable | null>(null);
  // T10 模式建议：画像信号（行数量级合计 / 表数）→ 本会话一次建议（纯文案，
  // 模式切换是宿主会话能力，应用不越权）
  const [planSuggestion, setPlanSuggestion] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!open || !focusSourceId) return;
    let cancelled = false;
    setProfileTable(null);
    setPlanSuggestion(undefined);
    fetch(`/api/apps/analytics/profile?sourceId=${encodeURIComponent(focusSourceId)}`)
      .then((res) => (res.ok ? (res.json() as Promise<ProfilePayload>) : null))
      .then((body) => {
        if (cancelled) return;
        const tables = body?.profile?.tables ?? [];
        const t = tables[0];
        if (t) setProfileTable(t);
        const totalRows = tables.reduce(
          (sum, x) => sum + (typeof x.rowCount === "number" ? x.rowCount : 0),
          0,
        );
        const suggestion = evalPlanSuggestion({
          sourceId: focusSourceId,
          totalRows,
          tableCount: tables.length,
        });
        if (suggestion.suggest && suggestion.reason) setPlanSuggestion(suggestion.reason);
      })
      .catch(() => {
        /* 画像/建议都是增强面：REST 不可达不渲染，选择主链路不受影响 */
      });
    return () => {
      cancelled = true;
    };
  }, [open, focusSourceId]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const toggle = (id: string) => {
    if (disabled) return;
    if (checkedIds.includes(id)) {
      onChange(checkedIds.filter((x) => x !== id));
    } else {
      onChange(enabledIds.filter((x) => x === id || checkedIds.includes(x)));
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={disabled ? t("picker.locked") : t("picker.title")}
        className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-foreground-subtle hover:text-foreground hover:bg-surface-raised transition-colors cursor-pointer select-none"
      >
        {disabled ? (
          <Lock className="w-3.5 h-3.5 text-foreground-faint shrink-0" />
        ) : (
          <Database className="w-3.5 h-3.5 text-brand-fg shrink-0" />
        )}
        <span className="font-medium truncate max-w-[120px] sm:max-w-[160px]">
          {t("picker.count", { selected: checkedCount, total: enabledIds.length })}
        </span>
      </button>

      {open && (
        <div
          role="group"
          aria-label={t("picker.aria")}
          className="absolute left-0 bottom-full mb-2 z-50 bg-card border border-border rounded-xl shadow-xl p-2 w-72 space-y-0.5 animate-in fade-in-0"
        >
          {disabled && (
            <div className="text-2xs text-foreground-faint flex items-center gap-1 px-2 py-1.5 border-b border-border-subtle mb-1">
              <Lock className="w-3 h-3" />
              <span>{t("picker.locked")}</span>
            </div>
          )}
          {enabled.length === 0 && (
            <div className="text-11 text-foreground-faint px-2 py-1.5">
              {t("picker.empty")}
            </div>
          )}
          {enabled.map((s) => (
            <label
              key={s.id}
              className="flex items-center gap-2 text-xs text-foreground-subtle cursor-pointer px-2 py-1.5 rounded-lg hover:bg-surface-sunken"
            >
              {/* button 属于 labelable 元素：点击行文本由 label 激活行为转发一次 click，
                  点击 checkbox 本体浏览器不再转发（target 已是控件）——两条路径均恰好 toggle 一次。
                  切勿再给行加 onClick：会与 label 转发叠加成双切换（取消又勾回） */}
              <Checkbox
                checked={checkedIds.includes(s.id)}
                onCheckedChange={() => toggle(s.id)}
                disabled={disabled}
                aria-label={s.name}
              />
              <span
                className={`truncate flex-1 ${disabled ? "cursor-not-allowed text-foreground-faint" : ""}`}
              >
                {s.name}
              </span>
            </label>
          ))}
          {/* T11b 画像卡 + T10 模式建议（评审 Consider 2 提取为纯展示组件） */}
          <SourceProfileCard table={profileTable} planSuggestion={planSuggestion} />
        </div>
      )}
    </div>
  );
}
