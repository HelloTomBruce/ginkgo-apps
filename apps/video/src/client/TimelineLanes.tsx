"use client";

/**
 * 时间线轨道可视化（lane 色块 + clip 清单）——工作台时间线 Tab 与对话面
 * video_timeline 渲染卡（toolRenderers）共用。纯展示：解析在调用方完成。
 * 文案经 useVideoT 自持双语字典（i18n P4 接入）。
 */
import { HoverTooltip } from "@ginkgolab/components/ui/hover-tooltip";
import { useVideoT } from "./i18n";
import type { TimelineClip } from "./parseTimeline";

export function TimelineLanes({ clips, total }: { clips: TimelineClip[]; total: number }) {
  const t = useVideoT();
  const lanes = [...new Set(clips.map((c) => c.lane))].sort((a, b) => a - b);
  const span = total;
  return (
    <div className="space-y-2">
      <div className="text-11">
        {/* 总时长数值保留强调层级（评审 #1：单串字典会丢 span 排版，拆前后键） */}
        {t("workspace.lanesSummaryPrefix")} <span className="text-foreground font-medium">{span}s</span>
        {t("workspace.lanesSummarySuffix", { n: clips.length })}
      </div>
      {lanes.map((lane) => {
        const laneClips = clips.filter((c) => c.lane === lane);
        return (
          <div key={lane} className="flex items-center gap-2">
            <span className="w-12 shrink-0 text-2xs text-foreground-subtle">lane {lane}</span>
            {/* 不用 overflow-hidden：clip 悬停 tooltip 需要逸出行容器 */}
            <div className="relative flex-1 h-6 bg-muted rounded-md">
              {laneClips.map((c) => (
                <HoverTooltip
                  key={c.idx}
                  // bottom-0.5 / border-background/60 / hover:opacity-100 是插件私有
                  // 类，不进宿主 CSS（实测缺失）——bottom 塌陷会让色块只剩 2px
                  // 边框线，视觉即"轨道全灰"。定位与上下贴合用内联样式兜底。
                  className="absolute rounded border border-border opacity-90 transition-opacity"
                  style={{
                    left: `${(c.start / span) * 100}%`,
                    width: `${Math.max(((c.end - c.start) / span) * 100, 1.5)}%`,
                    background: `var(--chart-${(c.idx % 6) + 1})`,
                    top: "0.125rem",
                    bottom: "0.125rem",
                  }}
                  content={`${c.label} · ${c.start}s – ${c.end}s`}
                >
                  <div className="w-full h-full" />
                </HoverTooltip>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
