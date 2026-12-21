"use client";

/**
 * 数据源画像卡 + 模式建议行（评审 Consider 2 自 SourcePicker 提取的纯展示组件）：
 * 数据由 SourcePicker 的画像拉取 effect 供给，本组件零状态零请求。
 */
interface ProfileTable {
  table: string;
  rowCount?: number | null;
  timeRange?: { field: string; min: string; max: string } | null;
  enums?: Array<{ field: string; top: Array<{ value: string; count: number }> }>;
}

export interface SourceProfileCardProps {
  table?: ProfileTable | null;
  /** T10 模式建议原因文案（undefined = 不渲染建议行） */
  planSuggestion?: string;
}

export function SourceProfileCard({ table, planSuggestion }: SourceProfileCardProps) {
  if (!table && !planSuggestion) return null;
  return (
    <>
      {table && (
        <div
          className="border-t border-border-subtle mt-1 pt-1.5 px-2 pb-1 text-11 text-muted-foreground"
          style={{ lineHeight: 1.5 }}
          data-testid="source-profile-card"
        >
          <div className="font-medium text-foreground-subtle mb-0.5">画像 · {table.table}</div>
          <div>行数 {typeof table.rowCount === "number" ? table.rowCount.toLocaleString() : "—"}</div>
          {table.timeRange && (
            <div className="truncate">
              {table.timeRange.field}: {table.timeRange.min} ~ {table.timeRange.max}
            </div>
          )}
          {(table.enums ?? []).slice(0, 1).map((e) => (
            <div key={e.field} className="truncate">
              {e.field}:{" "}
              {e.top
                .slice(0, 3)
                .map((v) => v.value)
                .join(" / ")}
            </div>
          ))}
        </div>
      )}
      {planSuggestion && (
        <div
          className="border-t border-border-subtle px-2 pt-1.5 pb-1 text-11 text-muted-foreground truncate"
          style={{ lineHeight: 1.5 }}
          data-testid="plan-suggestion"
        >
          该源{planSuggestion}——建议先用规划模式（plan）明确分析思路，再出看板
        </div>
      )}
    </>
  );
}
