// @vitest-environment jsdom
// video_timeline 对话面渲染卡（T5 走查「只有 JSON」修复）：
// result 解析 → 轨道可视化；解析失败回落折叠；call 态 → 读取中。
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { TimelineToolCard } from "./TimelineToolCard";

const TIMELINE_JSON = JSON.stringify({
  duration: 12,
  tracks: [
    { clips: [{ id: "c1", start: 0, end: 6, label: "场景一：开场", lane: 1 }] },
    { clips: [{ id: "c2", start: 6, end: 12, label: "场景二：收束", lane: 2 }] },
  ],
});

afterEach(cleanup);

describe("TimelineToolCard（video_timeline 对话面渲染）", () => {
  it("result 态：解析 timeline JSON → 轨道可视化（时长/clip 数/lane 行）", () => {
    render(
      <TimelineToolCard
        tool={{
          toolName: "video_timeline",
          state: "result",
          result: { ok: true, labels: {}, output: TIMELINE_JSON },
        }}
      />,
    );
    const card = screen.getByTestId("timeline-tool-card");
    expect(card.textContent).toContain("12s");
    expect(card.textContent).toContain("2 个 clip");
    expect(card.textContent).toContain("lane 1");
    expect(card.textContent).toContain("lane 2");
    // clip 标签在悬停 tooltip 内（HoverTooltip 内部实现），不断言静态 DOM 文本
  });

  it("语义标签传入 parseTimeline（labels 透传，悬停内容由其决定）", () => {
    const labels = { c1: "开场钩子" };
    render(
      <TimelineToolCard
        tool={{
          toolName: "video_timeline",
          state: "result",
          result: { ok: true, labels, output: TIMELINE_JSON },
        }}
      />,
    );
    // 渲染不抛错即通过（labels 透传给 parseTimeline，悬停文案由其重写）
    expect(screen.getByTestId("timeline-tool-card")).toBeTruthy();
  });

  it("解析失败 → 原始输出折叠透传（不吞不编）", () => {
    render(
      <TimelineToolCard
        tool={{ toolName: "video_timeline", state: "result", result: { ok: true, output: "不是 JSON" } }}
      />,
    );
    expect(screen.getByText(/时间线原始输出/)).toBeTruthy();
    expect(screen.getByText(/不是 JSON/)).toBeTruthy();
    expect(screen.queryByTestId("timeline-tool-card")).toBeNull();
  });

  it("call 态 → 读取中提示", () => {
    render(<TimelineToolCard tool={{ toolName: "video_timeline", state: "call" }} />);
    expect(screen.getByText(/正在读取时间线/)).toBeTruthy();
  });
});
