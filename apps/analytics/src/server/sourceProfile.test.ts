// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DynamicSourceConfig, McpConnection } from "@ginkgolab/datasources";
import { getProfile, buildProfileRecommendations, TABLES_PER_PROFILE, PROFILE_TTL_MS } from "./sourceProfile";
import type { ProfileGateway, SourceProfile } from "./sourceProfile";

/** MCP callTool 结果信封：与 dashboardRefresh.test 同款（content text JSON） */
function mcpResult(payload: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}

type CallToolFn = (name: string, args: Record<string, unknown>) => Promise<unknown>;

function makeGateway(
  callToolImpl: CallToolFn,
  opts: { sources?: string[]; connectError?: boolean } = {},
): ProfileGateway & { callToolMock: ReturnType<typeof vi.fn<CallToolFn>> } {
  const callToolMock = vi.fn(callToolImpl);
  const sources = new Set(opts.sources ?? ["pg1"]);
  return {
    callToolMock,
    get: (id: string): DynamicSourceConfig | undefined =>
      sources.has(id)
        ? { id, name: id, kind: "db", dbType: "postgres", connectionString: "postgres://x", enabled: true }
        : undefined,
    connect: async (): Promise<McpConnection> => {
      if (opts.connectError) throw new Error("连接失败");
      return { callTool: callToolMock } as unknown as McpConnection;
    },
  };
}

/** 按工具名 + SQL 特征分发的脚本化 callTool */
function scriptedCallTool(scripts: {
  tables?: string[];
  columns?: unknown[];
  bySql?: Array<{ match: RegExp; rows: unknown[] }>;
}): CallToolFn {
  return async (tool, args) => {
    if (tool === "list_tables") {
      return mcpResult({ rows: (scripts.tables ?? []).map((t) => ({ table_name: t })) });
    }
    if (tool === "describe_table") {
      return mcpResult({ rows: scripts.columns ?? [] });
    }
    const sql = String(args.sql ?? "");
    for (const { match, rows } of scripts.bySql ?? []) {
      if (match.test(sql)) return mcpResult({ rows });
    }
    throw new Error(`未脚本化的 SQL: ${sql}`);
  };
}

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "source-profile-"));
}

describe("buildProfileRecommendations（画像信号 → 推荐问题，T11b）", () => {
  const profile: SourceProfile = {
    sourceId: "pg1",
    profiledAt: 1,
    tables: [
      {
        table: "orders",
        rowCount: 1234,
        timeRange: { field: "created_at", min: "2025-01-01", max: "2025-03-31" },
        enums: [
          {
            field: "status",
            top: [
              { value: "won", count: 60 },
              { value: "lost", count: 40 },
            ],
          },
        ],
      },
      { table: "events", rowCount: 10, timeRange: { field: "ts", min: "a", max: "b" }, enums: [] },
    ],
  };

  it("时间跨度 → 趋势类问法（引用真实表/字段/区间）", () => {
    const recs = buildProfileRecommendations(profile);
    const trend = recs.find((r) => r.id === "profile-trend-orders");
    expect(trend?.text).toContain("orders");
    expect(trend?.text).toContain("created_at");
    expect(trend?.text).toContain("2025-01-01 ~ 2025-03-31");
    expect(trend?.category).toBe("画像 · pg1");
  });

  it("枚举维度 → 分布对比问法（top 值入文案，截前 3）", () => {
    const recs = buildProfileRecommendations(profile);
    const dist = recs.find((r) => r.id === "profile-dist-orders-status");
    expect(dist?.text).toContain("orders.status");
    expect(dist?.text).toContain("won、lost");
  });

  it("总量上限 PROFILE_RECOMMENDATIONS_MAX（多表多枚举不超发）", () => {
    const recs = buildProfileRecommendations(profile);
    expect(recs.length).toBeLessThanOrEqual(3);
    expect(recs.every((r) => typeof r.id === "string" && r.text.length > 0)).toBe(true);
  });

  it("无画像维度（全 null/空）→ 空推荐（静态合集兑底语义）", () => {
    expect(
      buildProfileRecommendations({ sourceId: "x", profiledAt: 1, tables: [{ table: "t", rowCount: null }] }),
    ).toEqual([]);
  });
});

describe("sourceProfile 画像数据面", () => {
  let cacheDir: string;
  beforeEach(() => {
    cacheDir = makeTmpDir();
  });

  it("happy path：行数量级 + 时间跨度 + 枚举 top 分布（全部聚合下推，不拉全量行）", async () => {
    const gateway = makeGateway(
      scriptedCallTool({
        tables: ["orders"],
        columns: [
          { column_name: "created_at", data_type: "timestamp" },
          { column_name: "status", data_type: "varchar" },
          { column_name: "amount", data_type: "decimal" },
        ],
        bySql: [
          { match: /COUNT\(\*\) AS row_count/, rows: [{ row_count: 1234 }] },
          { match: /MIN\(created_at\) AS mn/, rows: [{ mn: "2025-01-01", mx: "2025-03-31" }] },
          {
            match: /SELECT status AS value/,
            rows: [
              { value: "won", cnt: 60 },
              { value: "lost", cnt: 40 },
            ],
          },
        ],
      }),
    );
    const result = await getProfile("pg1", gateway, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    const { profile } = result;
    expect(profile.tables).toHaveLength(1);
    const t = profile.tables[0];
    expect(t.rowCount).toBe(1234);
    expect(t.timeRange).toEqual({ field: "created_at", min: "2025-01-01", max: "2025-03-31" });
    expect(t.enums?.[0]).toEqual({
      field: "status",
      top: [
        { value: "won", count: 60 },
        { value: "lost", count: 40 },
      ],
    });
    // 全部 SQL 只读聚合（无 SELECT * 裸拉行）
    for (const callArgs of gateway.callToolMock.mock.calls) {
      if (callArgs[0] === "execute_sql") {
        expect(String(callArgs[1].sql)).not.toMatch(/SELECT \s*\*/);
      }
    }
  });

  it("表数上限：超过 TABLES_PER_PROFILE 的表不入画像", async () => {
    const tables = Array.from({ length: TABLES_PER_PROFILE + 2 }, (_, i) => `t${i}`);
    const gateway = makeGateway(
      scriptedCallTool({
        tables,
        columns: [{ column_name: "id", data_type: "int" }],
        bySql: [{ match: /COUNT\(\*\)/, rows: [{ row_count: 1 }] }],
      }),
    );
    const result = await getProfile("pg1", gateway, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.profile.tables).toHaveLength(TABLES_PER_PROFILE);
  });

  it("标识符白名单：含空格/引号的表名被拒之门外（方言无关防注入）", async () => {
    const gateway = makeGateway(
      scriptedCallTool({
        tables: ["good_table", "bad table", 'evil"table'],
        columns: [{ column_name: "id", data_type: "int" }],
        bySql: [{ match: /COUNT\(\*\)/, rows: [{ row_count: 7 }] }],
      }),
    );
    const result = await getProfile("pg1", gateway, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.profile.tables.map((t) => t.table)).toEqual(["good_table"]);
  });

  it("describe 形态未识别 → 只出行数量级并标 degraded（部分成功不整体失败）", async () => {
    const gateway = makeGateway(
      scriptedCallTool({
        tables: ["mystery"],
        columns: [{ foo: "bar" }],
        bySql: [{ match: /COUNT\(\*\)/, rows: [{ row_count: 42 }] }],
      }),
    );
    const result = await getProfile("pg1", gateway, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.profile.tables[0].rowCount).toBe(42);
    // 维度不可得（describe 形态未知）= 字段缺省；null 语义保留给「命中时间列但查询失败」
    expect(result.profile.tables[0].timeRange).toBeUndefined();
    expect(result.profile.degraded).toMatch(/列清单不可得/);
  });

  it("子查询失败按项降级：COUNT 失败 → null 行数，不抛出", async () => {
    const gateway = makeGateway(
      scriptedCallTool({
        tables: ["broken"],
        columns: [{ column_name: "id", data_type: "int" }],
        // 不脚本化任何 execute_sql → 全部抛错
      }),
    );
    const result = await getProfile("pg1", gateway, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.profile.tables[0].rowCount).toBeNull();
  });

  it("源不存在 → unavailable（reason 带源 id）", async () => {
    const gateway = makeGateway(scriptedCallTool({}));
    const result = await getProfile("ghost", gateway, { dir: cacheDir });
    expect(result).toEqual({ available: false, reason: expect.stringContaining("ghost") });
  });

  it("连接失败 + 有陈旧缓存 → 回退缓存标 degraded", async () => {
    // 先落一份好缓存（正常跑一轮）
    const good = makeGateway(
      scriptedCallTool({
        tables: ["orders"],
        columns: [{ column_name: "id", data_type: "int" }],
        bySql: [{ match: /COUNT\(\*\)/, rows: [{ row_count: 5 }] }],
      }),
    );
    await getProfile("pg1", good, { dir: cacheDir });
    // 把缓存改成陈旧（TTL 外）——否则第二次直接命中缓存，走不到回退分支
    const cachePath = path.join(cacheDir, "pg1.json");
    const cached = JSON.parse(fs.readFileSync(cachePath, "utf-8")) as { profiledAt: number };
    fs.writeFileSync(cachePath, JSON.stringify({ ...cached, profiledAt: Date.now() - PROFILE_TTL_MS - 1 }));

    const broken = makeGateway(scriptedCallTool({}), { connectError: true });
    const result = await getProfile("pg1", broken, { dir: cacheDir });
    expect(result.available).toBe(true);
    if (!result.available) return;
    expect(result.profile.tables[0].rowCount).toBe(5);
    expect(result.profile.degraded).toMatch(/陈旧缓存回退/);
  });

  it("缓存 TTL：窗口内第二次调用零取数；force 跳过缓存", async () => {
    const gateway = makeGateway(
      scriptedCallTool({
        tables: ["orders"],
        columns: [],
        bySql: [{ match: /COUNT\(\*\)/, rows: [{ row_count: 1 }] }],
      }),
    );
    await getProfile("pg1", gateway, { dir: cacheDir });
    const callsAfterFirst = gateway.callToolMock.mock.calls.length;
    await getProfile("pg1", gateway, { dir: cacheDir });
    expect(gateway.callToolMock.mock.calls.length).toBe(callsAfterFirst);

    await getProfile("pg1", gateway, { dir: cacheDir, force: true });
    expect(gateway.callToolMock.mock.calls.length).toBeGreaterThan(callsAfterFirst);
    expect(PROFILE_TTL_MS).toBe(60 * 60 * 1000);
  });
});
