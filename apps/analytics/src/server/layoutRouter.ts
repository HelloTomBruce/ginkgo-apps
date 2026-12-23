import { promptExample, reportLayoutExample, focusLayoutExample, comparisonLayoutExample } from "./prompt";
import routingConfig from "./config/layout-routing.json";

/**
 * 布局范例动态选择器（Prompt Engineering：Dynamic Few-Shot）。
 *
 * 为什么不做全量注入：4 组布局范例每次全量注入会引发长度/风格偏置与相关性脱节——
 * 用户问「为什么 CAC 上升」时，注入 ReportLayout 复盘范例纯属 token 浪费，还会把
 * 交付物形态往错误布局上带。这里按用户问法关键词打分，动态注入最相关的 1 组。
 *
 * 数据化外置（Phase 2 / T2.3）：关键词路由表外置 config/layout-routing.json，
 * 范例 DSL 文本保留为 TS 命名常量（模板字面量可读性优先，JSON 转义会毁掉
 * few-shot 的可维护性）——路由（什么问法 → 哪个布局 id）是数据，范例（布局 id
 * → DSL 文本）是代码，两者以 id 关联。
 *
 * 容错哲学（沿用 validateCards）：路由项 id 未知 / keywords 形态不完整 → 跳过 +
 * console.warn，不拖垮装配；零命中回落 reportLayoutExample（通用性最强，含
 * SpecChart 演示）。
 *
 * 选择策略（纯函数，无 IO）：
 * - 常驻 promptExample（通用混合看板基线，组件覆盖面最全）；
 * - 问法命中某布局关键词（取得分最高者）→ 追加该布局范例；
 * - 零命中/空输入 → 回落兜底。
 */

/** 布局 id → 范例文本（新增布局卡：examples 常量 + JSON 路由项各登记一处） */
const EXAMPLE_BY_ID: Record<string, string> = {
  report: reportLayoutExample,
  focus: focusLayoutExample,
  comparison: comparisonLayoutExample,
};

/** 无命中时的兜底布局（ReportLayout：通用性最强，含 SpecChart 演示） */
const DEFAULT_LAYOUT_EXAMPLE = reportLayoutExample;

interface RoutingEntry {
  id: string;
  keywordsLower: string[];
}

/** 启动期一次性解析 + 校验路由配置（坏项跳过并 warn，不抛错不拖垮装配） */
function loadRoutingEntries(): RoutingEntry[] {
  if (!Array.isArray(routingConfig)) {
    console.warn("[layoutRouter] 路由配置根形态非法（应为数组），本会话无动态布局范例");
    return [];
  }
  const entries: RoutingEntry[] = [];
  for (const raw of routingConfig) {
    const id = (raw as { id?: unknown }).id;
    const keywords = (raw as { keywords?: unknown }).keywords;
    if (typeof id !== "string" || !(id in EXAMPLE_BY_ID)) {
      console.warn(`[layoutRouter] 跳过路由项：id 未知或缺失（${String(id)}）`);
      continue;
    }
    if (
      !Array.isArray(keywords) ||
      keywords.length === 0 ||
      !keywords.every((k) => typeof k === "string" && k.length > 0)
    ) {
      console.warn(`[layoutRouter] 跳过路由项 ${id}：keywords 必须是非空字符串数组`);
      continue;
    }
    entries.push({ id, keywordsLower: keywords.map((k) => k.toLowerCase()) });
  }
  return entries;
}

const ROUTING_ENTRIES = loadRoutingEntries();

/**
 * 按用户最新问法动态选择布局范例（1 组布局 + 常驻通用基线）。
 * 返回值恒为 prompt.ts 导出常量的子集，受 promptExamples.test.ts schema 校验守护。
 */
export function selectLayoutExamples(userQueryHint?: string): string[] {
  const query = (userQueryHint ?? "").toLowerCase();
  let best: { example: string; score: number } | undefined;
  if (query.trim()) {
    for (const entry of ROUTING_ENTRIES) {
      const score = entry.keywordsLower.reduce(
        (hits, kw) => (query.includes(kw) ? hits + 1 : hits),
        0,
      );
      if (score > 0 && (!best || score > best.score)) {
        best = { example: EXAMPLE_BY_ID[entry.id], score };
      }
    }
  }
  return [promptExample, best?.example ?? DEFAULT_LAYOUT_EXAMPLE];
}
