"use client";

import { builtinMethodCards } from "../methodology";
import type { AppPresetQuery } from "@ginkgolab/app-sdk";

/**
 * 推荐列表 resolver（AppClientContract.resolvePresetQueries 插槽实现）。
 *
 * T11b 推荐面三级降级链：
 * 1. `GET /api/apps/analytics/recommendations`——画像信号推荐打头（引用真实
 *    表名/字段/top 值，数据相关而非卡模板）+ 方法卡静态合集兜底（服务端合并）；
 * 2. 该端点失败 → `GET /api/apps/analytics/methodology`（纯方法卡合集，原链路）；
 * 3. 再失败 → 内置卡兜底（纯数据包，无运行时依赖）。
 */
export async function resolveMethodologyPresets(): Promise<AppPresetQuery[]> {
  // 一级：画像信号推荐 + 静态合集（服务端已合并、画像失败时即纯静态）
  try {
    const res = await fetch("/api/apps/analytics/recommendations");
    if (res.ok) {
      const body: unknown = await res.json();
      const list = coercePresets((body as { presets?: unknown }).presets);
      if (list.length > 0) return list;
    }
  } catch {
    /* 静默：走下一级 */
  }

  // 二级：方法卡合并集（内置 + data/methodology/*.json 用户卡）
  try {
    const res = await fetch("/api/apps/analytics/methodology");
    if (res.ok) {
      const body: unknown = await res.json();
      const list = coercePresets(
        (body as { cards?: unknown[] }).cards?.map((c) =>
          c && typeof c === "object"
            ? {
                id: (c as Record<string, unknown>).id,
                text: (c as Record<string, unknown>).presetQuery,
                category: (c as Record<string, unknown>).name,
              }
            : undefined,
        ),
      );
      if (list.length > 0) return list;
    }
  } catch {
    /* 静默：回退内置卡兜底 */
  }
  return builtinMethodCards
    .filter((c): c is typeof c & { presetQuery: string } => Boolean(c.presetQuery))
    .map((c) => ({ id: c.id, text: c.presetQuery, category: c.name }));
}

/** 宽容投影：只收 { id: string, text: string(非空), category: string } 形态 */
function coercePresets(items: unknown): AppPresetQuery[] {
  if (!Array.isArray(items)) return [];
  const list: AppPresetQuery[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id === "string" && typeof r.text === "string" && r.text.length > 0) {
      list.push({
        id: r.id,
        text: r.text,
        category: typeof r.category === "string" ? r.category : "",
      });
    }
  }
  return list;
}
