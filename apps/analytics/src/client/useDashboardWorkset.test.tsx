// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useDashboardWorkset } from "./useDashboardWorkset";

function makeRequest(files: Array<{ name: string; updatedAt: number }>) {
  return vi.fn(async (url: string) => {
    if (url.includes("filePath=")) {
      const path = new URL(url, "http://x").searchParams.get("filePath") ?? "";
      const name = path.split("/").pop() ?? "";
      return new Response(
        JSON.stringify({
          content: JSON.stringify({
            id: name.replace(".dash.json", ""),
            title: name,
            dsl: "root = Root([])",
            createdAt: 1,
            updatedAt: 1,
          }),
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        files: files.map((f) => ({
          name: f.name,
          path: `dashboards/${f.name}`,
          type: "file",
          updatedAt: f.updatedAt,
        })),
      }),
      { status: 200 },
    );
  }) as unknown as (path: string, init?: RequestInit) => Promise<Response>;
}

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useDashboardWorkset（M3 §3.1 多看板切换）", () => {
  it("首扫：列表按 updatedAt 降序，activeId 落最新", async () => {
    const request = makeRequest([
      { name: "dash_aaaaaaaa.dash.json", updatedAt: 100 },
      { name: "dash_bbbbbbbb.dash.json", updatedAt: 200 },
    ]);
    const { result } = renderHook(() => useDashboardWorkset({ request, appId: "analytics" }));
    await waitFor(() => expect(result.current.list).toHaveLength(2));
    expect(result.current.activeId).toBe("dash_bbbbbbbb"); // 最新
    await waitFor(() => expect(result.current.activeRecord?.dsl).toBe("root = Root([])"));
  });

  it("手动切换：setActiveId 生效并持久化 localStorage", async () => {
    const request = makeRequest([
      { name: "dash_aaaaaaaa.dash.json", updatedAt: 100 },
      { name: "dash_bbbbbbbb.dash.json", updatedAt: 200 },
    ]);
    const { result } = renderHook(() =>
      useDashboardWorkset({ request, appId: "analytics", sessionId: "s1" }),
    );
    await waitFor(() => expect(result.current.activeId).toBe("dash_bbbbbbbb"));
    act(() => result.current.setActiveId("dash_aaaaaaaa"));
    expect(result.current.activeId).toBe("dash_aaaaaaaa");
    expect(storage.get("analytics.canvas.active.s1")).toBe("dash_aaaaaaaa");
  });

  it("request 迟到（宿主 authedFetch 晚于画布挂载）：到位后重扫出列表", async () => {
    const request = makeRequest([{ name: "dash_aaaaaaaa.dash.json", updatedAt: 100 }]);
    type HookProps = { req?: ((p: string, i?: RequestInit) => Promise<Response>) | undefined };
    const { result, rerender } = renderHook<ReturnType<typeof useDashboardWorkset>, HookProps>(
      ({ req }) => useDashboardWorkset({ request: req, appId: "analytics" }),
      { initialProps: { req: undefined } },
    );
    await act(async () => {});
    expect(result.current.list).toHaveLength(0); // 无 request：空列表（不报错）
    rerender({ req: request });
    await waitFor(() => expect(result.current.list).toHaveLength(1));
    expect(result.current.activeId).toBe("dash_aaaaaaaa");
  });

  it("localStorage 指向已删文件：回落最新", async () => {
    storage.set("analytics.canvas.active.s2", "dash_aaaaaaaa");
    const request = makeRequest([{ name: "dash_bbbbbbbb.dash.json", updatedAt: 200 }]);
    const { result } = renderHook(() =>
      useDashboardWorkset({ request, appId: "analytics", sessionId: "s2" }),
    );
    await waitFor(() => expect(result.current.list).toHaveLength(1));
    expect(result.current.activeId).toBe("dash_bbbbbbbb");
  });

  it("流式轮询：新文件自动跟随；手动切换后只提示（pendingNewId）", async () => {
    vi.useFakeTimers();
    const filesAt = (names: string[]) => names.map((name, i) => ({ name, updatedAt: 100 + i * 10 }));
    let files = filesAt(["dash_aaaaaaaa.dash.json"]);
    const requestMock = vi.fn(async (url: string) => {
      if (url.includes("filePath=")) {
        const path = new URL(url, "http://x").searchParams.get("filePath") ?? "";
        const name = path.split("/").pop() ?? "";
        return new Response(
          JSON.stringify({
            content: JSON.stringify({
              id: name.replace(".dash.json", ""),
              title: name,
              dsl: "root = Root([])",
              createdAt: 1,
              updatedAt: 1,
            }),
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          files: files.map((f) => ({
            name: f.name,
            path: `dashboards/${f.name}`,
            type: "file",
            updatedAt: f.updatedAt,
          })),
        }),
        { status: 200 },
      );
    });
    const request = requestMock as unknown as (p: string, i?: RequestInit) => Promise<Response>;

    const { result } = renderHook(() =>
      useDashboardWorkset({ request, appId: "analytics", isStreaming: true }),
    );
    // flush 首扫
    await act(async () => {});
    expect(result.current.activeId).toBe("dash_aaaaaaaa");

    // 工具落盘新看板 → 轮询（2s）发现 → 自动跟随
    files = filesAt(["dash_aaaaaaaa.dash.json", "dash_cccccccc.dash.json"]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(result.current.activeId).toBe("dash_cccccccc");
    expect(result.current.pendingNewIds).toEqual([]);

    // 手动切回旧看板 → 再落盘 → 只提示不跳（手动优先）
    act(() => result.current.setActiveId("dash_aaaaaaaa"));
    files = filesAt(["dash_aaaaaaaa.dash.json", "dash_cccccccc.dash.json", "dash_dddddddd.dash.json"]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    expect(result.current.activeId).toBe("dash_aaaaaaaa");
    expect(result.current.pendingNewIds).toEqual(["dash_dddddddd"]);
  });
});
