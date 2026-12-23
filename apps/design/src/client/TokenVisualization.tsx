"use client";

import React, { useMemo, useState } from "react";
import { Palette, Ruler, Type, Box, Sun, Moon, Puzzle } from "lucide-react";
import { parseTokens, filterColorsByTheme, type ParsedTokens } from "./tokenViz";
import { useDesignT } from "./i18n";

/**
 * Token 可视化工作台（色板墙 / 字阶尺 / 间距刻度三视图 + 明暗双档切换
 * + 组件预览引导区）：
 * - 数据面复用 tokens.json（status 动作结构化返回），无会话也可渲染（传入
 *   raw 即渲染）；
 * - 样式遵循本仓约定：scoped `gk-ds-tok-*` + 内联兜底（DesignStudioViewer
 *   是样板），不进宿主 CSS；
 * - 文案经 useDesignT 自持双语字典（i18n P4 接入）。
 */

export interface TokenVisualizationProps {
  /** tokens.json 解析前的原始 JSON（record 或 null） */
  tokens: Record<string, unknown> | null;
  /** 组件预览资产（可选；缺省显示引导而非空白） */
  componentPreviews?: React.ReactNode;
}

/** 单个色卡 */
function SwatchCard({ name, value }: { name: string; value: string }) {
  return (
    <div
      className="gk-ds-tok-swatch overflow-hidden rounded-lg border border-border bg-card"
      data-testid="gk-ds-tok-swatch"
    >
      <div className="h-14 w-full" style={{ backgroundColor: value }} title={value} />
      <div className="px-2 py-1.5">
        <div className="gk-ds-tok-name truncate text-11 font-mono font-medium text-foreground">{name}</div>
        <div className="truncate text-2xs font-mono text-foreground-subtle">{value}</div>
      </div>
    </div>
  );
}

/** 刻度通用小节骨架 */
function ScaleSection({
  icon,
  title,
  empty,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  const t = useDesignT();
  return (
    <section className="space-y-2" data-testid="gk-ds-tok-section">
      <h5 className="flex items-center gap-1.5 text-11 font-semibold text-foreground-subtle">
        {icon}
        <span>{title}</span>
        {empty && <span className="text-2xs text-foreground-faint">{t("viz.noTokens")}</span>}
      </h5>
      {!empty && children}
    </section>
  );
}

export function TokenVisualization({ tokens, componentPreviews }: TokenVisualizationProps) {
  const t = useDesignT();
  const parsed: ParsedTokens = useMemo(() => parseTokens(tokens), [tokens]);
  const [activeThemeId, setActiveThemeId] = useState<string | null>(
    parsed.themes.find((theme) => theme.id === "light")?.id ?? parsed.themes[0]?.id ?? null,
  );

  const visibleColors = useMemo(
    () => filterColorsByTheme(parsed.colors, activeThemeId),
    [parsed.colors, activeThemeId],
  );
  const hasThemes = parsed.themes.length > 1;

  if (!tokens) {
    return (
      <div className="p-6 text-center rounded-lg border border-dashed border-border bg-surface-sunken/40">
        <Palette className="w-8 h-8 text-foreground-subtle mx-auto mb-2 opacity-50" />
        <p className="text-xs text-foreground font-medium mb-1">{t("viz.noTokensFile")}</p>
        <p className="text-11 text-foreground-subtle">{t("viz.noTokensGuidance")}</p>
      </div>
    );
  }

  return (
    <div className="gk-ds-tok space-y-4" data-testid="gk-ds-tok-root">
      <style>{`.gk-ds-tok-name { max-width: 140px; } .gk-ds-tok-type-item { border-left-width: 3px; }`}</style>

      {/* 明暗双档切换（v3 themes 结构映射） */}
      {hasThemes && (
        <div className="flex items-center gap-1.5" data-testid="gk-ds-tok-theme-switch">
          <span className="text-11 text-foreground-subtle mr-1">{t("viz.themeLabel")}</span>
          {parsed.themes.map((theme) => {
            const isDark = theme.id.toLowerCase().includes("dark");
            const active = activeThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setActiveThemeId(theme.id)}
                aria-pressed={active}
                className={`flex items-center gap-1 px-2 py-0.5 rounded text-11 font-medium transition-colors ${
                  active
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "text-foreground-subtle hover:text-foreground hover:bg-muted/60"
                }`}
              >
                {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                <span>{theme.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {parsed.warnings.length > 0 && (
        <div
          className="px-2 py-1 rounded text-2xs text-warning-fg bg-warning-soft/40"
          data-testid="gk-ds-tok-warnings"
        >
          {parsed.warnings
            .slice(0, 3)
            .map((w) => t(`viz.warn.${w.code}`, { name: w.name ?? "", themeId: w.themeId ?? "" }))
            .join("；")}
        </div>
      )}

      {/* 视图 1：色板墙 */}
      <ScaleSection
        icon={<Palette className="w-3.5 h-3.5 text-brand-fg" />}
        title={t("viz.swatchWall", { n: visibleColors.length })}
        empty={visibleColors.length === 0}
      >
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2"
          data-testid="gk-ds-tok-swatches"
        >
          {visibleColors.map((c) => (
            <SwatchCard key={`${c.theme ?? "default"}:${c.name}`} name={c.name} value={c.value} />
          ))}
        </div>
      </ScaleSection>

      {/* 视图 2：字阶尺 */}
      <ScaleSection
        icon={<Type className="w-3.5 h-3.5 text-brand-fg" />}
        title={t("viz.typeScale", { n: parsed.typeScale.length })}
        empty={parsed.typeScale.length === 0}
      >
        <div className="space-y-1.5 rounded-lg border border-border bg-card p-3">
          {parsed.typeScale.map((typeEntry) => (
            <div
              key={typeEntry.name}
              className="gk-ds-tok-type-item flex items-baseline justify-between gap-2 border-l-2 border-brand-fg/40 pl-2"
              data-testid="gk-ds-tok-type-item"
            >
              <span
                style={{
                  fontSize: typeEntry.size ?? "14px",
                  fontWeight: typeEntry.weight ? Number(typeEntry.weight) || undefined : undefined,
                  fontFamily: typeEntry.family,
                }}
                className="truncate text-foreground"
              >
                {typeEntry.name} {t("viz.typeSample")}
              </span>
              <span className="shrink-0 text-2xs font-mono text-foreground-subtle">
                {[typeEntry.size, typeEntry.weight].filter(Boolean).join(" / ")}
              </span>
            </div>
          ))}
        </div>
      </ScaleSection>

      {/* 视图 3：间距刻度（含圆角，同一「尺寸语言」面） */}
      <ScaleSection
        icon={<Ruler className="w-3.5 h-3.5 text-brand-fg" />}
        title={t("viz.spacingScale", { n: parsed.spacing.length })}
        empty={parsed.spacing.length === 0}
      >
        <div
          className="space-y-1 rounded-lg border border-border bg-card p-3"
          data-testid="gk-ds-tok-spacing"
        >
          {parsed.spacing.map((s) => {
            const px = Number.parseFloat(s.value);
            return (
              <div key={s.name} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate text-11 font-mono text-foreground">{s.name}</span>
                <div
                  className="h-3 rounded-sm bg-brand-fg/30"
                  style={{ width: Math.max(Number.isFinite(px) ? px : 8, 4) }}
                />
                <span className="text-2xs font-mono text-foreground-subtle">{s.value}</span>
              </div>
            );
          })}
        </div>
      </ScaleSection>

      {parsed.radius.length > 0 && (
        <ScaleSection
          icon={<Box className="w-3.5 h-3.5 text-brand-fg" />}
          title={t("viz.radiusScale", { n: parsed.radius.length })}
          empty={false}
        >
          <div className="flex flex-wrap gap-2" data-testid="gk-ds-tok-radius">
            {parsed.radius.map((r) => (
              <div key={r.name} className="flex flex-col items-center gap-0.5">
                <div
                  className="w-12 h-12 border border-border bg-brand-soft"
                  style={{ borderRadius: Number.isFinite(Number.parseFloat(r.value)) ? r.value : "4px" }}
                />
                <span className="text-2xs font-mono text-foreground-subtle">{r.name}</span>
              </div>
            ))}
          </div>
        </ScaleSection>
      )}

      {/* 组件预览区：有资产渲染资产，无资产显示引导而非空白 */}
      <section className="space-y-2" data-testid="gk-ds-tok-previews">
        <h5 className="flex items-center gap-1.5 text-11 font-semibold text-foreground-subtle">
          <Puzzle className="w-3.5 h-3.5 text-brand-fg" />
          <span>{t("viz.previews")}</span>
        </h5>
        {componentPreviews ?? (
          <div className="p-4 text-center rounded-lg border border-dashed border-border bg-surface-sunken/40">
            <p className="text-11 text-foreground-subtle">{t("viz.previewsGuidance")}</p>
          </div>
        )}
      </section>
    </div>
  );
}
