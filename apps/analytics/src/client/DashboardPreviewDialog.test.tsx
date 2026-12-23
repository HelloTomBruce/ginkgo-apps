// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { DashboardPreviewDialog } from "./DashboardPreviewDialog";
import type { DashboardRecord } from "../dashboard-lib/dashboard/dashboardTypes";

/**
 * 收藏看板预览弹窗单测（analytics 自持）：行内重命名 / 活看板刷新（stale 徽标）/
 * 导出快照 / 复制 DSL / 删除二次确认 / 关闭。PlainDialog 会把面板 portal 到 body，
 * 断言一律走 screen（ppt 同款）。
 */

const DSL = 'root = Root([MetricCard("销售额", "120万")])';

function asRecord(extra: Partial<DashboardRecord> = {}): DashboardRecord {
  return {
    id: "d1",
    appId: "analytics",
    title: "渠道复盘",
    prompt: "上季渠道复盘",
    dsl: DSL,
    sourceNames: ["PostgreSQL"],
    origin: { messageId: "m1" },
    updatedAt: 1700000000000,
    createdAt: 1700000000000,
    ...extra,
  } as DashboardRecord;
}

const notify = vi.fn();
const onClose = vi.fn();
const onRename = vi.fn();
const onDelete = vi.fn();
const onRefresh = vi.fn();
const onAction = vi.fn();

function renderDialog(dashboard: DashboardRecord | null = asRecord()) {
  render(
    <DashboardPreviewDialog
      dashboard={dashboard}
      onClose={onClose}
      onRename={onRename}
      onDelete={onDelete}
      onRefresh={onRefresh}
      onAction={onAction}
      notify={notify}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("DashboardPreviewDialog 收藏看板预览弹窗", () => {
  it("无记录时不渲染弹层", () => {
    renderDialog(null);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("渲染标题/元信息/看板内容；无 queries 时刷新禁用", () => {
    renderDialog();

    expect(screen.getByRole("dialog", { name: "看板预览：渠道复盘" })).toBeInTheDocument();
    expect(screen.getByText("销售额")).toBeInTheDocument();
    expect(screen.getByText("上季渠道复盘")).toBeInTheDocument();
    const refresh = screen.getByTestId("refresh-data");
    expect(refresh).toBeDisabled();
  });

  it("刷新返回 stale 列表时显示过期徽标并 notify", async () => {
    onRefresh.mockResolvedValue({
      ok: true,
      record: asRecord({ dataUpdatedAt: 1700000100000 }),
      stale: ["chart-1", "chart-2"],
    });
    renderDialog(asRecord({ queries: [{ id: "q_1", sourceId: "pg1", kind: "sql", payload: "SELECT 1" }] }));

    fireEvent.click(screen.getByTestId("refresh-data"));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("看板数据已刷新，2 个组件保留旧值", "info");
    });
    expect(screen.getByTestId("stale-badge")).toHaveTextContent("2 个组件过期");
    expect(onRefresh).toHaveBeenCalledWith("d1");
  });

  it("行内重命名：编辑 → Enter 提交 → 成功后退出编辑态", async () => {
    onRename.mockResolvedValue(true);
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "重命名看板" }));
    const input = screen.getByRole("textbox", { name: "看板标题" });
    fireEvent.change(input, { target: { value: "新标题" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(onRename).toHaveBeenCalledWith("d1", "新标题");
    });
    await waitFor(() => {
      expect(screen.getByText("渠道复盘")).toBeInTheDocument();
    });
    expect(screen.queryByRole("textbox", { name: "看板标题" })).not.toBeInTheDocument();
  });

  it("删除走二次确认后才触发 onDelete", async () => {
    onDelete.mockResolvedValue(undefined);
    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "删除收藏" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));

    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledWith("d1");
    });
  });

  it("导出快照走下载链路；复制 DSL 走剪贴板", async () => {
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
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "导出快照" }));
    fireEvent.click(screen.getByRole("button", { name: "复制 DSL" }));

    await waitFor(() => {
      expect(notify).toHaveBeenCalledWith("已导出快照", "success");
      expect(notify).toHaveBeenCalledWith("已复制", "success");
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(DSL);
  });
});
