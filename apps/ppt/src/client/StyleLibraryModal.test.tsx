import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StyleLibraryModal } from "./StyleLibraryModal";
import { STYLE_PRESETS, STYLE_PROMPT_PREFIX } from "./styleLibrary";

/** 按 body.action 路由的网关 stub（POST /api/apps/ppt/action） */
function stubActionGateway(routes: Record<string, unknown>) {
  const calls: Array<{ action: string; payload: unknown }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? "{}") as { action: string; payload?: unknown };
      calls.push({ action: body.action, payload: body.payload });
      return {
        ok: true,
        json: async () => routes[body.action] ?? {},
      };
    }),
  );
  return calls;
}

describe("StyleLibraryModal 左侧栏风格模板预览与带入", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("关闭态不渲染；打开态展示分类筛选、12 套真实预览卡及一键带入输入框", async () => {
    const onSelectPrompt = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <StyleLibraryModal open={false} onClose={onClose} onSelectPrompt={onSelectPrompt} />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(<StyleLibraryModal open={true} onClose={onClose} onSelectPrompt={onSelectPrompt} />);
    expect(screen.getByRole("dialog", { name: "幻灯片风格模板库" })).toBeTruthy();
    expect(screen.getByText(/12 套/)).toBeTruthy();

    // 分类筛选：切换到「科技发布」，仅保留该分类风格
    fireEvent.click(screen.getByRole("button", { name: "科技发布" }));
    expect(screen.getByText("发布会黑金（舞台大字冲击）")).toBeTruthy();
    expect(screen.queryByText("瑞士国际主义（红黑栅格）")).toBeNull();

    // 关键词检索
    const searchInput = screen.getByLabelText("筛选风格");
    fireEvent.change(searchInput, { target: { value: "黑金" } });
    expect(screen.getByText("发布会黑金（舞台大字冲击）")).toBeTruthy();
    expect(screen.queryByText("Bento 科技卡片（模块化产品）")).toBeNull();

    // 点击卡片中的「应用风格」→ 追加带入 promptSnippet（携带 replacePrefix）并自动收起弹窗
    fireEvent.click(screen.getByRole("button", { name: "应用风格" }));
    const keynote = STYLE_PRESETS.find((s) => s.key === "keynote-obsidian")!;
    expect(onSelectPrompt).toHaveBeenCalledWith(keynote.promptSnippet, {
      append: true,
      replacePrefix: STYLE_PROMPT_PREFIX,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("支持复制风格提示词、查看详情并按 Escape 关闭", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const onClose = vi.fn();
    const onSelectPrompt = vi.fn();

    render(<StyleLibraryModal open={true} onClose={onClose} onSelectPrompt={onSelectPrompt} />);

    // 复制第一张卡片的提示词
    const copyBtns = screen.getAllByRole("button", { name: "复制" });
    fireEvent.click(copyBtns[0]!);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(STYLE_PRESETS[0]!.promptSnippet);
    });

    // 打开详情弹窗，可点击「应用此风格到输入框」
    fireEvent.click(screen.getByLabelText(`预览风格 ${STYLE_PRESETS[0]!.label}`));
    expect(await screen.findByText(/风格提示词（可直接粘贴至输入框）/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "应用此风格到输入框" }));
    expect(onSelectPrompt).toHaveBeenCalledWith(STYLE_PRESETS[0]!.promptSnippet, {
      append: true,
      replacePrefix: STYLE_PROMPT_PREFIX,
    });

    // Escape 关闭弹层
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("T5 我的模板：列表渲染、带入规范消息、删除与抽取保存链路", async () => {
    const onSelectPrompt = vi.fn();
    const onClose = vi.fn();
    const calls = stubActionGateway({
      "brand-style-list": { styles: [] },
      "deck-template-list": {
        templates: [{ id: "tpl_a", name: "季度经营汇报版式", category: "商务汇报", layouts: [{}, {}, {}] }],
      },
      deck_status: {
        decks: [
          { deckId: "q1", spec: { path: "decks/q1.spec.json" } },
          { deckId: "z9", spec: null },
        ],
      },
    });

    render(<StyleLibraryModal open={true} onClose={onClose} onSelectPrompt={onSelectPrompt} />);

    // 我的模板分区渲染（savedLoaded 门控，等待网关返回）
    expect(await screen.findByTestId("my-templates-section")).toBeTruthy();
    expect(screen.getByText("季度经营汇报版式")).toBeTruthy();
    // 新结构：category 为独立 chip、版式数独立 span
    expect(screen.getByText(/3 版式/)).toBeTruthy();

    // 带入 → 规范消息（prompt 版式库规则按名定位）
    fireEvent.click(screen.getByRole("button", { name: "季度经营汇报版式" }));
    expect(onSelectPrompt).toHaveBeenCalledWith(expect.stringContaining("【版式模板：季度经营汇报版式】"));
    expect(onClose).toHaveBeenCalled();

    // 删除 → delete 动作
    fireEvent.click(screen.getByRole("button", { name: "删除模板 季度经营汇报版式" }));
    await waitFor(() => {
      expect(calls.some((c) => c.action === "deck-template-delete")).toBe(true);
    });

    // 抽取保存：deck 选择器（基座 Select combobox）仅含已落盘 spec 的 deck
    //（z9 spec:null 被滤除）+ 命名必填
    fireEvent.click(screen.getByLabelText("模板来源 deck")); // 展开下拉面板
    const deckOptions = screen.getAllByRole("option").map((o) => o.textContent);
    expect(deckOptions).toEqual(["q1"]);
    fireEvent.click(screen.getAllByRole("option")[0]); // 选中 q1
    const saveBtn = screen.getByRole("button", { name: "从 deck 抽取保存" }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true); // 模板名未填 → 禁用

    fireEvent.change(screen.getByLabelText("模板名"), { target: { value: "新模板" } });
    // 分类选择（基座 Select）：展开 → 选「科技发布」
    fireEvent.click(screen.getByLabelText("模板分类"));
    fireEvent.click(
      screen.getAllByRole("option").find((o) => o.textContent === "科技发布") as HTMLElement,
    );
    expect((screen.getByRole("button", { name: "从 deck 抽取保存" }) as HTMLButtonElement).disabled).toBe(
      false,
    );

    fireEvent.click(screen.getByRole("button", { name: "从 deck 抽取保存" }));
    await waitFor(() => {
      const save = calls.find((c) => c.action === "deck-template-save");
      expect(save?.payload).toEqual({ deckId: "q1", name: "新模板", category: "科技发布" });
    });
  });

  it("T5 网关不可达 → 我的模板分区降级为空（不阻塞主目录）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("gateway down");
      }),
    );
    const onSelectPrompt = vi.fn();
    render(<StyleLibraryModal open={true} onClose={vi.fn()} onSelectPrompt={onSelectPrompt} />);
    await waitFor(() => {
      // 分区渲染但无条目（降级语义）
      expect(screen.getByTestId("my-templates-section")).toBeTruthy();
    });
    expect(screen.queryByText(/季度经营汇报版式/)).toBeNull();
  });
});
