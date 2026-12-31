// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { DashboardsTab } from "./DashboardsTab";
import { resetDashboardLibraryForTesting } from "../dashboard-lib/dashboard/useDashboardLibrary";

/**
 * 侧栏「看板」Tab 面板单测（analytics 自持）：
 * 列表渲染 / 预览（get → Dialog + UiSpecRenderer）/ 删除确认 / 行内重命名 /
 * 模板互转 / 快照导入。REST 全部经宿主注入的 request 通道（单测注入 mock）。
 */

function asResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const DSL = 'root = Root([MetricCard("销售额", "120万")])';

function summary(id: string, title: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    appId: "analytics",
    title,
    prompt: "上季渠道复盘",
    sourceNames: ["PostgreSQL"],
    origin: { messageId: `msg-${id}` },
    updatedAt: 1700000000000,
    ...extra,
  };
}

function record(id: string, title: string) {
  return {
    ...summary(id, title),
    dsl: DSL,
    queries: [{ id: "q_abc12345", sourceId: "pg1", kind: "sql", payload: "SELECT 1" }],
    bindings: {},
    dataUpdatedAt: 1700000000000,
  };
}

const SOURCES = [
  { id: "pg1", name: "PostgreSQL", enabled: true },
  { id: "mysql1", name: "MySQL", enabled: true },
];

function createBackend() {
  const state = {
    list: [summary("d1", "渠道复盘")] as Array<Record<string, unknown>>,
    records: { d1: record("d1", "渠道复盘") } as Record<string, Record<string, unknown>>,
  };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const base = "/api/apps/analytics/dashboards";
    if (method === "GET" && path === `${base}?appId=analytics`) {
      return asResponse({ dashboards: state.list });
    }
    if (method === "GET" && path === `${base}/d1`) {
      return asResponse({ dashboard: state.records.d1 });
    }
    if (method === "PUT" && path === `${base}/d1`) {
      const body = JSON.parse(String(init?.body)) as { title: string };
      state.list = state.list.map((d) => (d.id === "d1" ? { ...d, title: body.title } : d));
      state.records.d1 = { ...state.records.d1, title: body.title };
      return asResponse({ dashboard: state.list[0] });
    }
    if (method === "DELETE" && path === `${base}/d1`) {
      state.list = state.list.filter((d) => d.id !== "d1");
      return new Response(null, { status: 204 });
    }
    if (method === "POST" && path === `${base}/d1/save-as-template`) {
      state.list = state.list.map((d) => (d.id === "d1" ? { ...d, kind: "template" } : d));
      return asResponse({ dashboard: state.list[0] });
    }
    if (method === "POST" && path === base) {
      return asResponse({ dashboard: { id: "d2", title: "导入看板" } }, 201);
    }
    if (method === "POST" && path === `${base}/d1/refresh`) {
      return asResponse({ dashboard: state.list[0], stale: ["c1"] });
    }
    if (method === "POST" && path === `${base}/from-template`) {
      const record9 = record("d9", "渠道复盘 副本");
      state.records.d9 = record9;
      state.list = [summary("d9", "渠道复盘 副本"), ...state.list];
      return asResponse({ dashboard: state.list[0] }, 201);
    }
    if (method === "GET" && path === "/api/datasources") {
      return asResponse({ sources: SOURCES });
    }
    if (method === "GET" && path === `${base}/d9`) {
      return asResponse({ dashboard: state.records.d9 });
    }
    throw new Error(`unexpected ${method} ${path}`);
  });
  return { request, state };
}

const notify = vi.fn();

function renderTab(backend = createBackend()) {
  render(
    <DashboardsTab
      appId="analytics"
      onSelectPrompt={vi.fn()}
      request={backend.request as unknown as (path: string, init?: RequestInit) => Promise<Response>}
      notify={notify}
    />,
  );
  return backend;
}

async function openMenu(name: string) {
  const trigger = await screen.findByRole("button", { name: `看板 ${name} 更多操作` });
  fireEvent.click(trigger);
  return screen.getByRole("menu", { name: `看板 ${name} 操作菜单` });
}

beforeEach(() => {
  notify.mockClear();
  // 共享桶按 key 跨测试持久——逐用例清空
  resetDashboardLibraryForTesting();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("DashboardsTab 侧栏看板收藏面板", () => {
  it("空列表渲染空态引导与导入入口", async () => {
    const backend = createBackend();
    backend.state.list = [];
    renderTab(backend);

    expect(await screen.findByText(/还没有收藏的看板/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "导入看板快照" })).toBeInTheDocument();
  });

  it("列表项渲染标题 / 原始提问 / 数据源徽章", async () => {
    renderTab();

    expect(await screen.findByText("渠道复盘")).toBeInTheDocument();
    expect(screen.getByText("上季渠道复盘")).toBeInTheDocument();
    expect(screen.getByText("PostgreSQL")).toBeInTheDocument();
  });

  it("点击查看：get 完整记录并打开预览弹窗渲染 UiSpec 内容", async () => {
    const backend = renderTab();

    fireEvent.click(await screen.findByRole("button", { name: "查看看板 渠道复盘" }));

    const dialog = await screen.findByRole("dialog", { name: "看板预览：渠道复盘" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("销售额")).toBeInTheDocument();
    expect(backend.request).toHaveBeenCalledWith("/api/apps/analytics/dashboards/d1", { cache: "no-store" });
  });

  it("删除走两次菜单确认（DropdownMenu 选中即收起语义）：DELETE 后列表刷新移除该项", async () => {
    renderTab();
    await openMenu("渠道复盘");

    // 第一次：点「删除」→ 菜单收起并进入待确认态
    fireEvent.click(screen.getByRole("menuitem", { name: "删除看板 渠道复盘" }));
    // 第二次：重开菜单 → 删除项已变为「确认删除」
    await openMenu("渠道复盘");
    fireEvent.click(screen.getByRole("menuitem", { name: "确认删除看板 渠道复盘" }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已删除收藏", "success");
    });
    await waitFor(() => {
      expect(screen.queryByText("渠道复盘")).not.toBeInTheDocument();
    });
  });

  it("行内重命名：菜单进入编辑 → Enter 提交 PUT → 列表刷新新标题", async () => {
    const backend = renderTab();
    await openMenu("渠道复盘");

    fireEvent.click(screen.getByRole("menuitem", { name: "重命名看板 渠道复盘" }));
    const input = screen.getByRole("textbox", { name: "重命名看板 渠道复盘" });
    fireEvent.change(input, { target: { value: "新标题" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已重命名", "success");
    });
    const put = backend.request.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "PUT",
    );
    expect(put).toBeDefined();
    expect(JSON.parse(String((put![1] as RequestInit).body))).toEqual({ title: "新标题" });
    expect(await screen.findByText("新标题")).toBeInTheDocument();
  });

  it("存为模板：POST save-as-template 后列表项出现模板徽章", async () => {
    renderTab();
    await openMenu("渠道复盘");

    fireEvent.click(screen.getByRole("menuitem", { name: "存为模板 渠道复盘" }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("模板状态已更新", "success");
    });
    expect(await screen.findByText("模板")).toBeInTheDocument();
  });

  it("导出快照：get 完整记录后走下载链路并 notify 成功", async () => {
    const createObjectURL = vi.fn(() => "blob:mock");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });

    renderTab();
    await openMenu("渠道复盘");

    fireEvent.click(screen.getByRole("menuitem", { name: "导出看板 渠道复盘" }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已导出快照", "success");
    });
    expect(createObjectURL).toHaveBeenCalled();
  });

  it("导入快照：文件解析校验后 POST 落库（origin 置空视为手动导入）", async () => {
    const backend = renderTab();

    const file = new File([JSON.stringify({ dsl: DSL, title: "导入看板" })], "import.ginkgo.json", {
      type: "application/json",
    });
    fireEvent.change(screen.getByLabelText("导入看板快照文件"), {
      target: { files: [file] },
    });

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已导入看板库", "success");
    });
    const post = backend.request.mock.calls.find(
      ([path, init]) =>
        path === "/api/apps/analytics/dashboards" && (init as RequestInit | undefined)?.method === "POST",
    );
    expect(post).toBeDefined();
    const body = JSON.parse(String((post![1] as RequestInit).body)) as Record<string, unknown>;
    expect(body).toMatchObject({ appId: "analytics", dsl: DSL, title: "导入看板" });
  });

  it("用模板新建：多数据源经序号选择后 from-template 派生并打开新看板预览", async () => {
    const backend = createBackend();
    backend.state.list = [summary("d1", "渠道模板", { kind: "template" })];
    backend.state.records.d1 = record("d1", "渠道模板");
    renderTab(backend);
    vi.spyOn(window, "prompt").mockReturnValue("1");
    await openMenu("渠道模板");

    fireEvent.click(screen.getByRole("menuitem", { name: "用模板新建 渠道模板" }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已从模板创建新看板", "success");
    });
    // 新看板自动打开预览（from-template 返回 newId → get 完整记录）
    const dialog = await screen.findByRole("dialog", { name: "看板预览：渠道复盘 副本" });
    expect(dialog).toBeInTheDocument();
    const fromTemplate = backend.request.mock.calls.find(
      ([path, init]) =>
        path === "/api/apps/analytics/dashboards/from-template" &&
        (init as RequestInit | undefined)?.method === "POST",
    );
    expect(fromTemplate).toBeDefined();
    expect(JSON.parse(String((fromTemplate![1] as RequestInit).body))).toEqual({
      templateId: "d1",
      targetSourceId: "pg1",
    });
  });
});
