// @vitest-environment node
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { builtinMethodCards } from "../methodology";
import { resolveMethodologyPresets } from "./methodologyPresets";

const realFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = vi.fn();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** 按 URL 分发的 fetch mock（recommendations 一级 → methodology 二级 → 内置兜底） */
function mockFetchByUrl(routes: Record<string, unknown | Error>) {
  vi.mocked(globalThis.fetch).mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : String(input);
    for (const [path, payload] of Object.entries(routes)) {
      if (url.endsWith(path)) {
        if (payload instanceof Error) throw payload;
        return new Response(JSON.stringify(payload), { status: 200 });
      }
    }
    throw new Error(`未脚本化的请求: ${url}`);
  });
}

describe("resolveMethodologyPresets（resolvePresetQueries 插槽：三级降级链）", () => {
  it("一级：recommendations 画像推荐打头（数据相关问法），静态卡跟随", async () => {
    mockFetchByUrl({
      "/api/apps/analytics/recommendations": {
        presets: [
          { id: "profile-trend-orders", text: "orders 的时间走势", category: "画像 · pg1" },
          { id: "m_funnel", text: "按渠道复盘获客成本", category: "获客漏斗复盘" },
        ],
      },
    });
    const presets = await resolveMethodologyPresets();
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/apps/analytics/recommendations");
    expect(presets[0]).toEqual({
      id: "profile-trend-orders",
      text: "orders 的时间走势",
      category: "画像 · pg1",
    });
    expect(presets[1]?.id).toBe("m_funnel");
  });

  it("一级失败 → 二级方法卡合并集（含用户卡，无 presetQuery 的卡不进推荐）", async () => {
    mockFetchByUrl({
      "/api/apps/analytics/recommendations": new Error("offline"),
      "/api/apps/analytics/methodology": {
        cards: [
          { id: "trend", name: "趋势与同比环比", presetQuery: "走势如何？" },
          { id: "my-card", name: "我的方法", presetQuery: "自定义提问？" },
          { id: "no-preset", name: "无预设卡" }, // 无 presetQuery 不进推荐
        ],
      },
    });
    const presets = await resolveMethodologyPresets();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2);
    expect(presets).toEqual([
      { id: "trend", text: "走势如何？", category: "趋势与同比环比" },
      { id: "my-card", text: "自定义提问？", category: "我的方法" },
    ]);
  });

  it("recommendations 返回空 presets → 降级二级（不渲染空推荐）", async () => {
    mockFetchByUrl({
      "/api/apps/analytics/recommendations": { presets: [] },
      "/api/apps/analytics/methodology": {
        cards: [{ id: "trend", name: "趋势", presetQuery: "走势如何？" }],
      },
    });
    const presets = await resolveMethodologyPresets();
    expect(presets).toEqual([{ id: "trend", text: "走势如何？", category: "趋势" }]);
  });

  it("两级全失败 → 内置卡兜底", async () => {
    mockFetchByUrl({
      "/api/apps/analytics/recommendations": new Error("offline"),
      "/api/apps/analytics/methodology": new Error("offline"),
    });
    const presets = await resolveMethodologyPresets();
    expect(presets.length).toBe(builtinMethodCards.filter((c) => c.presetQuery).length);
    expect(presets[0]).toMatchObject({ id: "trend", category: expect.any(String) });
  });

  it("形态不合规的 presets 条目被过滤（宽容投影）", async () => {
    mockFetchByUrl({
      "/api/apps/analytics/recommendations": {
        presets: [
          { id: "ok", text: "合法问法" },
          { id: 42, text: "id 非字符串" },
          { id: "no-text" },
          "not-an-object",
        ],
      },
    });
    const presets = await resolveMethodologyPresets();
    expect(presets).toEqual([{ id: "ok", text: "合法问法", category: "" }]);
  });
});
