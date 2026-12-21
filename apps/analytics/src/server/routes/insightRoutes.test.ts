// @vitest-environment node
// 洞察与遥测路由组测试（评审 Required 2 自 httpRoutes.test.ts 按域拆分）：
// 方法卡查看 / 组件使用遥测 / 重放重试遥测 / 数据源画像 / 画像驱动推荐。
import { describe, it, expect, vi, afterEach } from "vitest";
import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import type { DatasourceManager } from "@ginkgolab/datasources";
import { buildInsightRoutes } from "./insightRoutes";

/** T9 接缝 mock：组件使用遥测（只读面；内存版避免读到开发机真实计数文件） */
const usageMem = vi.hoisted(() => ({
  usage: { SpecChart: 12, RankingList: 2 } as Record<string, number>,
  updatedAt: 1797824410758,
}));
vi.mock("../componentUsage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../componentUsage")>();
  return {
    ...actual,
    getComponentUsage: vi.fn(async () => usageMem),
  };
});

/** T12 接缝 mock：重放重试遥测（只读面，避免读到开发机真实计数文件） */
const replayStatsRouteMem = vi.hoisted(() => ({
  stats: { retries: 0, repaired: 0, exhausted: 0 },
}));
vi.mock("../queryReplayStats", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../queryReplayStats")>();
  return {
    ...actual,
    getReplayStats: vi.fn(async () => replayStatsRouteMem.stats),
  };
});

/** T11a 接缝 mock：数据源画像（隔离缓存盘面与真实取数） */
const profileMock = vi.hoisted(() => ({
  lastArgs: null as { sourceId: string } | null,
}));
vi.mock("../sourceProfile", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../sourceProfile")>();
  return {
    ...actual,
    getProfile: vi.fn(async (sourceId: string) => {
      profileMock.lastArgs = { sourceId };
      if (sourceId === "pg1") {
        return {
          available: true,
          profile: {
            sourceId,
            profiledAt: 1797824410758,
            tables: [
              {
                table: "orders",
                rowCount: 1234,
                timeRange: { field: "created_at", min: "2025-01-01", max: "2025-03-31" },
                enums: [{ field: "status", top: [{ value: "won", count: 60 }] }],
              },
            ],
          },
        };
      }
      return { available: false, reason: `数据源不可用: ${sourceId}` };
    }),
  };
});

/** 方法卡 fixture 注入（Reviews Required 2 拆分沿用） */
vi.mock("../methodologyLoader", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../methodologyLoader")>();
  return {
    ...actual,
    buildMethodologyOverview: vi.fn(() => ({
      cards: [{ id: "m_funnel", name: "获客漏斗复盘", presetQuery: "按渠道复盘获客成本与转化漏斗" }],
    })),
  };
});

function makeInsightHandlers(options: { datasources?: Partial<DatasourceManager> } = {}): AppHttpHandler[] {
  return buildInsightRoutes({
    datasources: {
      get: vi.fn(() => undefined),
      connect: vi.fn(),
      resolveActive: vi.fn(() => [{ id: "pg1", name: "pg1", kind: "db" as const, tools: [] }]),
      ...(options.datasources ?? {}),
    } as unknown as DatasourceManager,
  });
}

function call(handlers: AppHttpHandler[], method: string, pattern: string, query = ""): Promise<Response> {
  const handler = handlers.find((h) => h.method === method && h.pattern === pattern);
  if (!handler) throw new Error(`handler 未声明: ${method} ${pattern}`);
  const raw = new Request(`http://localhost:3006/api/apps/analytics/${pattern}${query}`, { method });
  return Promise.resolve(handler.handler({ raw, params: {} }));
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET methodology（方法卡查看入口）", () => {
  it("→ 200 卡集（fixture 注入）", async () => {
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "methodology");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cards[0].id).toBe("m_funnel");
  });
});

describe("GET usage/components（T9 遥测计数面）", () => {
  it("返回聚合计数与更新时刻（键 = 组件名，不含看板内容）", async () => {
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "usage/components");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { usage: Record<string, number>; updatedAt?: number };
    expect(body.usage.SpecChart).toBe(12);
    expect(body.usage.RankingList).toBe(2);
    expect(typeof body.updatedAt).toBe("number");
  });

  it("无记录 → 空表（200，不 404）", async () => {
    usageMem.usage = {};
    delete (usageMem as { updatedAt?: number }).updatedAt;
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "usage/components");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ usage: {} });
    usageMem.usage = { SpecChart: 12, RankingList: 2 };
  });
});

describe("GET usage/replay-stats（T12 重放重试遥测）", () => {
  it("返回三类计数（retries/repaired/exhausted），无记录 → 全零空表", async () => {
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "usage/replay-stats");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ retries: 0, repaired: 0, exhausted: 0 });
  });
});

describe("GET profile（T11a 数据源画像）", () => {
  it("缺 sourceId → 400", async () => {
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "profile");
    expect(res.status).toBe(400);
  });

  it("画像可用 → available + tables 投影；源不可用 → available:false（200 语义，静默降级不阻塞）", async () => {
    const handlers = makeInsightHandlers();
    const okRes = await call(handlers, "GET", "profile", "?sourceId=pg1");
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as {
      available: boolean;
      profile: { sourceId: string; tables: Array<{ table: string; rowCount: number }> };
    };
    expect(okBody.available).toBe(true);
    expect(okBody.profile.sourceId).toBe("pg1");
    expect(okBody.profile.tables[0].rowCount).toBe(1234);

    const badRes = await call(handlers, "GET", "profile", "?sourceId=ghost");
    expect(badRes.status).toBe(200);
    expect((await badRes.json()).available).toBe(false);
  });
});

describe("GET recommendations（T11b 推荐面：画像打头，静态卡兜底）", () => {
  it("画像可用 → 画像推荐打头，方法卡静态集跟随", async () => {
    const handlers = makeInsightHandlers();
    const res = await call(handlers, "GET", "recommendations");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { presets: Array<{ id: string }> };
    expect(body.presets[0]?.id).toMatch(/^profile-/);
    expect(body.presets.some((p) => p.id === "m_funnel")).toBe(true);
  });

  it("画像不可用/无启用源 → 纯静态方法卡合集（静默降级）", async () => {
    const handlers = makeInsightHandlers({
      datasources: {
        resolveActive: vi.fn(() => [{ id: "ghost", name: "ghost", kind: "db" as const, tools: [] }]),
      },
    });
    const res = await call(handlers, "GET", "recommendations");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { presets: Array<{ id: string }> };
    expect(body.presets.every((p) => !p.id.startsWith("profile-"))).toBe(true);
    expect(body.presets.some((p) => p.id === "m_funnel")).toBe(true);
  });
});
