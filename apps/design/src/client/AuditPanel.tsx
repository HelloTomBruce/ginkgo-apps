"use client";

import React, { useState, useEffect } from "react";
import { CheckCircle2, AlertCircle, FileWarning } from "lucide-react";
import type { StructuredAuditReport } from "../server/auditReport";
import { useDesignT } from "./i18n";

/**
 * 审计面板（audit 报告结构化渲染，三段）：
 * 1. 指标段——通过状态 + Token 使用率；
 * 2. 违规分布表——按文件分组（高危文件置顶），行号 / 硬编码值 / 原文片段；
 * 3. 原文兜底——解析失败（structured 为 null）或用户显式切换时显示 CLI 原文。
 * 样式遵循 gk-ds-audit-* scoped 约定。
 */

export interface AuditPanelProps {
  /** CLI 原文（兜底视图与解析数据源） */
  rawReport: string;
  /** 结构化报告（解析失败为 null → 自动原文兜底） */
  structured: StructuredAuditReport | null;
  passed: boolean;
}

export function AuditPanel({ rawReport, structured, passed }: AuditPanelProps) {
  const t = useDesignT();
  const [showRaw, setShowRaw] = useState(!structured);

  // 结构化结果翻转（重复审查成功↔失败）时同步视图态：
  // useState 初值只在挂载时取，不同步会让面板停留在旧视图（O3）
  useEffect(() => {
    setShowRaw(!structured);
  }, [structured]);

  return (
    <div className="gk-ds-audit space-y-3" data-testid="gk-ds-audit-root">
      <style>{`.gk-ds-audit-value { max-width: 130px; } .gk-ds-audit-snippet { max-width: 260px; }`}</style>

      {/* 段 1：指标段 */}
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
          passed
            ? "bg-success-soft/30 border-success-soft text-success-fg"
            : "bg-warning-soft/30 border-warning-soft text-warning-fg"
        }`}
        data-testid="gk-ds-audit-summary"
      >
        {passed ? (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 shrink-0" />
        )}
        <span className="font-medium">{passed ? t("audit.passed") : t("audit.violations")}</span>
        {structured && (
          <span className="ml-auto flex items-center gap-2 text-11 font-mono">
            <span>{t("audit.violationCount", { n: structured.totalViolations })}</span>
            <span>{t("audit.fileCount", { n: structured.fileCount })}</span>
            {structured.tokenUsageRate !== null && (
              <span data-testid="gk-ds-audit-usage">
                {t("audit.tokenUsage", { pct: (structured.tokenUsageRate * 100).toFixed(1) })}
              </span>
            )}
          </span>
        )}
      </div>

      {/* 段 2：违规分布表（高危文件置顶，由解析层排序保证） */}
      {structured && structured.violationsByFile.length > 0 && !showRaw && (
        <div className="rounded-lg border border-border overflow-hidden" data-testid="gk-ds-audit-table">
          <table className="w-full text-11">
            <thead>
              <tr className="bg-surface-sunken text-left text-foreground-subtle">
                <th className="px-2 py-1 font-medium">{t("audit.colFile")}</th>
                <th className="px-2 py-1 font-medium">{t("audit.colLine")}</th>
                <th className="px-2 py-1 font-medium">{t("audit.colValue")}</th>
                <th className="px-2 py-1 font-medium hidden md:table-cell">{t("audit.colSnippet")}</th>
              </tr>
            </thead>
            <tbody>
              {structured.violationsByFile.map((group) =>
                group.violations.map((v, vi) => (
                  <tr
                    key={`${group.file}:${v.line}:${vi}`}
                    className="border-t border-border-subtle"
                    data-testid="gk-ds-audit-row"
                  >
                    {/* rowSpan 已占据同组后续行的第 1 列槽位——文件格必须整格条件渲染，
                        后续行再渲染空 td 会被排到第 2 列造成整行右移 */}
                    {vi === 0 && (
                      <td
                        className="px-2 py-1 font-mono text-foreground truncate"
                        rowSpan={group.violations.length}
                      >
                        <span className="inline-flex items-center gap-1">
                          <FileWarning className="w-3 h-3 text-warning-fg shrink-0" />
                          {group.file}
                        </span>
                      </td>
                    )}
                    <td className="px-2 py-1 font-mono text-foreground-subtle">{v.line}</td>
                    <td className="gk-ds-audit-value px-2 py-1 font-mono text-warning-fg truncate">
                      {v.value}
                    </td>
                    <td className="gk-ds-audit-snippet px-2 py-1 font-mono text-foreground-faint truncate hidden md:table-cell">
                      {v.snippet}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 原文兜底切换 */}
      <div className="flex items-center justify-between">
        {structured?.advice && !showRaw && (
          <p className="text-2xs text-foreground-subtle truncate">{structured.advice}</p>
        )}
        <button
          type="button"
          onClick={() => setShowRaw((prev) => !prev)}
          className="ml-auto px-2 py-0.5 rounded text-2xs font-medium bg-muted/60 text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors"
          data-testid="gk-ds-audit-raw-toggle"
        >
          {showRaw ? t("audit.structuredView") : t("audit.rawView")}
        </button>
      </div>

      {showRaw && (
        <div className="p-3 rounded-lg border border-border bg-surface-sunken text-xs font-mono whitespace-pre-wrap max-h-60 overflow-y-auto text-foreground">
          {rawReport}
        </div>
      )}
    </div>
  );
}
