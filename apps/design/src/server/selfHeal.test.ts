import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { SELF_HEAL_RETRY_LIMIT, selfHealPromptSection, recordCheckOutcome, getHealStats } from "./selfHeal";
import { buildDesignPrompt } from "../prompt";
import type { AppServerContext } from "@ginkgolab/app-sdk";

describe("selfHeal 自愈上限常量与指令段", () => {
  it("上限常量显式为 3", () => {
    expect(SELF_HEAL_RETRY_LIMIT).toBe(3);
  });

  it("指令段含上限数字、停下求助与决策征询要素（prompt 单源）", () => {
    const section = selfHealPromptSection();
    expect(section).toContain("3 次");
    expect(section).toContain("停止修复循环");
    expect(section).toContain("征询");
  });

  it("build prompt 注入自愈上限段，plan prompt 不注入", () => {
    const build = buildDesignPrompt({ mode: "build", locale: "zh-CN" } as AppServerContext);
    expect(build).toContain("自愈闭环上限");
    const plan = buildDesignPrompt({ mode: "plan", locale: "zh-CN" } as AppServerContext);
    expect(plan).not.toContain("自愈闭环上限");
  });
});

describe("selfHeal 遥测计数（只记次数不记内容）", () => {
  it("无记录返回零值", () => {
    const dir = mkdtempSync(join(tmpdir(), "selfheal-zero-"));
    expect(getHealStats(dir)).toEqual({ checkCalls: 0, failedChecks: 0, healRetries: 0, overLimit: false });
  });

  it("首次 check 红 = 0 自愈重试；随后修复再验累加", () => {
    const dir = mkdtempSync(join(tmpdir(), "selfheal-seq-"));
    recordCheckOutcome(dir, 2); // 初始校验红
    expect(getHealStats(dir)).toMatchObject({
      checkCalls: 1,
      failedChecks: 1,
      healRetries: 0,
      overLimit: false,
    });
    recordCheckOutcome(dir, 1); // 修复后再验仍红
    expect(getHealStats(dir)).toMatchObject({ checkCalls: 2, healRetries: 1, overLimit: false });
    recordCheckOutcome(dir, 0); // 自愈成功：超限复位，failedChecks 保留累计红次数
    const stats = getHealStats(dir);
    expect(stats).toMatchObject({ checkCalls: 3, failedChecks: 2, healRetries: 2, overLimit: false });
  });

  it("累计红超过 3 次置位 overLimit（口径 = 累计，与 prompt 指令段一致）", () => {
    const dir = mkdtempSync(join(tmpdir(), "selfheal-limit-"));
    for (let i = 0; i < SELF_HEAL_RETRY_LIMIT; i++) recordCheckOutcome(dir, 1);
    expect(getHealStats(dir).overLimit).toBe(false);
    recordCheckOutcome(dir, 1); // 第 4 次累计红 → 超限
    expect(getHealStats(dir).overLimit).toBe(true);
  });

  it("被打断序列锁定累计口径：红红绿红不超限，再红才超限", () => {
    const dir = mkdtempSync(join(tmpdir(), "selfheal-seq-broken-"));
    recordCheckOutcome(dir, 1);
    recordCheckOutcome(dir, 1);
    recordCheckOutcome(dir, 0); // 全绿：复位超限，累计红保留
    expect(getHealStats(dir)).toMatchObject({ failedChecks: 2, overLimit: false });
    recordCheckOutcome(dir, 1); // 累计红 = 3，仍不超限（连续语义会在此误判）
    expect(getHealStats(dir).overLimit).toBe(false);
    recordCheckOutcome(dir, 1); // 累计红 = 4 → 超限
    expect(getHealStats(dir).overLimit).toBe(true);
  });

  it("不同工作区计数隔离", () => {
    const a = mkdtempSync(join(tmpdir(), "selfheal-a-"));
    const b = mkdtempSync(join(tmpdir(), "selfheal-b-"));
    recordCheckOutcome(a, 1);
    recordCheckOutcome(a, 1);
    expect(getHealStats(a).checkCalls).toBe(2);
    expect(getHealStats(b).checkCalls).toBe(0);
  });
});
