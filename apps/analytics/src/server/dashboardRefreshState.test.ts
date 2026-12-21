// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getRefreshStatus, getRefreshStatusMap, setRefreshStatus } from "./dashboardRefreshState";

/** 旁路状态存储单测：临时目录直驱（模块惰性解析目录，注入 dir 即可测） */
function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "refresh-state-"));
}

describe("dashboardRefreshState 旁路存储", () => {
  it("写后读：单条状态往返", async () => {
    const dir = makeTmpDir();
    await setRefreshStatus("d1", "failed", dir);
    await expect(getRefreshStatus("d1", dir)).resolves.toBe("failed");
  });

  it("同 id 覆盖写：failed → ok", async () => {
    const dir = makeTmpDir();
    await setRefreshStatus("d1", "failed", dir);
    await setRefreshStatus("d1", "ok", dir);
    await expect(getRefreshStatus("d1", dir)).resolves.toBe("ok");
  });

  it("未写过的 id → undefined（无徽标语义）", async () => {
    const dir = makeTmpDir();
    await expect(getRefreshStatus("none", dir)).resolves.toBeUndefined();
  });

  it("批量读：多 id 映射齐全", async () => {
    const dir = makeTmpDir();
    await setRefreshStatus("a", "partial", dir);
    await setRefreshStatus("b", "failed", dir);
    await expect(getRefreshStatusMap(dir)).resolves.toEqual({ a: "partial", b: "failed" });
  });

  it("目录不存在读 → 空态（不抛错）；写时自动建目录", async () => {
    const dir = path.join(makeTmpDir(), "nested", "dashboards");
    await expect(getRefreshStatusMap(dir)).resolves.toEqual({});
    await setRefreshStatus("x", "ok", dir);
    await expect(getRefreshStatus("x", dir)).resolves.toBe("ok");
  });

  it("文件损坏 → 读静默降级为空态（增强面不阻塞主链路）", async () => {
    const dir = makeTmpDir();
    await setRefreshStatus("d1", "ok", dir);
    fs.writeFileSync(path.join(dir, "refresh-state.json"), "{ not json !!!", "utf-8");
    await expect(getRefreshStatus("d1", dir)).resolves.toBeUndefined();
    await expect(getRefreshStatusMap(dir)).resolves.toEqual({});
  });

  it("损坏后写入可恢复（读降级返回空表，写重建文件）", async () => {
    const dir = makeTmpDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "refresh-state.json"), "garbage", "utf-8");
    await setRefreshStatus("d2", "partial", dir);
    await expect(getRefreshStatus("d2", dir)).resolves.toBe("partial");
  });
});
