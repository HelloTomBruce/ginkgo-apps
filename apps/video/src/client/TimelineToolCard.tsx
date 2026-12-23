"use client";

/**
 * video_timeline 工具结果的对话面渲染卡（toolRenderers 声明，T5 走查「只有
 * JSON」修复）：解析 result.output（timeline --json）→ TimelineLanes 轨道
 * 可视化；解析失败回落原始 JSON 折叠（不吞）；call/partial 态 → 读取中。
 * 文案经 useVideoT 自持双语字典（i18n P4 接入）。
 */
import { useVideoT } from "./i18n";
import { parseTimeline } from "./parseTimeline";
import { TimelineLanes } from "./TimelineLanes";

interface TimelineToolResult {
  ok?: boolean;
  labels?: Record<string, string>;
  output?: string;
}

export function TimelineToolCard({ tool }: { tool: unknown }) {
  const t = useVideoT();
  const inv = tool as { toolName?: string; args?: Record<string, unknown>; result?: unknown; state?: string };
  if (inv.state === "call" || inv.state === "partial-call") {
    return <div className="text-11 text-muted-foreground px-2 py-1">{t("cards.timelineToolLoading")}</div>;
  }
  const result = inv.result as TimelineToolResult | undefined;
  const parsed = result?.output ? parseTimeline(result.output, result.labels ?? {}, t) : null;
  if (!parsed) {
    // 解析失败/工具失败 → 原始输出折叠透传（不吞不编）
    return (
      <details className="text-11 text-muted-foreground px-2">
        <summary className="cursor-pointer">{t("cards.timelineToolRaw")}</summary>
        <pre className="mt-1 whitespace-pre-wrap break-all font-mono">
          {result?.output ?? result?.ok ?? t("cards.timelineToolNoOutput")}
        </pre>
      </details>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3" data-testid="timeline-tool-card">
      <div className="text-2xs text-muted-foreground mb-1.5">{t("cards.timelineToolHeading")}</div>
      <TimelineLanes clips={parsed.clips} total={parsed.total} />
    </div>
  );
}
