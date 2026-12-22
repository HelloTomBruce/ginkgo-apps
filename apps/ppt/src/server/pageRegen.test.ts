// @vitest-environment node
// 页级重生成不变性守卫（T4）：声明/校验/取消 + 违反即红负例。
//
// 负例实验记录（AC3）：「其余页 diff 为零，违反即红」的失败路径——
// 1. 改动非目标页 → verify ok:false，violations 精确指向被改页，锁保留
// 2. 增删页（页数漂移）→ 全体非目标页违规（结构破坏）
// 3. 未声明 start 直接 verify → 抛错（无锁）
// 4. 锁文件损坏 → readPageRegenLock 降级 null（守卫未激活，不阻塞常规流）
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { cancelPageRegen, readPageRegenLock, startPageRegen, verifyPageRegen } from "./pageRegen";

const SPEC = {
  deckId: "q1",
  pages: [
    { layout: "cover", title: "第一页", notes: "n1" },
    { layout: "bullets", title: "第二页", notes: "n2" },
    { layout: "bullets", title: "第三页", notes: "n3" },
  ],
};

async function makeWorkspace(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ginkgo-ppt-regen-"));
  await fs.mkdir(path.join(dir, "decks"), { recursive: true });
  await fs.writeFile(path.join(dir, "decks", "q1.spec.json"), JSON.stringify(SPEC), "utf-8");
  return dir;
}

describe("pageRegen 页级重生成守卫（沙箱会话域）", () => {
  let workspaceDir: string;
  beforeEach(async () => {
    workspaceDir = await makeWorkspace();
  });

  it("start 落锁：快照仅含非目标页（目标页不在 expect），越界/非法参数抛错", async () => {
    const lock = await startPageRegen(workspaceDir, "q1", 2);
    expect(lock.page).toBe(2);
    expect(lock.total).toBe(3);
    expect(Object.keys(lock.expect).sort()).toEqual(["1", "3"]); // 非目标页 1、3
    expect(lock.expect["2"]).toBeUndefined();

    await expect(startPageRegen(workspaceDir, "q1", 0)).rejects.toThrow(/正整数/);
    await expect(startPageRegen(workspaceDir, "q1", 4)).rejects.toThrow(/超出范围/);
    await expect(startPageRegen(workspaceDir, "../x", 1)).rejects.toThrow(/deckId 非法/);
    await expect(startPageRegen(workspaceDir, "no-such", 1)).rejects.toThrow(/no such file/i);
  });

  it("verify 通过：非目标页未动 → ok 且消费锁；再验 → 无锁抛错", async () => {
    await startPageRegen(workspaceDir, "q1", 2);
    const result = await verifyPageRegen(workspaceDir, "q1");
    expect(result).toEqual({ ok: true, page: 2, total: 3 });
    expect(await readPageRegenLock(workspaceDir, "q1")).toBeNull(); // 已消费
    await expect(verifyPageRegen(workspaceDir, "q1")).rejects.toThrow(/无进行中的页级重生成/);
  });

  it("负例①：改动第 1 页（非目标）→ 违反即红，violations=[1]，锁保留可重验", async () => {
    await startPageRegen(workspaceDir, "q1", 2);
    const mutated = structuredClone(SPEC);
    mutated.pages[0].title = "被顺手改掉的第一页";
    await fs.writeFile(path.join(workspaceDir, "decks", "q1.spec.json"), JSON.stringify(mutated), "utf-8");
    const result = await verifyPageRegen(workspaceDir, "q1");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.violations).toEqual([1]); // 精确指向被改页（目标页 2 改了不算违规）
      expect(result.detail).toContain("仅允许改第 2 页");
    }
    // 修复后重验 → 通过并消费锁
    await fs.writeFile(path.join(workspaceDir, "decks", "q1.spec.json"), JSON.stringify(SPEC), "utf-8");
    expect(await verifyPageRegen(workspaceDir, "q1")).toEqual({ ok: true, page: 2, total: 3 });
  });

  it("负例②：目标页改动本身合规（不在 expect 快照内）", async () => {
    await startPageRegen(workspaceDir, "q1", 2);
    const mutated = structuredClone(SPEC);
    mutated.pages[1].title = "重做后的第二页";
    await fs.writeFile(path.join(workspaceDir, "decks", "q1.spec.json"), JSON.stringify(mutated), "utf-8");
    expect(await verifyPageRegen(workspaceDir, "q1")).toEqual({ ok: true, page: 2, total: 3 });
  });

  it("负例③：页数漂移（增页）→ 全体非目标页违规，detail 说明结构破坏", async () => {
    await startPageRegen(workspaceDir, "q1", 2);
    const mutated = structuredClone(SPEC);
    mutated.pages.push({ layout: "bullets", title: "多出来的一页", notes: "nx" });
    await fs.writeFile(path.join(workspaceDir, "decks", "q1.spec.json"), JSON.stringify(mutated), "utf-8");
    const result = await verifyPageRegen(workspaceDir, "q1");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.violations).toEqual([1, 3]);
      expect(result.detail).toContain("页数漂移");
    }
    await cancelPageRegen(workspaceDir, "q1"); // 收尾解锁
  });

  it("cancel 幂等：有锁删锁，无锁也成功；损坏锁文件宽容降级 null", async () => {
    await startPageRegen(workspaceDir, "q1", 1);
    await cancelPageRegen(workspaceDir, "q1");
    expect(await readPageRegenLock(workspaceDir, "q1")).toBeNull();
    await expect(cancelPageRegen(workspaceDir, "q1")).resolves.toBeUndefined();

    await fs.writeFile(path.join(workspaceDir, "decks", "q1.regen-lock.json"), "garbage", "utf-8");
    expect(await readPageRegenLock(workspaceDir, "q1")).toBeNull();
    await expect(verifyPageRegen(workspaceDir, "q1")).rejects.toThrow(/无进行中的页级重生成/);
  });
});
