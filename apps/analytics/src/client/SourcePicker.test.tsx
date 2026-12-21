// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { resetPlanSuggestions } from "./modeSuggestion";
import { SourcePicker } from "./SourcePicker";

const SOURCES = [
  { id: "postgres", name: "PostgreSQL 分析库", enabled: true, builtin: true },
  { id: "jira", name: "Jira MCP", enabled: true, builtin: false },
  { id: "off-one", name: "已停用源", enabled: false, builtin: false },
  { id: "mysql-a", name: "订单库", enabled: true, builtin: false },
];

describe("SourcePicker", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("点击后向上弹出选择层，不遮挡下方输入区", () => {
    render(<SourcePicker sources={SOURCES} selected={undefined} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    const panel = screen.getByRole("group", { name: "数据源选择" });
    expect(panel.className).toContain("bottom-full");
    expect(panel.className).not.toContain("top-full");
  });

  it("disabled 锁定时面板只读：勾选框禁用、显示锁定提示、点击无副作用", () => {
    const onChange = vi.fn();
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={onChange} disabled />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    expect(screen.getByText(/已锁定/)).toBeInTheDocument();
    const cb = screen.getByLabelText("Jira MCP");
    expect(cb).toBeDisabled();
    expect(cb).not.toBeChecked();
    fireEvent.click(cb);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("仅渲染启用源，selected 为 undefined 时全选", () => {
    render(<SourcePicker sources={SOURCES} selected={undefined} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    expect(screen.getByLabelText("PostgreSQL 分析库")).toBeChecked();
    expect(screen.getByLabelText("Jira MCP")).toBeChecked();
    expect(screen.getByLabelText("订单库")).toBeChecked();
    expect(screen.queryByLabelText("已停用源")).not.toBeInTheDocument();
    // 计数：3/3
    expect(screen.getByRole("button", { name: /数据源/ }).textContent).toContain("3/3");
  });

  it("selected 指定部分源时仅勾选对应项", () => {
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    expect(screen.getByLabelText("PostgreSQL 分析库")).toBeChecked();
    expect(screen.getByLabelText("Jira MCP")).not.toBeChecked();
  });

  it("勾选/取消触发 onChange 且保持源顺序", () => {
    const onChange = vi.fn();
    const { rerender } = render(<SourcePicker sources={SOURCES} selected={undefined} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    // 取消 Jira：undefined 全选基础上得到 [postgres, mysql-a]
    fireEvent.click(screen.getByLabelText("Jira MCP"));
    expect(onChange).toHaveBeenLastCalledWith(["postgres", "mysql-a"]);

    // 受控更新后重新勾选 Jira：恢复全量列表
    rerender(<SourcePicker sources={SOURCES} selected={["postgres", "mysql-a"]} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("Jira MCP"));
    expect(onChange).toHaveBeenLastCalledWith(["postgres", "jira", "mysql-a"]);
  });

  it("部分勾选状态下取消一项得到剩余子集", () => {
    const onChange = vi.fn();
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    fireEvent.click(screen.getByLabelText("PostgreSQL 分析库"));

    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("selected 空数组时全部未勾选，计数 0/3", () => {
    render(<SourcePicker sources={SOURCES} selected={[]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    expect(screen.getByLabelText("PostgreSQL 分析库")).not.toBeChecked();
    expect(screen.getByRole("button", { name: /数据源/ }).textContent).toContain("0/3");
  });

  it("点击行文本（label 区域）与点击复选框本体均恰好切换一次", () => {
    // 回归守护：label 激活行为会向内部 labelable button 转发一次 click，
    // 若行上再挂 onClick 会与转发叠加成双切换（取消又勾回，表现为「没反应」）
    const onChange = vi.fn();
    const { rerender } = render(<SourcePicker sources={SOURCES} selected={undefined} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    // 点击复选框本体：一次切换
    fireEvent.click(screen.getByLabelText("Jira MCP"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(["postgres", "mysql-a"]);
    rerender(<SourcePicker sources={SOURCES} selected={["postgres", "mysql-a"]} onChange={onChange} />);

    // 点击行文本：label 激活行为转发恰好一次 click → 一次切换（重新勾选）
    fireEvent.click(screen.getByText("Jira MCP"));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith(["postgres", "jira", "mysql-a"]);
  });

  it("画像卡（T11b）：展开时拉取单选源画像并渲染；失败静默不渲染", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              available: true,
              profile: {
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
                ],
              },
            }),
            { status: 200 },
          ),
      ),
    );
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    // 单选源 postgres → 画像卡出现（表名/行数/时间跨度/枚举 top）
    const card = await screen.findByTestId("source-profile-card");
    expect(card.textContent).toContain("画像 · orders");
    expect(card.textContent).toContain("1,234");
    expect(card.textContent).toContain("created_at: 2025-01-01 ~ 2025-03-31");
    expect(card.textContent).toContain("status: won / lost");
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledWith("/api/apps/analytics/profile?sourceId=postgres");

    // 失败路径：REST 拒绝 → 无卡片、无未处理异常
    cleanup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("source-profile-card")).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("模式建议（T10：画像信号 → 首会话一次，纯文案不打断）", () => {
  beforeEach(() => {
    localStorage.clear();
    resetPlanSuggestions();
  });

  function stubProfile(tables: Array<{ table: string; rowCount?: number }>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ available: true, profile: { tables } }), { status: 200 }),
      ),
    );
  }

  it("大源（行数合计 ≥ 阈值）→ 首次展开出现建议行（含原因与规划模式提示）", async () => {
    stubProfile([{ table: "orders", rowCount: 150_000 }]);
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));

    const line = await screen.findByTestId("plan-suggestion");
    expect(line.textContent).toContain("150,000");
    expect(line.textContent).toContain("规划模式");
    vi.unstubAllGlobals();
  });

  // 「会话一次」语义的回归由 modeSuggestion.test.ts 模块单测覆盖（避免
  // RTL 跨测试容器时序的脆弱 DOM 双挂载断言）。

  it("小源（阈值内）→ 不建议", async () => {
    cleanup(); // 防前序用例 DOM 泄漏
    stubProfile([{ table: "orders", rowCount: 1_234 }]);
    render(<SourcePicker sources={SOURCES} selected={["postgres"]} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /数据源/ }));
    await screen.findByTestId("source-profile-card");
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("plan-suggestion")).toBeNull();
    vi.unstubAllGlobals();
  });
});
