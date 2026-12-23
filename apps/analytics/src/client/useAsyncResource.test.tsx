// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useAsyncResource } from "./useAsyncResource";

describe("useAsyncResource（Phase 4 / T4.1）", () => {
  it("成功取数：data 就位、无错误、loading 归零", async () => {
    const { result } = renderHook(() =>
      useAsyncResource(async () => ({ ok: true as const, data: { n: 1 } })),
    );
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ n: 1 });
    expect(result.current.error).toBeNull();
  });

  it("失败取数：error 文案可见，data 保持 null；retry 成功后恢复", async () => {
    let fail = true;
    const { result } = renderHook(() =>
      useAsyncResource(async () =>
        fail ? { ok: false as const, error: "HTTP 500" } : { ok: true as const, data: "ok" },
      ),
    );
    await waitFor(() => expect(result.current.error).toBe("HTTP 500"));
    expect(result.current.data).toBeNull();

    act(() => {
      fail = false;
      result.current.retry();
    });
    await waitFor(() => expect(result.current.data).toBe("ok"));
    expect(result.current.error).toBeNull();
  });

  it("applyData 外部更新：跳过重取直接刷新", async () => {
    const { result } = renderHook(() =>
      useAsyncResource(async () => ({ ok: true as const, data: 1 })),
    );
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.applyData(42));
    expect(result.current.data).toBe(42);
    expect(result.current.error).toBeNull();
  });
});
