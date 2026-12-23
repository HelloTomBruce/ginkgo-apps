// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { recordSpecUsage, readSpecUsage } from "./specUsage";
import type { SlideSpec } from "../pptSpec";

const spec = (over: Partial<SlideSpec> = {}): SlideSpec =>
  ({
    version: 1,
    deckId: "t",
    meta: { title: "T" },
    style: "swiss",
    theme: "dark",
    pages: [
      { layout: "title", title: "T", notes: "n" },
      { layout: "bullets", title: "B", bullets: ["a"], notes: "n" },
    ],
    ...over,
  }) as SlideSpec;

let dataRoot: string;
beforeEach(() => {
  dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ppt-usage-"));
  process.env.GINKGO_DATA_DIR = dataRoot;
});
afterEach(() => {
  delete process.env.GINKGO_DATA_DIR;
  fs.rmSync(dataRoot, { recursive: true, force: true });
});

describe("specUsage 遥测（P3 / G4）", () => {
  it("计数累计：风格/主题/版式按键聚合（无内容落盘）", async () => {
    await recordSpecUsage(spec());
    await recordSpecUsage(spec({ pages: spec().pages }));
    const usage = await readSpecUsage();
    expect(usage.totals.style).toEqual({ swiss: 2 });
    expect(usage.totals.theme).toEqual({ dark: 2 });
    expect(usage.totals.layout.title).toBe(2);
    expect(usage.totals.layout.bullets).toBe(2);
    const usageFile = path.join(dataRoot, "data", "usage", "ppt-spec-usage.json");
    const raw = fs.readFileSync(usageFile, "utf-8");
    // 键计数面：不含 spec 元字段（deckId/meta/pages 等内容形态）
    expect(raw).not.toContain('"deckId"');
    expect(raw).not.toContain('"meta"');
    expect(raw).not.toContain('"pages"');
  });

  it("chart/template 键：chart 页与模板引用分别计数", async () => {
    await recordSpecUsage(
      spec({
        pages: [
          { layout: "chart", title: "C", chart: { type: "bar", labels: ["x"], values: [1] }, notes: "n" },
          { layout: "template", title: "L", template: "cover-v2", notes: "n" },
        ],
      }),
    );
    const usage = await readSpecUsage();
    expect(usage.totals.chart).toEqual({ bar: 1 });
    expect(usage.totals.template).toEqual({ "cover-v2": 1 });
  });

  it("无数据读取：零值空态（不报错）", async () => {
    const usage = await readSpecUsage();
    expect(usage.totals.style).toEqual({});
    expect(usage.updatedAt).toBe(0);
  });
});
