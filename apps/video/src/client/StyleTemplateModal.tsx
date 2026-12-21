"use client";

import React from "react";
import { Clapperboard, Palette } from "lucide-react";
import { PlainDialog } from "@ginkgolab/components/ui/dialog-plain";
import type { AppQuickActionModalProps } from "@ginkgolab/app-sdk";
import { STYLE_TEMPLATES, type StyleTemplate } from "../styleTemplates";

/**
 * 视频风格模板库弹层（sidebarQuickActions 插槽组件；ppt StyleLibraryModal 同款惯例）。
 *
 * PlainDialog（零 Radix 依赖，满足插件 IIFE 约束）；数据来自同构
 * STYLE_TEMPLATES（无活跃会话也可立即预览）。点选模板 → 规范消息带入输入框
 * （服务端按名称匹配注册表注入风格基线）。
 */

/** 规范带入消息：服务端 extractStyleTemplateRef 按「使用风格模板「<名称>」」匹配 */
function templatePrompt(t: StyleTemplate): string {
  return `使用风格模板「${t.name}」（${t.category}）开始方案设计：调色、字体气质、节奏与叙事结构以该模板为基线，先出方案卡。`;
}

export const StyleTemplateModal: React.FC<AppQuickActionModalProps> = ({ open, onClose, onSelectPrompt }) => {
  return (
    <PlainDialog
      open={open}
      onClose={onClose}
      label="视频风格模板库"
      panelClassName="gk-style-template-modal bg-card border border-border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[86vh] flex flex-col overflow-hidden"
    >
      {/* 插件布局关键尺寸用 scoped style 兜底：宿主 Tailwind content 扫描不含
          外仓源码，本组件私有的 max-h-[86vh] 不会进入宿主 CSS（ppt 实测 0 命中
          → 弹窗无高度上限撑出视口）。gk- 前缀防冲突。 */}
      <style>{`.gk-style-template-modal { max-height: 86vh; }`}</style>
      <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-solid flex items-center justify-center text-brand-on-solid shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground truncate">
              视频风格模板库（{STYLE_TEMPLATES.length} 套）
            </h2>
            <p className="text-11 text-foreground-faint truncate">
              挑选预设一键带入输入框——方案卡将以该模板的调色 / 节奏 / 叙事结构为基线
            </p>
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 grid gap-3 grid-cols-1 md:grid-cols-2">
        {STYLE_TEMPLATES.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              onSelectPrompt?.(templatePrompt(t));
              onClose();
            }}
            className="text-left rounded-xl border border-border bg-card hover:border-brand-border hover:shadow-md transition-all p-4 flex flex-col gap-2 min-w-0"
            data-testid={`style-template-${t.key}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clapperboard className="w-4 h-4 text-brand-fg shrink-0" />
                <span className="text-sm font-semibold text-foreground truncate">{t.name}</span>
              </div>
              <span className="text-2xs px-2 py-0.5 rounded-full border border-border text-foreground-subtle shrink-0">
                {t.category}
              </span>
            </div>
            <p className="text-11 text-muted-foreground">{t.tagline}</p>
            <dl className="text-11 text-foreground-subtle space-y-1" style={{ lineHeight: 1.5 }}>
              <div className="truncate">
                <span className="text-foreground-faint">调色：</span>
                {t.palette}
              </div>
              <div className="truncate">
                <span className="text-foreground-faint">节奏：</span>
                {t.pacing}
              </div>
              <div className="truncate">
                <span className="text-foreground-faint">叙事：</span>
                {t.storylineHint}
              </div>
            </dl>
          </button>
        ))}
      </div>
    </PlainDialog>
  );
};
