// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, cleanup } from "@testing-library/react";
import { useDashboardLibrary, resetDashboardLibraryForTesting } from "./useDashboardLibrary";

// L2 headless 钩子单测：依赖全注入（baseUrl/authHeaders），零宿主 import。
// 宿主适配层的组合根行为（收敛解析/registry 时序）由宿主
// src/hooks/useDashboards.test.ts 覆盖。

const noopHeaders = () => ({});

describe("useDashboardLibrary（L2 headless）", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // 共享桶按 key 跨测试持久——逐用例清空，保证互不串快照
    resetDashboardLibraryForTesting();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("baseUrl 为 null：全部请求短路，返回不可用错误而非发无效请求", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { result } = renderHook(() =>
      useDashboardLibrary({ baseUrl: null, appId: "analytics", authHeaders: noopHeaders }),
    );
    await act(async () => {});
    expect(result.current.summaries).toEqual([]);
    expect(result.current.loaded).toBe(true);

    await act(async () => {
      const r = await result.current.favorite({ dsl: "{}" });
      expect(r).toEqual({ ok: false, error: "看板功能不可用" });
    });
    await act(async () => {
      expect(await result.current.get("d1")).toBeNull();
    });
    await act(async () => {
      expect(await result.current.rename("d1", "x")).toBe(false);
    });
    await act(async () => {
      expect(await result.current.remove("d1")).toBe(false);
    });
    // 全程零网络请求
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("baseUrl 就绪：列表拉取带 appId 过滤参数，收藏成功后自动刷新", async () => {
    const listBody = { dashboards: [{ id: "d1", title: "A" }] };
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST" && String(url).endsWith("/dashboards")) {
        return new Response(JSON.stringify({ dashboard: { id: "d2" } }), { status: 201 });
      }
      return new Response(JSON.stringify(listBody), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const { result } = renderHook(() =>
      useDashboardLibrary({
        baseUrl: "/api/apps/analytics/dashboards",
        appId: "analytics",
        authHeaders: noopHeaders,
      }),
    );
    await act(async () => {});
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/apps/analytics/dashboards?appId=analytics",
      expect.objectContaining({ headers: expect.anything(), cache: "no-store" }),
    );
    expect(result.current.summaries).toHaveLength(1);

    await act(async () => {
      const r = await result.current.favorite({ dsl: "{}", title: "B" });
      expect(r).toEqual({ ok: true });
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/apps/analytics/dashboards",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("baseUrl 收敛（null → URL）：列表在就绪后自动补拉", async () => {
    const fetchSpy = vi.fn(
      async () => new Response(JSON.stringify({ dashboards: [{ id: "d9" }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { result, rerender } = renderHook(
      ({ baseUrl }: { baseUrl: string | null }) =>
        useDashboardLibrary({ baseUrl, appId: undefined, authHeaders: noopHeaders }),
      { initialProps: { baseUrl: null as string | null } },
    );
    await act(async () => {});
    expect(result.current.summaries).toEqual([]);

    rerender({ baseUrl: "/api/apps/analytics/dashboards" });
    await act(async () => {});
    expect(fetchSpy).toHaveBeenCalledWith("/api/apps/analytics/dashboards", expect.anything());
    expect(result.current.summaries).toHaveLength(1);
  });

  it("request 注入：全部请求走宿主鉴权通道，不触达全局 fetch", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const request = vi.fn(async (path: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ dashboard: { id: "d2" } }), { status: 201 });
      }
      return new Response(JSON.stringify({ dashboards: [{ id: "d1" }] }), { status: 200 });
    });

    const { result } = renderHook(() =>
      useDashboardLibrary({
        baseUrl: "/api/apps/analytics/dashboards",
        appId: "analytics",
        request: request as unknown as (path: string, init?: RequestInit) => Promise<Response>,
      }),
    );
    await act(async () => {});
    expect(result.current.summaries).toHaveLength(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledWith("/api/apps/analytics/dashboards?appId=analytics", {
      cache: "no-store",
    });

    await act(async () => {
      await result.current.favorite({ dsl: "{}" });
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("共享桶：同 key 多实例只发一次列表请求，且收藏变更互相可见", async () => {
    const dashboards: unknown[] = [{ id: "d1", title: "A" }];
    const fetchSpy = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        const created = { id: "d2", title: "B", origin: { messageId: "m2" } };
        dashboards.push(created);
        return new Response(JSON.stringify({ dashboard: created }), { status: 201 });
      }
      return new Response(JSON.stringify({ dashboards }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const deps = {
      baseUrl: "/api/apps/analytics/dashboards",
      appId: "analytics",
      authHeaders: noopHeaders,
    } as const;
    const a = renderHook(() => useDashboardLibrary(deps));
    const b = renderHook(() => useDashboardLibrary(deps));
    await act(async () => {});
    // 首实例拉取一次；第二实例零请求、直接读同一快照
    expect(a.result.current.summaries).toHaveLength(1);
    expect(b.result.current.summaries).toHaveLength(1);
    const listCalls = fetchSpy.mock.calls.filter(
      ([, init]) => (init as RequestInit | undefined)?.method !== "POST",
    );
    expect(listCalls).toHaveLength(1);

    // A 收藏 → 桶刷新 → B 同步可见
    await act(async () => {
      await a.result.current.favorite({ dsl: "{}" });
    });
    expect(b.result.current.summaries).toHaveLength(2);
  });
});
