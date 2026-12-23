import { describe, it, expect } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DesignService } from "./designService";

/**
 * DesignService.tokenDiff 集成测试（直测域服务，不经 dispatchAction——
 * dispatchAction.test 顶层 mock 了本模块，集成行为在这里锁）。
 */
describe("DesignService.tokenDiff", () => {
  const BASELINE = {
    color: { themes: [], tokens: [{ name: "primary", value: "#2563eb", usage: "主操作色" }] },
    spacing: { tokens: [] },
    radius: { tokens: [] },
  };

  async function makeSandbox(tokens: unknown, boardHtml?: string): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "design-service-tokendiff-"));
    await fs.mkdir(path.join(dir, "project"), { recursive: true });
    if (tokens !== null) {
      await fs.writeFile(path.join(dir, "project", "tokens.json"), JSON.stringify(tokens));
    }
    if (boardHtml) {
      await fs.writeFile(path.join(dir, "project", "Main.dc.html"), boardHtml);
    }
    return dir;
  }

  it("产出四类 diff 与 changelog，画板引用进影响面", async () => {
    const dir = await makeSandbox(
      {
        color: { themes: [], tokens: [{ name: "primary", value: "#1d4ed8", usage: "主操作色" }] },
        spacing: { tokens: [] },
        radius: { tokens: [] },
      },
      '<div style="color: var(--primary)">uses primary</div>',
    );
    const result = await DesignService.tokenDiff(dir, BASELINE);
    expect(result.diff.valueChanged).toEqual([
      { category: "color", name: "primary", from: "#2563eb", to: "#1d4ed8" },
    ]);
    expect(result.changelog).toContain("#2563eb` → `#1d4ed8");
    expect(result.changelog).toContain("project/Main.dc.html");
  });

  it("纯新增（无变更名）时跳过画板扫描，影响面为安全采用提示", async () => {
    const dir = await makeSandbox({
      color: {
        themes: [],
        tokens: [
          { name: "primary", value: "#2563eb", usage: "主操作色" },
          { name: "accent", value: "#10b981" },
        ],
      },
      spacing: { tokens: [] },
      radius: { tokens: [] },
    });
    const result = await DesignService.tokenDiff(dir, BASELINE);
    expect(result.diff.added.map((a) => a.name)).toEqual(["accent"]);
    expect(result.changelog).toContain("仅新增 token，可安全采用");
  });

  it("当前 tokens.json 不可解析时抛错", async () => {
    const dir = await makeSandbox(null);
    await expect(DesignService.tokenDiff(dir, BASELINE)).rejects.toThrow("tokens.json");
  });
});
