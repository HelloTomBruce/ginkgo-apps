// @vitest-environment jsdom
// 成片 Tab：失败归因卡渲染（T5）。fetch mock 按 payload 分支（attribution /
// null 透传 / stale / none 四态）。
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { RendersPanel } from "./RendersPanel";
import type { RenderItem } from "../workspaceTypes";

const RENDERS: RenderItem[] = [
  {
    id: "r1",
    name: "成片-v1.mp4",
    path: "renders/成片-v1.mp4",
    sizeBytes: 1024 * 1024,
    updatedAt: 1797831900000,
  },
];

afterEach(cleanup);

function stubAction(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 })),
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("RendersPanel 失败归因卡（T5）", () => {
  it("attribution → 归因卡（类别徽标 + 建议动作 + 涉及文件 + 原始错误折叠）", async () => {
    stubAction({
      ok: true,
      jobId: "render_x",
      error: "ENOENT: no such file, open 'assets/img/cover.png'",
      endedAt: 1797831946486,
      stale: false,
      attribution: {
        category: "asset-missing",
        label: "素材路径失效",
        advice: "确认素材已上传且路径相对 assets/（路径不带前导 /）",
        affectedFiles: ["assets/img/cover.png"],
      },
    });
    render(<RendersPanel renders={RENDERS} appId="video" sessionId="s1" />);

    const card = await screen.findByTestId("render-failure-card");
    expect(card.textContent).toContain("最近一次渲染失败");
    expect(card.textContent).toContain("素材路径失效");
    expect(card.textContent).toContain("确认素材已上传");
    expect(card.textContent).toContain("assets/img/cover.png");
    expect(card.textContent).toContain("原始错误");
  });

  it("attribution null（信号取消/未命中）→ 透传原始错误文本，不编造归因", async () => {
    stubAction({
      ok: true,
      jobId: "render_y",
      error: "render 被信号 SIGKILL 终止",
      endedAt: 1797831946486,
      stale: false,
      attribution: null,
    });
    render(<RendersPanel renders={RENDERS} appId="video" sessionId="s1" />);

    const card = await screen.findByTestId("render-failure-card");
    expect(card.textContent).toContain("render 被信号 SIGKILL 终止");
    expect(card.textContent).not.toContain("建议");
  });

  it("stale（失败早于最新产物）/ none → 不渲染归因卡", async () => {
    stubAction({ ok: true, jobId: "z", error: "e", endedAt: 1, stale: true, attribution: null });
    render(<RendersPanel renders={RENDERS} appId="video" sessionId="s1" />);
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByTestId("render-failure-card")).toBeNull();

    cleanup();
    stubAction({ ok: true, none: true });
    render(<RendersPanel renders={RENDERS} appId="video" sessionId="s1" />);
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByTestId("render-failure-card")).toBeNull();
  });

  it("无失败记录 → 只有产物列表（fetch 失败也静默降级）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    render(<RendersPanel renders={[]} appId="video" sessionId="s1" />);
    expect(screen.getByText(/还没有渲染产物/)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 10));
    expect(screen.queryByTestId("render-failure-card")).toBeNull();
  });
});
