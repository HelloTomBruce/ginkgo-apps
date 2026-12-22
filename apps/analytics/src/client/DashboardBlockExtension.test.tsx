// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { DashboardBlockExtension } from "./DashboardBlockExtension";
import { resetDashboardLibraryForTesting } from "../dashboard-lib/dashboard/useDashboardLibrary";

/**
 * MessageBlockExtension 槽位实现单测（analytics 自持工具条）：
 * - 仅 ginkgo 围栏块渲染；其余块（kind/text、其它 language）不渲染；
 * - 收藏 = POST 应用自有 REST（载荷含 dsl/prompt/origin/appId），成功/失败
 *   经宿主 notify 反馈；收藏状态按 origin.messageId 从列表判定；
 * - 导出 PDF = 宿主 onPrint 机制回调；流式期间操作禁用。
 */

const DSL = 'root = Root([MetricCard("销售额", "120万")])';

function asResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

function createRequest(favorites: unknown[] = []) {
  return vi.fn(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET" && path.startsWith("/api/apps/analytics/dashboards")) {
      return asResponse({ dashboards: favorites });
    }
    if (method === "POST" && path === "/api/apps/analytics/dashboards") {
      return asResponse({ dashboard: { id: "d2", title: "新收藏" } }, 201);
    }
    throw new Error(`unexpected ${method} ${path}`);
  });
}

function lastPostBody(fn: ReturnType<typeof createRequest>): Record<string, unknown> {
  const call = fn.mock.calls.find(([, init]) => init?.method === "POST");
  if (!call) throw new Error("未发起 POST");
  return JSON.parse(String(call[1]?.body)) as Record<string, unknown>;
}

type ExtensionProps = Parameters<typeof DashboardBlockExtension>[0];

function renderExtension(
  overrides: Partial<ExtensionProps> & { __favorites?: unknown[] } = {}
) {
  const { __favorites, ...rest } = overrides;
  const request = createRequest(__favorites);
  const notify = vi.fn();
  const onPrint = vi.fn();
  const props = {
    kind: "fenced" as const,
    language: "ginkgo",
    raw: DSL,
    messageId: "m1",
    sessionId: "s1",
    isStreaming: false,
    request: request as unknown as ExtensionProps["request"],
    notify,
    onPrint,
    precedingPrompt: "上季渠道复盘",
    activeSources: [{ id: "pg1", name: "PostgreSQL" }],
    toolCalls: [
      { toolName: "pg1_execute_sql", args: { sql: "SELECT * FROM deals" }, result: { rows: [{ id: 1 }] } },
    ],
    ...rest,
  };
  render(<DashboardBlockExtension {...props} />);
  return { request, notify, onPrint };
}

beforeEach(() => {
  // 共享桶按 key 跨测试持久——逐用例清空（每个用例注入独立的后端假件）
  resetDashboardLibraryForTesting();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DashboardBlockExtension 消息内容块扩展", () => {
  it("仅 ginkgo 围栏块渲染工具条；text 块与其它 language 不渲染", () => {
    const { container } = render(
      <DashboardBlockExtension
        kind="text"
        raw="正文"
        messageId="m1"
        isStreaming={false}
        request={createRequest() as unknown as (path: string, init?: RequestInit) => Promise<Response>}
      />
    );
    expect(container).toBeEmptyDOMElement();

    cleanup();
    const { container: container2 } = render(
      <DashboardBlockExtension
        kind="fenced"
        language="ts"
        raw="const a = 1;"
        messageId="m1"
        isStreaming={false}
        request={createRequest() as unknown as (path: string, init?: RequestInit) => Promise<Response>}
      />
    );
    expect(container2).toBeEmptyDOMElement();
  });

  it("渲染标题/收藏/导出 PDF；点击收藏 POST 应用自有 REST 并 notify 成功", async () => {
    const { request, notify } = renderExtension();

    expect(screen.getByText("动态看板")).toBeInTheDocument();
    const favoriteBtn = await screen.findByRole("button", { name: "收藏看板（消息 m1）" });
    fireEvent.click(favoriteBtn);

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已收藏到看板库", "success");
    });

    const post = request.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "POST"
    );
    expect(post).toBeDefined();
    expect(post![0]).toBe("/api/apps/analytics/dashboards");
    const body = JSON.parse(String((post![1] as RequestInit).body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      appId: "analytics",
      dsl: DSL,
      prompt: "上季渠道复盘",
      sourceNames: ["PostgreSQL"],
      origin: { messageId: "m1", sessionId: "s1" },
    });
  });

  it("列表含 origin.messageId 时显示已收藏；再次点击为覆盖更新", async () => {
    const { request, notify } = renderExtension({
      __favorites: [{ id: "d1", title: "A", origin: { messageId: "m1" } }],
    });

    const favoritedBtn = await screen.findByRole("button", { name: "已收藏，点击覆盖更新" });
    expect(favoritedBtn).toHaveTextContent("已收藏");
    fireEvent.click(favoritedBtn);

    // 覆盖更新成功后 notify 文案切换为「已更新收藏的看板」，origin 归档不变
    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已更新收藏的看板", "success");
    });
    expect(lastPostBody(request).origin).toEqual({ messageId: "m1", sessionId: "s1" });
  });

  it("流式期间收藏与导出按钮禁用", async () => {
    renderExtension({ isStreaming: true });

    const favoriteBtn = await screen.findByRole("button", { name: "收藏看板（消息 m1）" });
    expect(favoriteBtn).toBeDisabled();
    const exportBtn = screen.getByRole("button", { name: "导出 PDF（消息 m1）" });
    expect(exportBtn).toBeDisabled();
  });

  it("导出 PDF 走宿主 onPrint 机制回调", async () => {
    const { onPrint } = renderExtension();

    const exportBtn = await screen.findByRole("button", { name: "导出 PDF（消息 m1）" });
    fireEvent.click(exportBtn);
    expect(onPrint).toHaveBeenCalledTimes(1);
  });

  it("收藏失败时 notify 服务端错误文案", async () => {
    const failing = vi.fn(async (path: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "GET" && path.startsWith("/api/apps/analytics/dashboards")) {
        return asResponse({ dashboards: [] });
      }
      if (method === "POST") {
        return asResponse({ error: "dsl 超过上限" }, 413);
      }
      throw new Error(`unexpected ${method} ${path}`);
    });
    const notify = vi.fn();
    render(
      <DashboardBlockExtension
        kind="fenced"
        language="ginkgo"
        raw={DSL}
        messageId="m1"
        isStreaming={false}
        request={failing as unknown as (path: string, init?: RequestInit) => Promise<Response>}
        notify={notify}
      />
    );
    const favoriteBtn = await screen.findByRole("button", { name: "收藏看板（消息 m1）" });
    fireEvent.click(favoriteBtn);

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("dsl 超过上限", "error");
    });
  });
});
