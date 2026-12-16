"use client";

/**
 * 左侧栏底部「风格模板」弹层入口（sidebarQuickActions 插槽组件）。
 *
 * 用 PlainDialog（零 Radix 依赖，满足插件 IIFE 约束）：Escape / 点击遮罩 /
 * 焦点陷阱 / 初始焦点 / body 滚动锁 / 焦点归还由原语统一承担（评审 F7）。
 * 数据来自同构 STYLE_PRESETS（无活跃会话时也可立即预览并一键带入输入框）。
 */
import React from "react";
import { Palette, X } from "lucide-react";
import { PlainDialog } from "@ginkgolab/components/ui/dialog-plain";
import type { AppQuickActionModalProps } from "@ginkgolab/app-sdk";
import { STYLE_PRESETS } from "./styleLibrary";
import { StyleCatalogView } from "./StyleCatalogView";

export const StyleLibraryModal: React.FC<AppQuickActionModalProps> = ({
  open,
  onClose,
  onSelectPrompt,
}) => {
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
          aria-label="关闭风格模板库"
          className="p-1.5 rounded-lg text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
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
