"use client";

/**
 * 左侧栏底部「风格模板」弹层入口（sidebarQuickActions 插槽组件）。
 *
 * 用 PlainDialog（零 Radix 依赖，满足插件 IIFE 约束）：Escape / 点击遮罩 /
 * 焦点陷阱 / 初始焦点 / body 滚动锁 / 焦点归还由原语统一承担（评审 F7）。
 * 数据来自同构 STYLE_PRESETS（无活跃会话时也可立即预览并一键带入输入框）。
 * T3：新增「品牌定制」区块——品牌主色/辅色 → 从所选基底派生调色板，
 * 一键带入规范消息（prompt 规则 186 解析为 deck 级 palette）。
 */
import React, { useMemo, useState } from "react";
import { Palette, X } from "lucide-react";
import { PlainDialog } from "@ginkgolab/components/ui/dialog-plain";
import type { AppQuickActionModalProps } from "@ginkgolab/app-sdk";
import { STYLE_PRESETS } from "./styleLibrary";
import { StyleCatalogView } from "./StyleCatalogView";
import { deriveBrandStyle } from "../compose/brandStyle";

export const StyleLibraryModal: React.FC<AppQuickActionModalProps> = ({ open, onClose, onSelectPrompt }) => {
  // T3 品牌定制：基底预设 + 品牌主色（辅色可缺省沿用基底 gold 槽）
  const [brandBaseKey, setBrandBaseKey] = useState(STYLE_PRESETS[0].key);
  const [brandColor, setBrandColor] = useState("#2563eb");
  const [accentColor, setAccentColor] = useState("");
  const derivedBrand = useMemo(() => {
    try {
      return deriveBrandStyle({ baseKey: brandBaseKey, brand: brandColor, accent: accentColor || undefined });
    } catch {
      return null; // 非法色值输入中 → 不派生不预览
    }
  }, [brandBaseKey, brandColor, accentColor]);

  const applyBrandStyle = () => {
    if (!derivedBrand || !onSelectPrompt) return;
    onSelectPrompt(derivedBrand.promptSnippet);
    onClose();
  };

  return (
    <PlainDialog
      open={open}
      onClose={onClose}
      label="幻灯片风格模板库"
      panelClassName="gk-style-modal bg-card border border-border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[86vh] flex flex-col overflow-hidden"
    >
      {/* 插件布局关键尺寸用 scoped style 兜底：宿主 Tailwind content 扫描不含
          外仓源码，本组件私有的 max-h-[86vh] 不会进入宿主 CSS（实测 0 命中
          → 弹窗无高度上限撑出视口，header/footer 被裁掉）。gk- 前缀防冲突。 */}
      <style>{`.gk-style-modal { max-height: 86vh; }`}</style>
      <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-solid flex items-center justify-center text-brand-on-solid shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground truncate">
              幻灯片风格模板库（{STYLE_PRESETS.length} 套）
            </h2>
            <p className="text-11 text-foreground-faint truncate">
              挑选预设风格一键带入输入框，或复制提示词按需修改后粘贴使用
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="p-1.5 rounded-lg text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* T3 品牌定制区：主/辅色 → 从所选基底派生调色板，规范消息一键带入 */}
      <div
        className="border-b border-border px-5 py-3.5 space-y-2 shrink-0"
        data-testid="brand-custom-section"
      >
        <div className="text-xs font-medium text-foreground">品牌定制</div>
        <div className="flex items-center gap-2 flex-wrap text-11">
          <select
            value={brandBaseKey}
            onChange={(e) => setBrandBaseKey(e.target.value)}
            aria-label="品牌定制基底风格"
            className="h-7 px-2 rounded-lg border border-border bg-card text-foreground-subtle text-11 cursor-pointer"
          >
            {STYLE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}（基底）
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-foreground-subtle">
            主色
            <input
              type="color"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              aria-label="品牌主色"
              className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent"
            />
          </label>
          <label className="flex items-center gap-1 text-foreground-subtle">
            辅色（可选）
            <input
              type="color"
              value={accentColor || derivedBrand?.paletteLight.gold || "#c9a227"}
              onChange={(e) => setAccentColor(e.target.value)}
              aria-label="品牌辅色"
              className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent"
            />
          </label>
          {derivedBrand && (
            <button
              type="button"
              onClick={applyBrandStyle}
              className="h-7 px-3 text-11 font-medium rounded-lg bg-brand-soft text-brand-fg border border-brand-border hover:bg-muted transition-colors cursor-pointer"
            >
              带入品牌定制风格
            </button>
          )}
        </div>
        {derivedBrand && (
          <div
            className="flex items-center gap-1"
            data-testid="brand-palette-strip"
            aria-label="派生调色板预览"
          >
            {(["bg", "card", "fg", "brand", "gold", "muted"] as const).map((slot) => (
              <span
                key={slot}
                title={`${slot} ${derivedBrand.paletteLight[slot]}`}
                className="w-6 h-6 rounded border border-border"
                style={{ background: derivedBrand.paletteLight[slot] }}
              />
            ))}
            <span className="text-2xs text-foreground-faint ml-1">派生预览（浅色档）</span>
          </div>
        )}
      </div>

      <StyleCatalogView
        styles={STYLE_PRESETS}
        onSelectPrompt={onSelectPrompt}
        onApplied={onClose}
        columns={3}
      />
    </PlainDialog>
  );
};
