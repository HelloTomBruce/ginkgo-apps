// @vitest-environment node
// 看板操作路由组测试（评审 Required 2 自 httpRoutes.test.ts 按域拆分）：
// 活产物刷新 / 快照导出 / 模板派生 / 物化预览 / 模板实例化 / T2 感知链路。
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { AppHttpHandler } from "@ginkgolab/app-sdk";
import type { DatasourceManager, DynamicSourceConfig } from "@ginkgolab/datasources";
import { buildDashboardCrudRoutes } from "./dashboardCrudRoutes";
import { buildDashboardOpsRoutes } from "./dashboardOpsRoutes";
import { dashboardStore, type DashboardRecord } from "../dashboardStore";

/** 接缝 mock：存储层 */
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

function makeHandlers(options: {
  datasources?: Partial<DatasourceManager>;
  refreshArtifact?: (input: {
    artifactId: string;
  }) => Promise<
    { ok: true; payload: string; stale?: string[] } | { ok: false; reason: string; error?: string }
  >;
}): AppHttpHandler[] {
  return buildDashboardOpsRoutes({
    dashboardStore,
    datasources: {
      get: vi.fn(() => undefined),
      connect: vi.fn(),
      ...(options.datasources ?? {}),
    } as unknown as DatasourceManager,
    refreshArtifact:
      options.refreshArtifact ??
      (async () => ({ ok: false, reason: "unsupported", error: "未注入刷新引擎" })),
  });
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

describe("POST dashboards/:id/refresh（REST 面）", () => {
  it("刷新成功（无 stale）→ 200 + 摘要 + 落盘携带新 dsl 与 dataUpdatedAt", async () => {
    const handlers = makeHandlers({
      refreshArtifact: async () => ({ ok: true, payload: "root = Root([chart]) // 新数据", stale: [] }),
    });
    storeMock("update").mockResolvedValueOnce({
      ok: true,
      record: { ...RECORD, dsl: "root = Root([chart]) // 新数据" },
    });
    const res = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.stale).toEqual([]);
    const updateArgs = storeMock("update").mock.calls[0][1] as { dsl: string; dataUpdatedAt?: number };
    expect(updateArgs.dsl).toContain("新数据");
    expect(typeof updateArgs.dataUpdatedAt).toBe("number");
  });

  it("部分 stale → 200 + stale 列表，不更新 dataUpdatedAt", async () => {
    const handlers = makeHandlers({
      refreshArtifact: async () => ({ ok: true, payload: "new dsl", stale: ["chart"] }),
    });
    storeMock("update").mockResolvedValueOnce({ ok: true, record: { ...RECORD, dsl: "new dsl" } });
    const res = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(res.status).toBe(200);
    expect((await res.json()).stale).toEqual(["chart"]);
    expect(
      (storeMock("update").mock.calls[0][1] as { dataUpdatedAt?: number }).dataUpdatedAt,
    ).toBeUndefined();
  });

  it("404 / readonly 400 / source-unavailable 502 / dsl-invalid 500 语义映射", async () => {
    expect(
      (
        await call(
          makeHandlers({
            refreshArtifact: async () => ({ ok: false, reason: "not-found", error: "产物不存在: x" }),
          }),
          "POST",
          "dashboards/:id/refresh",
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await call(
          makeHandlers({
            refreshArtifact: async () => ({ ok: false, reason: "readonly", error: "静态快照" }),
          }),
          "POST",
          "dashboards/:id/refresh",
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await call(
          makeHandlers({
            refreshArtifact: async () => ({
              ok: false,
              reason: "source-unavailable",
              error: "数据源不可用: pg1；建议基于原提问重新分析",
            }),
          }),
          "POST",
          "dashboards/:id/refresh",
        )
      ).status,
    ).toBe(502);
    expect(
      (
        await call(
          makeHandlers({
            refreshArtifact: async () => ({ ok: false, reason: "dsl-invalid", error: "DSL 解析失败" }),
          }),
          "POST",
          "dashboards/:id/refresh",
        )
      ).status,
    ).toBe(500);
    // replay-failed 与 source-unavailable 同一映射（502）——历史测试只覆盖后者，
    // 删掉 `|| reason === "replay-failed"` 也不会红
    expect(
      (
        await call(
          makeHandlers({
            refreshArtifact: async () => ({
              ok: false,
              reason: "replay-failed",
              error: "全部查询重放失败；建议重新分析",
            }),
          }),
          "POST",
          "dashboards/:id/refresh",
        )
      ).status,
    ).toBe(502);
  });

  it("看板不存在 → 404 且不触发刷新（先查存储再委托）", async () => {
    const refreshArtifact = vi.fn(async () => ({ ok: true as const, payload: "x" }));
    const handlers = makeHandlers({ refreshArtifact });
    storeMock("get").mockResolvedValueOnce(null);
    const res = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(res.status).toBe(404);
    expect(refreshArtifact).not.toHaveBeenCalled();
  });
});

describe("刷新状态旁路存储（T2 感知链路）", () => {
  // 生命周期横跨两个路由组（refresh=ops；GET :id/list=crud）——按真实组装层
  // 组合两组建承的 handlers，验证端到端状态可见性
  function makeLifecycleHandlers(options: {
    refreshArtifact?: (input: {
      artifactId: string;
    }) => Promise<
      { ok: true; payload: string; stale?: string[] } | { ok: false; reason: string; error?: string }
    >;
  }): AppHttpHandler[] {
    return [
      ...buildDashboardCrudRoutes(dashboardStore),
      ...buildDashboardOpsRoutes({
        dashboardStore,
        datasources: {
          get: vi.fn(() => undefined),
          connect: vi.fn(),
        } as unknown as DatasourceManager,
        refreshArtifact:
          options.refreshArtifact ??
          (async () => ({ ok: false, reason: "unsupported", error: "未注入刷新引擎" })),
      }),
    ];
  }

  it("全量成功 → ok：refresh 响应、GET :id 详情、列表投影三处可见", async () => {
    const handlers = makeLifecycleHandlers({
      refreshArtifact: async () => ({ ok: true, payload: "root = Root([chart])", stale: [] }),
    });
    storeMock("update").mockResolvedValueOnce({ ok: true, record: { ...RECORD } });
    const refreshRes = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(refreshRes.status).toBe(200);
    expect((await refreshRes.json()).refreshStatus).toBe("ok");

    const detail = (await (await call(handlers, "GET", "dashboards/:id")).json()) as {
      dashboard: { refreshStatus?: string };
    };
    expect(detail.dashboard.refreshStatus).toBe("ok");

    storeMock("list").mockResolvedValueOnce([{ id: RECORD.id, title: RECORD.title }]);
    const list = (await (await call(handlers, "GET", "dashboards")).json()) as {
      dashboards: Array<{ refreshStatus?: string }>;
    };
    expect(list.dashboards[0].refreshStatus).toBe("ok");
  });

  it("部分 stale → partial：状态可查且 dataUpdatedAt 保留旧值（既有语义不变）", async () => {
    const handlers = makeLifecycleHandlers({
      refreshArtifact: async () => ({ ok: true, payload: "new dsl", stale: ["chart"] }),
    });
    storeMock("update").mockResolvedValueOnce({ ok: true, record: { ...RECORD, dsl: "new dsl" } });
    const res = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(res.status).toBe(200);
    expect((await res.json()).refreshStatus).toBe("partial");
    expect(
      (storeMock("update").mock.calls[0][1] as { dataUpdatedAt?: number }).dataUpdatedAt,
    ).toBeUndefined();
    const detail = (await (await call(handlers, "GET", "dashboards/:id")).json()) as {
      dashboard: { refreshStatus?: string };
    };
    expect(detail.dashboard.refreshStatus).toBe("partial");
  });

  it("整体重放失败 → 502 且 failed 留痕：REST 可查、store.update 不触（数据保持原样）", async () => {
    const handlers = makeLifecycleHandlers({
      refreshArtifact: async () => ({
        ok: false,
        reason: "replay-failed",
        error: "全部取数查询重放失败（源异常或查询已失效），看板数据保持原样；建议基于原提问重新分析",
      }),
    });
    const res = await call(handlers, "POST", "dashboards/:id/refresh");
    expect(res.status).toBe(502);
    expect((await res.json()).refreshStatus).toBe("failed");
    expect(storeMock("update")).not.toHaveBeenCalled();
    const detail = (await (await call(handlers, "GET", "dashboards/:id")).json()) as {
      dashboard: { refreshStatus?: string };
    };
    expect(detail.dashboard.refreshStatus).toBe("failed");
  });

  it("请求层失败（readonly 400 / not-found 404）不写数据状态", async () => {
    await call(
      makeLifecycleHandlers({
        refreshArtifact: async () => ({ ok: false, reason: "readonly", error: "静态快照" }),
      }),
      "POST",
      "dashboards/:id/refresh",
    );
    await call(
      makeLifecycleHandlers({
        refreshArtifact: async () => ({ ok: false, reason: "not-found", error: "x" }),
      }),
      "POST",
      "dashboards/:id/refresh",
    );
    expect(refreshStateMem.size).toBe(0);
  });
});

describe("POST dashboards/export（T6 供给面，契约草案 v1）", () => {
  const EXPORT_DSL = [
    "root = Root([chart])",
    'chart = AnalyticsChart("bar", "渠道对比", "按渠道", "channel", [{"channel":"A","deals":1},{"channel":"B","deals":2}], [])',
  ].join("\n");
  const EXPORT_RECORD: DashboardRecord = { ...RECORD, dsl: EXPORT_DSL };

  it("批量导出 → 契约结构（contractVersion/sourceApp/图表事实/missing）", async () => {
    const handlers = makeHandlers({});
    // 按 id 分发（不用 Once 链：前序用例残留的 get 一次性队列会先被消费，
    // mockImplementation 与队列状态无关，确定性）
    storeMock("get").mockImplementation(async (id: string) => {
      if (id === "dash_ab12cd34") return EXPORT_RECORD;
      if (id === "dash_bb22bb22") return { ...EXPORT_RECORD, id: "dash_bb22bb22", title: "第二条" };
      return undefined;
    });
    const res = await call(handlers, "POST", "dashboards/export", {
      ids: ["dash_ab12cd34", "dash_bb22bb22", "dash_ghost"],
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      contractVersion: number;
      sourceApp: string;
      dashboards: Array<{ id: string; charts: Array<Record<string, unknown>>; dsl: string }>;
      missing: string[];
    };
    expect(body.contractVersion).toBe(1);
    expect(body.sourceApp).toBe("analytics");
    expect(body.missing).toEqual(["dash_ghost"]);
    expect(body.dashboards).toHaveLength(2);
    const chart = body.dashboards[0].charts[0];
    expect(chart.component).toBe("AnalyticsChart");
    expect(chart.statementId).toBe("chart");
    expect(chart.title).toBe("渠道对比");
    expect(chart.chartType).toBe("bar");
    expect(chart.rows).toEqual([
      { channel: "A", deals: 1 },
      { channel: "B", deals: 2 },
    ]);
    expect(chart.truncated).toBe(false);
    // 完整 DSL 权威附带（自包含真相源）
    expect(body.dashboards[0].dsl).toContain("Root([chart])");
  });

  it("行数据截断：超过 EXPORT_ROWS_PER_COMPONENT → 截至上限 + truncated 标记", async () => {
    const rows = Array.from({ length: 150 }, (_, i) => ({ channel: `c${i}`, deals: i }));
    const handlers = makeHandlers({});
    storeMock("get").mockResolvedValueOnce({
      ...EXPORT_RECORD,
      dsl: `root = Root([chart])\nchart = AnalyticsChart("bar", "t", "s", "channel", ${JSON.stringify(rows)}, [])`,
    });
    const res = await call(handlers, "POST", "dashboards/export", { ids: ["dash_ab12cd34"] });
    const chart = (
      (await res.json()) as { dashboards: Array<{ charts: Array<{ rows: unknown[]; truncated: boolean }> }> }
    ).dashboards[0].charts[0];
    expect(chart.rows).toHaveLength(100);
    expect(chart.truncated).toBe(true);
  });

  it("缺 ids / 空数组 → 400", async () => {
    const handlers = makeHandlers({});
    expect((await call(handlers, "POST", "dashboards/export")).status).toBe(400);
    expect((await call(handlers, "POST", "dashboards/export", { ids: [] })).status).toBe(400);
    expect((await call(handlers, "POST", "dashboards/export", { ids: ["", 42] })).status).toBe(400);
  });

  it("ids 超上限 → 去重后截至 EXPORT_IDS_MAX，多出部分不报错", async () => {
    const handlers = makeHandlers({});
    const ids = Array.from({ length: 25 }, (_, i) => `dash_${i}`);
    const res = await call(handlers, "POST", "dashboards/export", { ids });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { dashboards: unknown[]; missing: string[] };
    expect(body.dashboards.length).toBe(0); // 均不存在 → missing
    expect(body.missing.length).toBe(20);
  });
});

describe("POST dashboards/:id/save-as-template（REST 面）", () => {
  it("收藏转模板：update kind+meta，200 返回摘要", async () => {
    const handlers = makeHandlers({});
    storeMock("get").mockResolvedValue({ ...RECORD, kind: undefined, templateMeta: undefined });
    storeMock("update").mockResolvedValueOnce({
      ok: true,
      record: { ...RECORD, kind: "template", title: "Bug 收敛漏斗" },
    });
    const res = await call(handlers, "POST", "dashboards/:id/save-as-template", {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dashboard.kind).toBe("template");
    expect(storeMock("update")).toHaveBeenCalledWith("dash_ab12cd34", {
      kind: "template",
      templateMeta: { abstractPrompt: RECORD.prompt },
    });
  });

  it("看板不存在 → 404；参数非法 → 400", async () => {
    const handlers = makeHandlers({});
    storeMock("get").mockResolvedValueOnce(null);
    expect((await call(handlers, "POST", "dashboards/:id/save-as-template", {})).status).toBe(404);
    storeMock("get").mockResolvedValue(RECORD);
    storeMock("update").mockResolvedValueOnce({ ok: false, status: 400, errors: ["非法"] });
    expect((await call(handlers, "POST", "dashboards/:id/save-as-template", {})).status).toBe(400);
  });
});

describe("POST dashboards/preview-query（REST 面，真实物化链路 + 内存信封 mock）", () => {
  const PG_SOURCE: DynamicSourceConfig = {
    id: "pg1",
    name: "主库",
    kind: "db",
    dbType: "postgres",
    connectionString: "postgres://localhost/t",
    enabled: true,
  };
  const mcpRows = (rows: Record<string, unknown>[]) => ({
    content: [{ type: "text", text: JSON.stringify({ rowCount: rows.length, rows }) }],
  });
  function makeRealDatasources() {
    const callTool = vi.fn();
    const manager = {
      get: (id: string) => (id === "pg1" ? PG_SOURCE : undefined),
      connect: vi.fn(async () => ({ callTool })),
    } as unknown as DatasourceManager;
    callTool.mockImplementation(async (_name: string, args: Record<string, unknown>) => {
      if (args.table_name) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify([
                { column: "province", type: "text" },
                { column: "capacity", type: "numeric" },
              ]),
            },
          ],
        };
      }
      return mcpRows([{ province: "江苏", capacity: 42 }]);
    });
    return { manager, callTool };
  }
  const validSpec = {
    dims: [{ field: "province" }],
    meas: [{ field: "capacity", agg: "sum" }],
    chartType: "bar",
    sourceId: "pg1",
    filters: [{ field: "province", op: "eq", value: "江苏" }],
  };
  it("合法声明 → 200 rows（筛选值随 spec 物化）", async () => {
    const { manager, callTool } = makeRealDatasources();
    const handlers = makeHandlers({ datasources: manager });
    const res = await call(handlers, "POST", "dashboards/preview-query", {
      sourceId: "pg1",
      table: "power_stats",
      spec: validSpec,
    });
    expect(res.status).toBe(200);
    expect((await res.json()).rows).toEqual([{ province: "江苏", capacity: 42 }]);
    const exec = callTool.mock.calls.find(([n]) => n === "execute_sql");
    expect(String(exec?.[1].sql)).toContain("WHERE province = ?");
  });
  it("spec 非法 / 表名不合法 / 缺 sourceId → 400", async () => {
    const { manager } = makeRealDatasources();
    const handlers = makeHandlers({ datasources: manager });
    expect(
      (
        await call(handlers, "POST", "dashboards/preview-query", {
          sourceId: "pg1",
          table: "t",
          spec: { dims: [] },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(handlers, "POST", "dashboards/preview-query", {
          sourceId: "pg1",
          table: "t; DROP",
          spec: validSpec,
        })
      ).status,
    ).toBe(400);
    expect(
      (await call(handlers, "POST", "dashboards/preview-query", { table: "t", spec: validSpec })).status,
    ).toBe(400);
  });
  it("源不存在 → 404", async () => {
    const { manager } = makeRealDatasources();
    const handlers = makeHandlers({ datasources: manager });
    expect(
      (
        await call(handlers, "POST", "dashboards/preview-query", {
          sourceId: "nope",
          table: "t",
          spec: validSpec,
        })
      ).status,
    ).toBe(404);
  });
  it("声明字段在结果集缺失 → 400 且回传 missing 清单", async () => {
    const { manager, callTool } = makeRealDatasources();
    const handlers = makeHandlers({ datasources: manager });
    // describe_table 只回 "other" 列 → 声明的 province/capacity 均属幻觉字段
    callTool.mockImplementation(async (name: string) => {
      if (name === "describe_table") {
        return {
          content: [{ type: "text", text: JSON.stringify([{ column: "other", type: "text" }]) }],
        };
      }
      return mcpRows([{ other: "x" }]);
    });
    const res = await call(handlers, "POST", "dashboards/preview-query", {
      sourceId: "pg1",
      table: "power_stats",
      spec: validSpec,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).missing).toEqual(["province", "capacity"]);
  });
  it("物化执行失败 → 502（源侧错误不冒泡成 500）", async () => {
    const { manager, callTool } = makeRealDatasources();
    const handlers = makeHandlers({ datasources: manager });
    callTool.mockImplementation(async () => {
      throw new Error("源侧执行失败");
    });
    const res = await call(handlers, "POST", "dashboards/preview-query", {
      sourceId: "pg1",
      table: "power_stats",
      spec: validSpec,
    });
    expect(res.status).toBe(502);
  });
});

describe("POST dashboards/from-template（REST 面）", () => {
  it("模板重绑定 → 201 返回模板副本摘要", async () => {
    const TEMPLATE_RECORD = {
      id: "dash_tmpl0001",
      title: "容量模板",
      kind: "template",
      templateMeta: { abstractPrompt: "各省容量分布报表" },
      dsl: 'root = Root([chart])\nchart = SpecChart("各省容量", {"dims":[{"field":"province"}],"meas":[{"field":"capacity","agg":"sum"}],"chartType":"bar","sourceId":"pg1"}, "power_stats", [{"province":"广东","capacity":1}])',
      queries: [
        {
          id: "q_00af5f39",
          sourceId: "pg1",
          kind: "sql" as const,
          payload: "SELECT province, capacity FROM power_stats",
        },
      ],
      bindings: { chart: "q_00af5f39" },
      createdAt: 1,
      updatedAt: 2,
    };
    const manager = {
      get: vi.fn(() => ({ id: "duck1", name: "DuckDB", kind: "file", enabled: true })),
      connect: vi.fn(),
    } as unknown as DatasourceManager;
    const handlers = makeHandlers({ datasources: manager });
    storeMock("get").mockResolvedValue(TEMPLATE_RECORD);
    storeMock("upsert").mockResolvedValue({
      ok: true,
      record: { ...TEMPLATE_RECORD, id: "dash_copy0001", sourceId: "duck1" },
      status: 201,
    });

    const res = await call(handlers, "POST", "dashboards/from-template", {
      templateId: "dash_tmpl0001",
      targetSourceId: "duck1",
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.dashboard.title).toContain("容量模板");

    // 断言**真实换源语义**（历史教训：只断言 mock 自带的标题，把 retargetTemplate
    // 整体删掉依然全绿）：落盘草稿必须
    //   ① queries.sourceId 换到目标源；② DSL 内 SpecChart.sourceId 换源；
    //   ③ 标题注记「（模板副本）」；④ kind 归位 favorite 且模板元信息清空。
    const upsertArgs = storeMock("upsert").mock.calls[0][0] as {
      title?: string;
      kind?: string;
      templateMeta?: unknown;
      queries?: Array<{ sourceId?: string }>;
      dsl?: string;
    };
    expect(upsertArgs.title).toContain("（模板副本）");
    expect(upsertArgs.kind).toBe("favorite");
    expect(upsertArgs.templateMeta).toBeUndefined();
    expect(upsertArgs.queries?.[0]?.sourceId).toBe("duck1");
    expect(upsertArgs.dsl).not.toContain("pg1");
    expect(upsertArgs.dsl).toContain("duck1");
  });

  it("模板不存在 → 404；目标源不可用 → 404", async () => {
    const manager = {
      get: vi.fn(() => ({ id: "duck1", name: "DuckDB", kind: "file", enabled: true })),
      connect: vi.fn(),
    } as unknown as DatasourceManager;
    const handlers = makeHandlers({ datasources: manager });
    storeMock("get").mockResolvedValueOnce(null);
    expect(
      (
        await call(handlers, "POST", "dashboards/from-template", {
          templateId: "dash_missing",
          targetSourceId: "duck1",
        })
      ).status,
    ).toBe(404);

    storeMock("get").mockResolvedValueOnce({
      id: "dash_tmpl0001",
      title: "容量模板",
      kind: "template",
      templateMeta: { abstractPrompt: "各省容量分布报表" },
      dsl: "root = Root([chart])",
      queries: [],
      bindings: {},
      createdAt: 1,
      updatedAt: 2,
    });
    const disabledManager = {
      get: vi.fn(() => ({ id: "duck1", name: "DuckDB", kind: "file", enabled: false })),
      connect: vi.fn(),
    } as unknown as DatasourceManager;
    expect(
      (
        await call(makeHandlers({ datasources: disabledManager }), "POST", "dashboards/from-template", {
          templateId: "dash_tmpl0001",
          targetSourceId: "duck1",
        })
      ).status,
    ).toBe(404);
  });

  it("缺 templateId → 400", async () => {
    const handlers = makeHandlers({});
    const res = await call(handlers, "POST", "dashboards/from-template", {});
    expect(res.status).toBe(400);
  });
});
