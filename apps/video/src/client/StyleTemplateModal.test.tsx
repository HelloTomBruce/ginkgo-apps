// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { StyleTemplateModal } from "./StyleTemplateModal";
import { STYLE_TEMPLATES } from "../styleTemplates";

const PROPS = {
  open: true,
  onClose: vi.fn(),
  onSelectPrompt: vi.fn(),
};

// PlainDialog 会将弹层内容 portal 到 body：断言一律走 screen / baseElement
// （render 的 container 不含 portal 内容）。每用例 cleanup 防 DOM 累积。
afterEach(cleanup);

describe("StyleTemplateModal（sidebarQuickActions 弹层，T2）", () => {
  it("closed → dialog 角色不在（PlainDialog 契约，ppt 同款断言）；open → dialog + 全模板卡", () => {
    const { rerender } = render(<StyleTemplateModal {...PROPS} open={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(<StyleTemplateModal {...PROPS} open={true} />);
    expect(screen.getByRole("dialog", { name: "视频风格模板库" })).toBeTruthy();
    for (const t of STYLE_TEMPLATES) {
      expect(screen.getByTestId(`style-template-${t.key}`)).toBeTruthy();
      expect(screen.getByText(t.name)).toBeTruthy();
    }
    expect(screen.getByText(/视频风格模板库/)).toBeTruthy();
  });

  it("点模板卡 → onSelectPrompt 收到规范消息（含模板名，服务端可匹配）+ 关闭弹层", () => {
    const onClose = vi.fn();
    render(<StyleTemplateModal {...PROPS} onClose={onClose} />);
    fireEvent.click(screen.getByTestId(`style-template-${STYLE_TEMPLATES[0].key}`));

    expect(PROPS.onSelectPrompt).toHaveBeenCalledTimes(1);
    const msg = vi.mocked(PROPS.onSelectPrompt).mock.calls[0][0] as string;
    expect(msg).toContain(`「${STYLE_TEMPLATES[0].name}」`);
    expect(msg).toContain("以该模板为基线");
    expect(onClose).toHaveBeenCalled();
  });

  it("每张卡的卡片区域自含（不依赖外部滚动容器宽度）", () => {
    const { baseElement } = render(<StyleTemplateModal {...PROPS} />);
    const cards = Array.from(baseElement.querySelectorAll('[data-testid^="style-template-"]'));
    for (const card of cards) {
      expect(card.className).toContain("min-w-0"); // grid 子项防溢出（布局防御惯例）
    }
  });

  it("grid 两列响应（md: 双列，窄容器单列回退）", () => {
    const { baseElement } = render(<StyleTemplateModal {...PROPS} />);
    const grid = baseElement.querySelector(".grid.gap-3");
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("md:grid-cols-2");
  });
});
