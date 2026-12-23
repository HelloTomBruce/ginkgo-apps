// @vitest-environment node
// 看板 CRUD 路由组测试（评审 Required 2 自 httpRoutes.test.ts 按域拆分）：
// 收藏/列表/详情/更新/删除 + 旁路刷新状态生命周期（Consider 1）。
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import { buildDashboardCrudRoutes } from "./dashboardCrudRoutes";
import { dashboardStore, type DashboardRecord } from "../dashboardStore";

/** 接缝 mock：存储层（REST 面只验证协议/状态码/载荷形态） */
vi.mock("../dashboardStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../dashboardStore")>();
  return {
    ...actual,
    dashboardStore: {
      list: vi.fn(),
      upsert: vi.fn(),
      get: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    },
  };
});

/** T2 接缝 mock：旁路刷新状态（内存版，避免测试触盘） */
const refreshStateMem = vi.hoisted(() => new Map<string, "ok" | "partial" | "failed">());
vi.mock("../dashboardRefreshState", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../dashboardRefreshState")>();
  return {
    ...actual,
    getRefreshStatus: vi.fn(async (id: string) => refreshStateMem.get(id)),
    getRefreshStatusMap: vi.fn(async () => Object.fromEntries(refreshStateMem)),
    setRefreshStatus: vi.fn(async (id: string, status: "ok" | "partial" | "failed") => {
      refreshStateMem.set(id, status);
    }),
    clearRefreshStatus: vi.fn(async (id: string) => {
      refreshStateMem.delete(id);
    }),
  };
});

const RECORD: DashboardRecord = {
  id: "dash_ab12cd34",
  title: "Bug 收敛漏斗",
  dsl: "root = Root([funnel])",
  prompt: "本迭代 Bug 收敛情况",
  sourceNames: ["GitLab"],
  origin: { sessionId: "s1", messageId: "m1" },
  createdAt: 100,
  updatedAt: 200,
};

const storeMock = <K extends keyof typeof dashboardStore>(key: K) =>
  vi.mocked(dashboardStore[key] as unknown as ReturnType<typeof vi.fn>);

function makeHandlers(): AppHttpHandler[] {
  return buildDashboardCrudRoutes(dashboardStore);
}

function call(
  handlers: AppHttpHandler[],
  method: string,
  pattern: string,
  body?: unknown,
  query = "",
): Promise<Response> {
  const handler = handlers.find((h) => h.method === method && h.pattern === pattern);
  if (!handler) throw new Error(`handler 未声明: ${method} ${pattern}`);
  const raw = new Request(`http://localhost:3006/api/apps/analytics/${pattern}${query}`, {
    method,
    ...(body !== undefined
      ? {
          body: typeof body === "string" ? body : JSON.stringify(body),
          headers: { "content-type": "application/json" },
        }
      : {}),
  });
  const params = Object.fromEntries(
    handler.pattern
      .split("/")
      .filter(Boolean)
      .map((seg) => (seg.startsWith(":") ? [seg.slice(1), "dash_ab12cd34"] : []))
      .filter(Boolean),
  );
  return Promise.resolve(handler.handler({ raw, params }));
}

beforeEach(() => {
  vi.mocked(dashboardStore.get).mockResolvedValue(RECORD);
  refreshStateMem.clear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("GET dashboards（REST 面）", () => {
  it("返回摘要列表（不含 dsl）", async () => {
    const handlers = makeHandlers();
    storeMock("list").mockResolvedValueOnce([{ id: RECORD.id, title: RECORD.title, updatedAt: 200 }]);
    const res = await call(handlers, "GET", "dashboards");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dashboards[0].id).toBe("dash_ab12cd34");
    expect(Object.keys(body.dashboards[0])).not.toContain("dsl");
  });

  it("列表投影合并旁路刷新状态（T2）", async () => {
    const handlers = makeHandlers();
    refreshStateMem.set(RECORD.id, "failed");
    storeMock("list").mockResolvedValueOnce([{ id: RECORD.id, title: RECORD.title }]);
    const body = (await (await call(handlers, "GET", "dashboards")).json()) as {
      dashboards: Array<{ refreshStatus?: string }>;
    };
    expect(body.dashboards[0].refreshStatus).toBe("failed");
  });
});

describe("POST dashboards（REST 面）", () => {
  it("收藏成功 → 201 + 摘要（不含 dsl）", async () => {
    const handlers = makeHandlers();
    storeMock("upsert").mockResolvedValueOnce({ ok: true, record: RECORD });
    const res = await call(handlers, "POST", "dashboards", { dsl: RECORD.dsl, prompt: RECORD.prompt });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.dashboard.id).toBe("dash_ab12cd34");
    expect(Object.keys(body.dashboard)).not.toContain("dsl");
    expect(storeMock("upsert")).toHaveBeenCalledWith({ dsl: RECORD.dsl, prompt: RECORD.prompt });
  });

  it("dsl 缺失 → 400 + errors", async () => {
    const handlers = makeHandlers();
    storeMock("upsert").mockResolvedValueOnce({ ok: false, status: 400, errors: ["dsl 不能为空"] });
    const res = await call(handlers, "POST", "dashboards", { prompt: "p" });
    expect(res.status).toBe(400);
    expect((await res.json()).errors).toContain("dsl 不能为空");
  });

  it("dsl 超限 → 413", async () => {
    const handlers = makeHandlers();
    storeMock("upsert").mockResolvedValueOnce({
      ok: false,
      status: 413,
      errors: ["dsl 超过 2097152 字符上限（2MB）"],
    });
    const res = await call(handlers, "POST", "dashboards", { dsl: "x" });
    expect(res.status).toBe(413);
  });

  it("非 JSON 请求体 → 400（原样透传给存储层校验）", async () => {
    const handlers = makeHandlers();
    storeMock("upsert").mockResolvedValueOnce({ ok: false, status: 400, errors: ["请求体必须是 JSON 对象"] });
    const res = await call(handlers, "POST", "dashboards", "not-json");
    expect(res.status).toBe(400);
  });

  it("评审 Consider 1：upsert 成功 → 刷新状态重置为 ok（新捕获 = 新数据，不沿用旧徽标）", async () => {
    const handlers = makeHandlers();
    refreshStateMem.set(RECORD.id, "failed");
    storeMock("upsert").mockResolvedValueOnce({ ok: true, record: RECORD });
    await call(handlers, "POST", "dashboards", { dsl: RECORD.dsl });
    expect(refreshStateMem.get(RECORD.id)).toBe("ok");
  });
});

describe("dashboards/:id（REST 面）", () => {
  it("GET 存在 → 200 完整记录（含 dsl）", async () => {
    const handlers = makeHandlers();
    const res = await call(handlers, "GET", "dashboards/:id");
    expect(res.status).toBe(200);
    expect((await res.json()).dashboard.dsl).toBe("root = Root([funnel])");
  });

  it("GET 不存在 → 404", async () => {
    const handlers = makeHandlers();
    storeMock("get").mockResolvedValueOnce(null);
    const res = await call(handlers, "GET", "dashboards/:id");
    expect(res.status).toBe(404);
  });

  it("PUT 重命名 → 200 摘要", async () => {
    const handlers = makeHandlers();
    storeMock("update").mockResolvedValueOnce({
      ok: true,
      record: { ...RECORD, title: "新名字", updatedAt: 300 },
    });
    const res = await call(handlers, "PUT", "dashboards/:id", { title: "新名字" });
    expect(res.status).toBe(200);
    expect((await res.json()).dashboard.title).toBe("新名字");
    expect(storeMock("update")).toHaveBeenCalledWith("dash_ab12cd34", { title: "新名字" });
  });

  it("PUT 不存在 → 404；无字段 → 400；超限 → 413", async () => {
    const handlers = makeHandlers();
    storeMock("update").mockResolvedValueOnce({ ok: false, status: 404, errors: ["x"] });
    expect((await call(handlers, "PUT", "dashboards/:id", { title: "x" })).status).toBe(404);
    storeMock("update").mockResolvedValueOnce({ ok: false, status: 400, errors: ["无可更新字段"] });
    expect((await call(handlers, "PUT", "dashboards/:id", {})).status).toBe(400);
    storeMock("update").mockResolvedValueOnce({ ok: false, status: 413, errors: ["dsl 超限"] });
    expect((await call(handlers, "PUT", "dashboards/:id", { dsl: "x" })).status).toBe(413);
  });

  it("DELETE 成功 → 204 并清理旁路状态；不存在 → 404", async () => {
    const handlers = makeHandlers();
    refreshStateMem.set(RECORD.id, "partial");
    storeMock("remove").mockResolvedValueOnce(true);
    const res = await call(handlers, "DELETE", "dashboards/:id");
    expect(res.status).toBe(204);
    expect(refreshStateMem.has(RECORD.id)).toBe(false); // 评审 Consider 1：孤儿清理
    storeMock("remove").mockResolvedValueOnce(false);
    expect((await call(handlers, "DELETE", "dashboards/:id")).status).toBe(404);
  });
});
