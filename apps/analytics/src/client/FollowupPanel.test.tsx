// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { FollowupPanel } from "./FollowupPanel";

afterEach(cleanup);

describe("FollowupPanel 追问面板（M4 W2.1 筛选上下文）", () => {
  const base = { dashboardId: "dash_ab12cd34", onAction: vi.fn(), onClose: vi.fn() };

  it("无筛选：不渲染筛选行与筛选模板 chip；prompt 不带尾注", () => {
    const onAction = vi.fn();
    render(<FollowupPanel {...base} onAction={onAction} />);
    expect(screen.queryByLabelText("当前筛选：")).toBeNull();
    expect(screen.queryByText("为什么筛选后的结果是这个水平？")).toBeNull();

    fireEvent.change(screen.getByLabelText("追问输入"), { target: { value: "按地区下钻" } });
    fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
    expect(onAction).toHaveBeenCalledWith({
      prompt: "按地区下钻",
      params: { followupOf: "dash_ab12cd34" },
    });
  });

  it("有筛选：展示筛选标签 + 模板 chip；发送带 DATA-only 尾注", () => {
    const onAction = vi.fn();
    render(
      <FollowupPanel
        {...base}
        onAction={onAction}
        activeFilters={{ channel: "TikTok", period: "近30天" }}
      />,
    );
    expect(screen.getByLabelText("当前筛选：")).toBeInTheDocument();
    expect(screen.getByText("channel=TikTok")).toBeInTheDocument();
    expect(screen.getByText("period=近30天")).toBeInTheDocument();

    // 模板 chip 预填
    fireEvent.click(screen.getByText("为什么筛选后的结果是这个水平？"));
    fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    const arg = onAction.mock.calls[0][0];
    expect(arg.prompt).toContain("为什么筛选后的结果是这个水平？");
    expect(arg.prompt).toContain("（当前看板筛选：channel=TikTok；period=近30天）");
    expect(arg.params.followupOf).toBe("dash_ab12cd34");
  });

  it("手动输入也自动附筛选尾注；筛选截断至 8 条", () => {
    const onAction = vi.fn();
    const filters = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`f${i}`, `v${i}`]),
    );
    render(<FollowupPanel {...base} onAction={onAction} activeFilters={filters} />);
    fireEvent.change(screen.getByLabelText("追问输入"), { target: { value: "下钻" } });
    fireEvent.click(screen.getByRole("button", { name: "发送追问" }));
    const prompt = onAction.mock.calls[0][0].prompt as string;
    expect(prompt).toContain("f7=v7");
    expect(prompt).not.toContain("f11=v11");
  });

  it("initialText 预填（点图追问入口通道）", () => {
    render(<FollowupPanel {...base} initialText="为什么 CAC 上升？" />);
    expect(screen.getByLabelText("追问输入")).toHaveValue("为什么 CAC 上升？");
  });
});
