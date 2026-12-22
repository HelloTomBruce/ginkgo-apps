"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, RefreshCw, AlertTriangle, Lightbulb, ListOrdered, PieChart } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@ginkgolab/components/ui/dialog";
import { useAnalyticsT } from "./i18n";

/** 查看契约：GET /api/apps/analytics/methodology 的 cards 项（不含 executeGuidance——LLM prompt 内部件） */
interface MethodCardView {
  id: string;
  name: string;
  when: string;
  steps: string[];
  chartPairing: string[];
  source: "builtin" | "user";
}

interface MethodologyResponse {
  cards: MethodCardView[];
  counts: { builtin: number; user: number; overridden: number };
  skipped: { cardId: string; reason: string }[];
}

interface MethodologyModalProps {
  /** 打开时拉取最新方法论库 */
  open: boolean;
  onClose: () => void;
}

/** 取数结果：字符串 = 错误消息（模块级函数，setState 只发生在调用方的 then 回调） */
type MethodologyPayload = MethodologyResponse | string;

async function fetchMethodology(): Promise<MethodologyPayload> {
  try {
    const res = await fetch("/api/apps/analytics/methodology");
    if (!res.ok) return `HTTP ${res.status}`;
    const body: unknown = await res.json();
    if (typeof body !== "object" || body === null || !Array.isArray((body as MethodologyResponse).cards)) {
      return `HTTP ${res.status}: unexpected body`;
    }
    return body as MethodologyResponse;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/**
 * 分析方法论查看入口：浏览与分析时实际注入一致的合并卡集
 * （内置卡 + data/methodology/*.json 用户卡，同 id 覆盖）。
 * 打开时按需拉取；加载失败展示错误态与重试。
 */
export function MethodologyModal({ open, onClose }: MethodologyModalProps) {
  const t = useAnalyticsT();
  const [data, setData] = useState<MethodologyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** 重试等事件处理器置位；effect 路径靠派生 loading 兜底 */
  const [busy, setBusy] = useState(false);
  const loading = busy || (open && !data && !error);

  const applyResult = useCallback((result: MethodologyPayload) => {
    if (typeof result === "string") setError(result);
    else {
      setData(result);
      setError(null);
    }
    setBusy(false);
  }, []);

  // 打开时拉取：setState 只发生在 promise 回调中，避免 effect 内同步 setState 级联渲染
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetchMethodology().then((result) => {
      if (!cancelled) applyResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [open, applyResult]);

  const retry = () => {
    setBusy(true);
    void fetchMethodology().then(applyResult);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-w-[calc(100%-2rem)] sm:max-w-2xl max-h-[85vh] w-full p-0 gap-0 rounded-2xl bg-card border border-border shadow-2xl overflow-hidden flex flex-col"
      >
        <DialogTitle className="sr-only">{t("methodology.title")}</DialogTitle>

        {/* 头部 */}
        <div className="flex items-center gap-2.5 px-5 py-4 border-b border-border shrink-0">
          <div className="w-8 h-8 rounded-lg bg-brand-solid flex items-center justify-center text-brand-on-solid shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-sm">{t("methodology.title")}</h2>
            <p className="text-11 text-foreground-faint">{t("methodology.desc")}</p>
          </div>
          {data && (
            <div className="text-11 text-foreground-faint shrink-0 text-right leading-relaxed">
              {t("methodology.counts.builtin", { builtin: data.counts.builtin })}
              {data.counts.user > 0 && t("methodology.counts.user", { user: data.counts.user })}
              {data.counts.overridden > 0 && t("methodology.counts.overridden", { overridden: data.counts.overridden })}
            </div>
          )}
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && (
            <div className="py-12 text-center text-xs text-foreground-faint">{t("methodology.loading")}</div>
          )}

          {!loading && error && (
            <div className="py-10 text-center space-y-3">
              <AlertTriangle className="w-5 h-5 mx-auto text-warning-fg" />
              <p className="text-xs text-muted-foreground">{t("methodology.loadError", { error })}</p>
              <button
                onClick={retry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-solid hover:bg-brand-solid-hover text-brand-on-solid text-xs font-medium transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t("methodology.retry")}
              </button>
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-3">
              {data.cards.map((card) => (
                <MethodCardItem key={card.id} card={card} t={t} />
              ))}
              {data.skipped.length > 0 && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-warning-soft text-11 text-warning-fg-strong leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {t("methodology.skipped", { count: data.skipped.length })}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部：用户卡扩展提示 */}
        <div className="px-5 py-3 border-t border-border-subtle bg-surface-sunken/50 shrink-0">
          <p className="text-11 text-foreground-faint leading-relaxed">
            {t("methodology.footer", { path: "data/methodology/*.json" })}
            <code className="px-1 py-0.5 rounded bg-muted text-muted-foreground">
              data/methodology/*.json
            </code>{" "}
            放置卡定义（单卡对象或数组，同 id 覆盖内置），重启后生效。
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 单张方法卡：名称/id/来源 + 适用信号 + 分析步骤 + 图表配对 */
function MethodCardItem({ card, t }: { card: MethodCardView; t: (key: string) => string }) {
  return (
    <div className="p-3.5 rounded-xl border border-border/80 bg-surface-sunken/50 space-y-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-xs text-foreground-subtle">{card.name}</span>
        <span className="px-1.5 py-0.5 rounded bg-muted text-2xs font-mono text-foreground-faint">
          {card.id}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded text-2xs font-medium ${
            card.source === "user" ? "bg-brand-soft text-brand-fg" : "bg-muted text-foreground-faint"
          }`}
        >
          {card.source === "user" ? t("methodology.cardSourceUser") : t("methodology.cardSourceBuiltin")}
        </span>
      </div>

      <div className="flex items-start gap-1.5 text-11 text-muted-foreground leading-relaxed">
        <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-warning-fg" />
        <span>{card.when}</span>
      </div>

      <div className="flex items-start gap-1.5 text-11 text-muted-foreground">
        <ListOrdered className="w-3.5 h-3.5 shrink-0 mt-0.5 text-foreground-faint" />
        <ol className="space-y-0.5 leading-relaxed">
          {card.steps.map((step, i) => (
            <li key={i} className="flex gap-1.5">
              <span className="text-foreground-faint tabular-nums">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-11 text-foreground-faint">
        <PieChart className="w-3.5 h-3.5 shrink-0" />
        {card.chartPairing.map((name) => (
          <span key={name} className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
