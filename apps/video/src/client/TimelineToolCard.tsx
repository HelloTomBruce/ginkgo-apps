"use client";

/**
 * video_timeline 工具结果的对话面渲染卡（toolRenderers 声明，T5 走查「只有
 * JSON」修复）：解析 result.output（timeline --json）→ TimelineLanes 轨道
 * 可视化；解析失败回落原始 JSON 折叠（不吞）；call/partial 态 → 读取中。
 */
import { parseTimeline } from "./parseTimeline";
import { TimelineLanes } from "./TimelineLanes";

interface TimelineToolResult {
  ok?: boolean;
  labels?: Record<string, string>;
  output?: string;
}

export function TimelineToolCard({ tool }: { tool: unknown }) {
  const inv = tool as { toolName?: string; args?: Record<string, unknown>; result?: unknown; state?: string };
  if (inv.state === "call" || inv.state === "partial-call") {
    return (
      <div className="text-11 text-muted-foreground px-2 py-1">正在读取时间线（hyperframes timeline）…</div>
    );
  }
  const result = inv.result as TimelineToolResult | undefined;
  const parsed = result?.output ? parseTimeline(result.output, result.labels ?? {}) : null;
  if (!parsed) {
    // 解析失败/工具失败 → 原始输出折叠透传（不吞不编）
    return (
      <details className="text-11 text-muted-foreground px-2">
        <summary className="cursor-pointer">时间线原始输出</summary>
        <pre className="mt-1 whitespace-pre-wrap break-all font-mono">
          {result?.output ?? result?.ok ?? "（无输出）"}
        </pre>
      </details>
    );
  }
  return (
    <div className="rounded-xl border border-border bg-card p-3" data-testid="timeline-tool-card">
      <div className="text-2xs text-muted-foreground mb-1.5">工程时间线</div>
      <TimelineLanes clips={parsed.clips} total={parsed.total} />
    </div>
  );
}
