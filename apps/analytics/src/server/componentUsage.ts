import path from "node:path";
import { createParser, serverLibrary } from "@ginkgolab/components/server";
import { createJsonRmw, warnJsonRmwFailure, type JsonRmw } from "./jsonRmw";
import { resolveAnalyticsStorageDirs } from "./storage";

/**
 * 组件使用遥测（计数面，plan.md Task 9）。
 *
 * 目的：数据驱动 few-shot 补强——prompt 主示例只完整演示 8-9 个组件，低频组件
 * （RankingList / ActivityTimeline / CohortRetentionLayout / ComboChart 等）
 * 的生成质量全靠 API 文档，但「哪些组件实际被生成、频率如何」此前是盲区。
 *
 * 采集点：onTaskFinish 的 finalText 中提取 ```ginkgo 块 → serverLibrary 解析
 * → 遍历元素树按 typeName 计数。键 = 组件名（不打内容，不落看板 DSL）。
 *
 * 面：本仓自治的应用侧计数器（data/usage/component-usage.json）+ REST 投影
 * （GET usage/components，见 httpRoutes）。宿主侧若后续提供统一遥测通道，
 * 本文件计数器可作为其数据源迁移，采集点不变。
 *
 * 存储：共享 jsonRmw 原语（写队列串行化——并发任务收尾不丢计数，评审
 * Required 1 修复）。
 */
export interface ComponentUsage {
  /** 组件名 → 累计出现次数 */
  usage: Record<string, number>;
  /** 最近一次写入时刻（epoch ms；无记录时 undefined） */
  updatedAt?: number;
}

const parser = createParser(serverLibrary.toJSONSchema(), "Root");

const store: JsonRmw<ComponentUsage> = createJsonRmw<ComponentUsage>({
  fileName: "component-usage.json",
  defaultDir: () => path.join(resolveAnalyticsStorageDirs().dataDir, "usage"),
  empty: () => ({ usage: {} }),
  reviver: (raw) => {
    const rec = raw as ComponentUsage;
    return rec && typeof rec.usage === "object" && rec.usage
      ? { usage: rec.usage, updatedAt: rec.updatedAt }
      : { usage: {} };
  },
  logTag: "componentUsage",
});

/**
 * 从生成文本提取 ```ginkgo 块并统计元素组件出现次数（逐节点计数，含嵌套）。
 * 解析失败 / 无块的文本返回 []（调用方无需区分「没生成」与「生成坏」——
 * 结构失败已由结构断言面负责，这里只关心成功产出的词汇分布）。
 */
export function countComponentOccurrences(text: string): string[] {
  if (!text) return [];
  const names: string[] = [];
  const blockRe = /```ginkgo\n([\s\S]*?)```/g;
  for (const match of text.matchAll(blockRe)) {
    let root: unknown;
    try {
      const parsed = parser.parse(match[1]);
      if (parsed.root === null || parsed.meta.errors.length > 0) continue;
      root = parsed.root;
    } catch {
      continue;
    }
    const seen = new Set<unknown>();
    const walk = (value: unknown): void => {
      if (!value || typeof value !== "object" || seen.has(value)) return;
      seen.add(value);
      const node = value as { type?: unknown; typeName?: unknown };
      if (node.type === "element" && typeof node.typeName === "string" && node.typeName) {
        names.push(node.typeName);
      }
      // 子节点字段名未知即全键遍历（与 dashboardRefresh.collectSpecNodes 同款防御）
      for (const key of Object.keys(value as Record<string, unknown>)) {
        walk((value as Record<string, unknown>)[key]);
      }
    };
    walk(root);
  }
  return names;
}

/** 累加计数（串行化读改写）；写失败仅告警不抛出 */
export async function incrementComponentUsage(names: string[], dir?: string): Promise<void> {
  if (names.length === 0) return;
  try {
    await store.update((state) => {
      const usage = state.usage;
      for (const name of names) usage[name] = (usage[name] ?? 0) + 1;
      return { usage, updatedAt: Date.now() };
    }, dir);
  } catch (err) {
    warnJsonRmwFailure("componentUsage", "计数", err);
  }
}

/** 读聚合计数；异常 → 空表 */
export async function getComponentUsage(dir?: string): Promise<ComponentUsage> {
  return store.read(dir);
}
