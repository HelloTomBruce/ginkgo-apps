// @vitest-environment node
// 渲染成本预告与偏差遥测（T4）单元测试：预告数学 / 人类可读文案 / 偏差分类
// / jobId 去重 / 目录注入（不触真实盘面）。
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  estimateRenderCost,
  recordRenderPrediction,
  recordRenderOutcome,
  getRenderEstimateStats,
  DEFAULT_FPS,
  SECONDS_PER_FRAME_MIN,
  SECONDS_PER_FRAME_MAX,
} from "./renderEstimate";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "render-estimate-"));
}

describe("estimateRenderCost（预告数学）", () => {
  it("10s @ 30fps = 300 帧；区间 = 帧数 × 每帧基准 [0.8, 2.5]", () => {
    const e = estimateRenderCost(10);
    expect(e.frames).toBe(300);
    expect(e.fps).toBe(DEFAULT_FPS);
    expect(e.minSec).toBe(300 * SECONDS_PER_FRAME_MIN);
    expect(e.maxSec).toBe(300 * SECONDS_PER_FRAME_MAX);
  });

  it("人类可读：≥60s 显示分钟、<60s 显示秒", () => {
    const long = estimateRenderCost(600); // 18000 帧 → 14400~45000s → 分钟
    expect(long.human).toMatch(/分钟/);
    const short = estimateRenderCost(0.5); // 15 帧 → 12~38s → 秒
    expect(short.human).toMatch(/秒/);
    expect(short.frames).toBe(15);
  });

  it("非整数时长向上取整帧数（0.01s → 1 帧保底；0.1s → ceil(3)=3）", () => {
    expect(estimateRenderCost(0.01).frames).toBe(1); // max(1, ceil(0.3)) 保底
    expect(estimateRenderCost(0.1).frames).toBe(3); // ceil(0.1×30)=3，逐帧 seek 不跳帧
  });

  it("异常输入（负数/NaN）→ 按 0 处理仍给 1 帧保底", () => {
    expect(estimateRenderCost(-5).frames).toBe(1);
    expect(estimateRenderCost(Number.NaN).frames).toBe(1);
  });

  it("显式 fps 覆盖（60fps 工程帧数翻倍）", () => {
    expect(estimateRenderCost(10, 60).frames).toBe(600);
  });
});

describe("偏差遥测（recordRender* 分类 + jobId 去重）", () => {
  let dir: string;
  beforeEach(() => {
    dir = makeTmpDir();
  });

  it("predictions 计数独立累加", async () => {
    await recordRenderPrediction("job_a", dir);
    await recordRenderPrediction("job_b", dir);
    const stats = await getRenderEstimateStats(dir);
    expect(stats.predictions).toBe(2);
    expect(stats.faster).toBe(0);
  });

  it("实际落在区间内 → withinRange", async () => {
    await recordRenderOutcome("job_1", 50, 100, 40, dir);
    const stats = await getRenderEstimateStats(dir);
    expect(stats.withinRange).toBe(1);
    expect(stats.lastRatio).toBe(0.5);
  });

  it("快于下限 → faster（预告偏乐观的反面：机器快）", async () => {
    await recordRenderOutcome("job_2", 30, 100, 40, dir);
    expect((await getRenderEstimateStats(dir)).faster).toBe(1);
  });

  it("超上限 → slower（标定偏乐观，需校准）", async () => {
    await recordRenderOutcome("job_3", 120, 100, 40, dir);
    expect((await getRenderEstimateStats(dir)).slower).toBe(1);
    expect((await getRenderEstimateStats(dir)).lastRatio).toBe(1.2);
  });

  it("jobId 去重：同一作业只记一次 outcome", async () => {
    await recordRenderOutcome("job_dup", 50, 100, 40, dir);
    await recordRenderOutcome("job_dup", 50, 100, 40, dir);
    const stats = await getRenderEstimateStats(dir);
    expect(stats.withinRange).toBe(1);
  });

  it("无预告（predictedMaxSec undefined）→ 按下限推导分类仍工作", async () => {
    await recordRenderOutcome("job_4", 30, undefined, 40, dir);
    expect((await getRenderEstimateStats(dir)).faster).toBe(1);
  });

  it("异常 actualSec（0/负/NaN）→ 不记录", async () => {
    await recordRenderOutcome("job_x", 0, 100, 40, dir);
    await recordRenderOutcome("job_y", -5, 100, 40, dir);
    await recordRenderOutcome("job_z", Number.NaN, 100, 40, dir);
    const stats = await getRenderEstimateStats(dir);
    expect(stats.faster + stats.withinRange + stats.slower).toBe(0);
  });
});
