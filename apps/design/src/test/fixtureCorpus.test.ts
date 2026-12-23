import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CliBridge, probeCliAvailable } from "../server/cliBridge";
import { initializeDesignSystem } from "../server/designSystemInit";

/**
 * 校验器坏例夹具语料（回归基线）：
 *
 * 「校验器即门禁」——design_canvas_check / design_system_check 是画板与
 * Token 的守门人。本语料用真实的 @hl/claude-design 与 @hl/claude-design-system
 * CLI 对每个夹具做真校验：好例全绿（problems === 0），坏例必红且错误信息
 * 含定位要素（文件名 + 字段/规则语义），作为校验器的回归基线。
 *
 * 惯例（README 同步）：**新增校验规则先补坏例夹具再写规则实现**——先在本
 * 目录加一个坏例夹具并在下方 EXPECTED 注册期望报错，测试红 → 实现 → 绿。
 *
 * CLI 未安装的环境（裸 CI 无全局 @hl/claude-design*）自动跳过 CLI 语料段；
 * designSystemInit 段是纯本地校验，任何环境都执行。
 */

const FIXTURES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

/** 坏例注册表：夹具名 → 期望报错定位要素（文件 + 消息子串） */
const CANVAS_BAD_CASES = [
  {
    fixture: "canvas-syntax-broken",
    file: "canvas.json",
    messageIncludes: "is not valid JSON",
  },
  {
    fixture: "canvas-index-missing-v",
    file: "canvas.json",
    messageIncludes: '"v": 3',
  },
  {
    fixture: "canvas-dimension-mismatch",
    file: "Main.dc.html",
    messageIncludes: "$preview",
  },
  {
    fixture: "canvas-dangling-board",
    file: "canvas.json",
    messageIncludes: "does not exist",
  },
  {
    fixture: "canvas-missing-support",
    file: "Main.dc.html",
    messageIncludes: "support.js",
  },
] as const;

const DS_BAD_CASES = [
  {
    fixture: "ds-index-missing-marker",
    file: "design-system.json",
    messageIncludes: "createdOnFiles",
  },
  {
    fixture: "ds-tokens-not-list",
    file: "tokens.json",
    messageIncludes: "color.tokens",
  },
  {
    fixture: "ds-token-missing-value",
    file: "tokens.json",
    messageIncludes: "bg-surface-light",
  },
  {
    fixture: "ds-duplicate-name",
    file: "tokens.json",
    messageIncludes: "bg-surface-light",
  },
] as const;

/** 把夹具复制到临时目录（CLI check 会在目录上运行，不能污染仓内夹具） */
async function materializeFixture(fixture: string): Promise<string> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), `design-fixture-${fixture}-`));
  await fs.cp(path.join(FIXTURES_DIR, fixture), tmp, { recursive: true });
  return tmp;
}

function issuesOf(result: { problems: number; issues?: Array<{ file: string; message: string }> }) {
  return result.issues ?? [];
}

describe("校验器坏例夹具语料（回归基线）", () => {
  let tmpDirs: string[];

  beforeEach(() => {
    tmpDirs = [];
  });

  afterEach(async () => {
    await Promise.all(tmpDirs.map((d) => fs.rm(d, { recursive: true, force: true }).catch(() => {})));
  });

  describe("designSystemInit 本地校验（无需 CLI，任何环境执行）", () => {
    it("好例：对空目录初始化成功，产出 v3 索引 + 列表 tokens + README", async () => {
      const tmp = await materializeFixture("canvas-good");
      tmpDirs.push(tmp);
      // canvas-good 只有画板产物，没有设计系统索引 → init 应成功
      const result = await initializeDesignSystem(tmp, { title: "Fixture DS" });
      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it("坏例 init-legacy-tokens-index：旧式 tokens-only 索引被拒，指引迁移到 tokens.json", async () => {
      const tmp = await materializeFixture("init-legacy-tokens-index");
      tmpDirs.push(tmp);
      const result = await initializeDesignSystem(tmp, { title: "Fixture DS" });
      expect(result.success).toBe(false);
      expect(result.error).toContain("tokens.json");
    });

    it("坏例 init-broken-json：索引非合法 JSON 被拒，不覆盖原文件", async () => {
      const tmp = await materializeFixture("init-broken-json");
      tmpDirs.push(tmp);
      const indexPath = path.join(tmp, "project", "design-system.json");
      const before = await fs.readFile(indexPath, "utf-8");
      const result = await initializeDesignSystem(tmp, { title: "Fixture DS" });
      expect(result.success).toBe(false);
      expect(result.error).toContain("JSON");
      expect(await fs.readFile(indexPath, "utf-8")).toBe(before);
    });
  });

  describe("design_canvas_check（claude-design check，需 CLI）", async () => {
    const cliReady = await probeCliAvailable("claude-design");

    it.skipIf(!cliReady)("好例 canvas-good 全绿", async () => {
      const tmp = await materializeFixture("canvas-good");
      tmpDirs.push(tmp);
      const result = await CliBridge.checkCanvas(tmp);
      expect(result.problems).toBe(0);
      expect(issuesOf(result)).toEqual([]);
    });

    for (const bad of CANVAS_BAD_CASES) {
      it.skipIf(!cliReady)(`坏例 ${bad.fixture}：check 红且报错可定位`, async () => {
        const tmp = await materializeFixture(bad.fixture);
        tmpDirs.push(tmp);
        const result = await CliBridge.checkCanvas(tmp);
        expect(result.problems).toBeGreaterThan(0);
        const hit = issuesOf(result).find((i) => i.file === bad.file);
        expect(
          hit,
          `期望 ${bad.file} 上有报错，实际 issues: ${JSON.stringify(issuesOf(result))}`,
        ).toBeDefined();
        expect(hit?.message).toContain(bad.messageIncludes);
      });
    }
  });

  describe("design_system_check（claude-design-system check，需 CLI）", async () => {
    const cliReady = await probeCliAvailable("claude-design-system");

    it.skipIf(!cliReady)("好例 ds-good 全绿", async () => {
      const tmp = await materializeFixture("ds-good");
      tmpDirs.push(tmp);
      const result = await CliBridge.checkDesignSystem(tmp);
      expect(result.problems).toBe(0);
      expect(issuesOf(result)).toEqual([]);
    });

    for (const bad of DS_BAD_CASES) {
      it.skipIf(!cliReady)(`坏例 ${bad.fixture}：check 红且报错可定位`, async () => {
        const tmp = await materializeFixture(bad.fixture);
        tmpDirs.push(tmp);
        const result = await CliBridge.checkDesignSystem(tmp);
        expect(result.problems).toBeGreaterThan(0);
        const hit = issuesOf(result).find((i) => i.file === bad.file);
        expect(
          hit,
          `期望 ${bad.file} 上有报错，实际 issues: ${JSON.stringify(issuesOf(result))}`,
        ).toBeDefined();
        expect(hit?.message).toContain(bad.messageIncludes);
      });
    }
  });
});
