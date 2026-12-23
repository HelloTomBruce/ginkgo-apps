import type { AppDeliverableContract } from "@ginkgolab/app-sdk";

/**
 * analytics 应用的交付物契约（原 server/index.ts 内联声明，Phase 1 / T1.2 迁入独立
 * 同构纯数据模块——对齐 ppt 应用的 deliverable.ts 先例：无 server 依赖、可被宿主
 * 声明式消费，也为未来平台级提炼预留整体抽出边界）。
 *
 * finish_task 终态语义与收尾指令均为数据分析领域文案，证据标记含平台 DSL 标记
 * （```ginkgo）与规划卡组件名（PlanReviewCard）。
 */
export const analyticsDeliverable: AppDeliverableContract = {
  toolDescription:
    "显式宣告分析/规划任务已达成终态并闭环。当数据获取完毕、分析结论和可视化看板或规划卡已就绪时调用。调用此工具表示本轮取数全部结束，无需再发起其他数据查询。",
  rejectReason:
    "尚未输出分析结论、报告或看板，不能宣告 completed。请先完成正式输出；若确属数据缺失或遇到阻塞，请改用 status=insufficient_data 或 status=blocked。",
  wrapUpWithArtifact:
    "数据取数与任务终态已确认闭环。若你在上一步或当前步骤已输出了完整的 Markdown 分析报告与 ```ginkgo 看板代码块，严禁重复输出，直接输出一句简要闭环致辞即可自然结束；若尚未输出报告与看板，请在此处基于已获取的数据输出一份完整的 Markdown 深度分析报告及 ```ginkgo ... ``` 可视化动态看板代码块。每轮回复严格只能有一份报告和一个看板，绝对不可重复输出两遍！",
  wrapUpPlainText: "任务已确认闭环。请直接自然结束当前回复，无需重复输出。",
  evidenceMarkers: ["```ginkgo", "PlanReviewCard"],
};

/** analytics 无 API Key 降级流文案（注入 createAnalyzeHandler 的 noApiKeyMessage 选项） */
export const analyticsNoApiKeyMessage = `⚠️ 请先在右上角「设置」中配置您的 API Key。\n\n\`\`\`ginkgo\nInsightBox(type="warning", title="未检测到 LLM API Key", content="请点击右上角「设置」进入「模型配置」输入 API Key，开启由 Vercel AI SDK 与多数据源 MCP（内置 + 动态配置）驱动的流式数据分析看板。")\n\`\`\``;

/**
 * analytics 会话摘要提示词（注入 createAnalyzeHandler 的 summaryPromptBuilder 选项）
 */
export function buildAnalyticsSummaryPrompt(opts: {
  // 结构子集（AppServerContract.summaryPromptBuilder 契约）：只读 role/content，
  // 与编排层消息类型结构兼容——包不依赖编排层类型即可声明
  covered: ReadonlyArray<{ role: string; content: unknown }>;
  previousSummary?: string;
}): string {
  const textOf = (m: { content?: unknown }): string => {
    const content = m.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((p) =>
          p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string"
            ? (p as { text: string }).text
            : "",
        )
        .join("");
    }
    return "";
  };
  const serialized = opts.covered
    .map((m) => {
      const text = textOf(m);
      const clipped = text.length > 4000 ? `${text.slice(0, 4000)}…` : text;
      return `[${m.role}] ${clipped}`;
    })
    .join("\n\n");
  return `你是一个数据分析会话的压缩器。把下面的会话历史压缩成一份中文摘要（不超过 1200 字），供后续对话作为背景使用。

必须保留：
1. 用户的原始分析目标与每一轮追问
2. 已确认的分析方案（PlanReviewCard 的方法、步骤、数据源选择）
3. 关键结论与数字（指标值、排名、异常点）
4. 用过的数据源、表名、关键字段与过滤条件
5. 未解决的澄清问题或用户偏好

必须丢弃：工具的原始输出细节、看板 DSL 代码、重复的客套话。
${opts.previousSummary ? `\n此前的摘要（请在其基础上增量更新，不要重复劳动）：\n${opts.previousSummary}\n` : ""}
需要压缩的会话历史：
${serialized}`;
}
