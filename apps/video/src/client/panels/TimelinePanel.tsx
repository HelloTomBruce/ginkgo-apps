"use client";

/** 时间线 Tab：timeline --json 可视化（轨道色块 + clip 清单 + 原始 JSON）。 */
import { useVideoT } from "../i18n";
import { parseTimeline } from "../parseTimeline";
import { TimelineLanes } from "../TimelineLanes";

export function TimelinePanel({
  timeline,
  labels,
  loading,
}: {
  timeline: string;
  labels: Record<string, string>;
  /** 该 Tab 命令执行中（loadTab 触发的 video_timeline 调用） */
  loading: boolean;
}) {
  const t = useVideoT();
  const parsed = parseTimeline(timeline, labels, t);
  if (!parsed) {
    return (
      <pre className="whitespace-pre-wrap font-mono text-11 text-foreground m-0">
        {loading ? t("workspace.timelineLoading") : timeline || t("common.tabNotLoaded")}
      </pre>
    );
  }
  const span = parsed.total;
  return (
    <div className="space-y-2">
      {/* 轨道色块可视化（评审 Consider 2 提取共享：与对话面 TimelineToolCard 同源） */}
      <TimelineLanes clips={parsed.clips} total={span} />
      {/* clip 清单（色点对齐轨道配色） */}
      <div className="grid grid-cols-2 pt-1" style={{ columnGap: "1rem", rowGap: "0.125rem" }}>
        {parsed.clips.map((c) => (
          <div key={c.idx} className="flex items-center gap-1.5 min-w-0">
            <span
              className="w-2 h-2 rounded-sm shrink-0"
              style={{ background: `var(--chart-${(c.idx % 6) + 1})` }}
            />
            <span className="truncate text-foreground">{c.label}</span>
            <span className="shrink-0">
              {c.start}s – {c.end}s
            </span>
          </div>
        ))}
      </div>
      <details className="pt-1">
        <summary className="cursor-pointer text-foreground-subtle">{t("common.rawJson")}</summary>
        <pre className="whitespace-pre-wrap font-mono text-2xs mt-1">{timeline}</pre>
      </details>
    </div>
  );
}
