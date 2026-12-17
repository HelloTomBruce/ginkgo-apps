// @vitest-environment node
/**
 * dashboardToolbar 声明与看板 REST 实现配对守卫（「声明者即宿主」）。
 *
 * 平台规则（基座 artifactHost.ts 语义，见 video clientContract 注释）：
 * 声明 dashboardToolbar 的应用被解析为看板 REST 宿主，收藏/模板/重命名
 * 走其自身 httpHandlers——**只声明不实现即 404**（video 事故形态）。
 *
 * 本应用是平台看板 REST 宿主：client 契约启用 REST 特性位（pin/favorite），
 * server 实现完整 dashboards 路由。本守卫双向锁定该配对：
 * 1. 事实陈述——client 启用了 pin/favorite；
 * 2. 配对纪律——声明 REST 特性位 ⟹ server.httpHandlers 必须存在；
 * 3. 实现存活——GET dashboards 路由进程内自检非 404。
 */
import { describe, it, expect, vi } from "vitest";
import type { DatasourceManager } from "@ginkgolab/datasources";
import { buildAnalyticsHttpHandlers } from "./httpRoutes";
import { dashboardStore } from "./dashboardStore";
import { analyticsInstallPackage } from "../install";
import { analyticsClientData } from "../clientContract";

vi.mock("./dashboardStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./dashboardStore")>();
  return {
    ...actual,
    dashboardStore: {
      ...actual.dashboardStore,
      list: vi.fn(async () => []),
    },
  };
});

describe("dashboardToolbar 声明与看板 REST 配对（声明者即宿主）", () => {
  it("client 契约声明 dashboardToolbar 并启用 REST 特性位（pin/favorite）", () => {
    const toolbar = analyticsClientData.dashboardToolbar;
    expect(toolbar, "dashboardToolbar 声明缺失——本应用是平台看板 REST 宿主").toBeDefined();
    expect(toolbar?.pin).toBe(true);
    expect(toolbar?.favorite).toBe(true);
  });

  it("声明 pin/favorite ⟹ server 必须实现 httpHandlers（配对纪律）", () => {
    expect(
      analyticsInstallPackage.server?.httpHandlers,
      "声明了看板工具条 REST 特性位但未实现看板 REST（video 404 事故形态）",
    ).toBeDefined();
  });

  it("GET dashboards 进程内自检：路由存在且非 404（实现面存活）", async () => {
    const handlers = buildAnalyticsHttpHandlers({
      datasources: {
        get: vi.fn(() => undefined),
        connect: vi.fn(),
      } as unknown as DatasourceManager,
      refreshArtifact: async () => ({ ok: false, reason: "unsupported" }),
    });
    const route = handlers.find((h) => h.method === "GET" && h.pattern === "dashboards");
    expect(route, "GET dashboards 路由缺失——声明者即宿主的实现面断裂").toBeDefined();
    const raw = new Request("http://localhost:3006/api/apps/analytics/dashboards");
    const res = await route!.handler({ raw, params: {} });
    expect(res.status).not.toBe(404);
  });
});
