// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getReplayStats,
  recordReplayRetry,
  recordReplayRepaired,
  recordReplayExhausted,
} from "./queryReplayStats";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "replay-stats-"));
}

describe("queryReplayStats 旁路计数（不记录查询内容）", () => {
  it("三类计数独立累加", async () => {
    const dir = makeTmpDir();
    await recordReplayRetry(dir);
    await recordReplayRetry(dir);
    await recordReplayRepaired(dir);
    await recordReplayExhausted(dir);
    const stats = await getReplayStats(dir);
    expect(stats).toMatchObject({ retries: 2, repaired: 1, exhausted: 1 });
    expect(stats.updatedAt).toBeGreaterThan(0);
  });

  it("无文件 → 全零空表（200 语义）", async () => {
    expect(await getReplayStats(makeTmpDir())).toEqual({ retries: 0, repaired: 0, exhausted: 0 });
  });

  it("损坏文件 → 读静默降级为空表；再计数可恢复", async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "query-replay-stats.json"), "not json", "utf-8");
    expect(await getReplayStats(dir)).toEqual({ retries: 0, repaired: 0, exhausted: 0 });
    await recordReplayRepaired(dir);
    expect((await getReplayStats(dir)).repaired).toBe(1);
  });

  it("字段形态异常（非数值）→ 按零处理不抛出", async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "query-replay-stats.json"),
      JSON.stringify({ retries: "many", repaired: null }),
      "utf-8",
    );
    expect(await getReplayStats(dir)).toEqual({ retries: 0, repaired: 0, exhausted: 0 });
  });
});
