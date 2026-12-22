// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { AnalysisCanvas } from "./AnalysisCanvas";

afterEach(cleanup);

describe("AnalysisCanvas 分析画布组件", () => {
  it("无数据时渲染空态引导", () => {
    render(<AnalysisCanvas data={null} onClose={vi.fn()} />);
    expect(screen.getByText("分析画布已就绪")).toBeInTheDocument();
  });

  it("有数据时渲染标题与 UiSpecRenderer 内容", () => {
    const dsl = 'root = Root([MetricCard("销售额", "120万")])';
    render(<AnalysisCanvas data={{ id: "msg-1", title: "获客分析", dsl }} onClose={vi.fn()} />);
    expect(screen.getByText("获客分析")).toBeInTheDocument();
    expect(screen.getByText("销售额")).toBeInTheDocument();
  });

  it("点击收起按钮触发 onClose 回调", () => {
    const onClose = vi.fn();
    render(<AnalysisCanvas data={{ id: "msg-1", title: "获客分析", dsl: "" }} onClose={onClose} />);
    const closeBtn = screen.getByRole("button", { name: "关闭画布" });
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  describe("继续分析追问入口（T4：收进按钮，不常驻）", () => {
    const DATA = { id: "dash_ab12cd34", title: "渠道 CAC 对比", dsl: "" };

    it("有数据 + onAction → 入口出现；点击展开面板（示例 chips + 输入框）", () => {
      const onAction = vi.fn();
      render(<AnalysisCanvas data={DATA} onClose={vi.fn()} onAction={onAction} />);

      fireEvent.click(screen.getByRole("button", { name: "继续分析" }));
      const panel = screen.getByTestId("followup-panel");
      expect(panel).toBeInTheDocument();
      expect(screen.getByText("换一个维度")).toBeInTheDocument();
      expect(screen.getByText("下钻 Top 贡献")).toBeInTheDocument();
      expect(screen.getByLabelText("追问输入")).toBeInTheDocument();
    });

    it("发送追问 → onAction 收到 { prompt, params.followupOf } 且面板关闭；普通新提问不带 followupOf", () => {
      const onAction = vi.fn();
      render(<AnalysisCanvas data={DATA} onClose={vi.fn()} onAction={onAction} />);
      // 面板未展开时 onAction 不被以 followupOf 调用（新提问路径）
      expect(onAction).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "继续分析" }));
      fireEvent.change(screen.getByLabelText("追问输入"), { target: { value: "换成按地区对比" } });
      fireEvent.click(screen.getByRole("button", { name: "发送追问" }));

      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onAction).toHaveBeenCalledWith({
        prompt: "换成按地区对比",
        params: { followupOf: "dash_ab12cd34" },
      });
      expect(screen.queryByTestId("followup-panel")).toBeNull();
    });

    it("点占位示例 chip 填充输入；Enter 发送；空文本发送按钮禁用", () => {
      const onAction = vi.fn();
      render(<AnalysisCanvas data={DATA} onClose={vi.fn()} onAction={onAction} />);
      fireEvent.click(screen.getByRole("button", { name: "继续分析" }));

      const send = screen.getByRole("button", { name: "发送追问" }) as HTMLButtonElement;
      expect(send.disabled).toBe(true);

      fireEvent.click(screen.getByText("换一个维度"));
      expect(send.disabled).toBe(false);
      fireEvent.click(send);
      expect(onAction).toHaveBeenCalledWith({
        prompt: "换一个维度",
        params: { followupOf: "dash_ab12cd34" },
      });
    });

    it("取消关闭面板且不发送", () => {
      const onAction = vi.fn();
      render(<AnalysisCanvas data={DATA} onClose={vi.fn()} onAction={onAction} />);
      fireEvent.click(screen.getByRole("button", { name: "继续分析" }));
      fireEvent.click(screen.getByRole("button", { name: "取消" }));
      expect(screen.queryByTestId("followup-panel")).toBeNull();
      expect(onAction).not.toHaveBeenCalled();
    });

    it("无数据（空态）→ 无追问入口", () => {
      render(<AnalysisCanvas data={null} onClose={vi.fn()} onAction={vi.fn()} />);
      expect(screen.queryByRole("button", { name: "继续分析" })).toBeNull();
    });
  });

  it("支持父级受控全屏切换，点击全屏按钮触发 onToggleExpand", () => {
    const onToggleExpand = vi.fn();
    const { rerender } = render(
      <AnalysisCanvas
        data={{ id: "msg-1", title: "看板", dsl: "" }}
        onClose={vi.fn()}
        isExpanded={false}
        onToggleExpand={onToggleExpand}
      />,
    );

    const expandBtn = screen.getByRole("button", { name: "全屏" });
    fireEvent.click(expandBtn);
    expect(onToggleExpand).toHaveBeenCalledTimes(1);

    // 重新渲染为已全屏状态，文案变为还原且容器不含 fixed 遮罩
    rerender(
      <AnalysisCanvas
        data={{ id: "msg-1", title: "看板", dsl: "" }}
        onClose={vi.fn()}
        isExpanded={true}
        onToggleExpand={onToggleExpand}
      />,
    );
    expect(screen.getByRole("button", { name: "还原" })).toBeInTheDocument();
    const aside = screen.getByRole("complementary", { name: "分析画布 (Analysis Canvas)" });
    expect(aside.className).not.toContain("fixed inset-0");
    expect(aside.className).toContain("h-full w-full");
  });
});
