// @vitest-environment node
import { describe, it, expect } from "vitest";
import { layoutVariety, varietyViolations, VARIETY_MIN_ENTROPY } from "./varietyMetrics";
import type { SlideSpec } from "../pptSpec";

const page = (layout: string) => ({ layout, notes: "n" });
const spec = (layouts: string[]): Pick<SlideSpec, "pages"> => ({
  pages: layouts.map((l) => ({ layout: l, title: l, notes: "n" })) as SlideSpec["pages"],
});

describe("版式分布多样性度量（P5 闭环）", () => {
  it("均匀多样 deck：熵接近 1、种类满、零违规", () => {
    const r = layoutVariety(spec(["title", "bullets", "chart", "compose", "big-number", "quote", "closing", "image"]));
    expect(r.distinct).toBe(8);
    expect(r.entropy).toBeGreaterThan(VARIETY_MIN_ENTROPY);
    expect(varietyViolations(spec(["title", "bullets", "chart", "compose", "big-number", "quote", "closing", "image"]))).toEqual([]);
  });

  it("单调 deck：全 bullets → 熵 0、maxRun=总页数、违规齐全", () => {
    const r = layoutVariety(spec(Array.from({ length: 10 }, () => "bullets")));
    expect(r.entropy).toBe(0);
    expect(r.maxRun).toBe(10);
    const v = varietyViolations(spec(Array.from({ length: 10 }, () => "bullets")));
    expect(v.length).toBe(3);
  });

  it("连页重复：3 连 run 触发 maxRun 违规（2 连不触发）", () => {
    const three = varietyViolations(spec(["title", "bullets", "bullets", "bullets", "chart", "quote"]));
    expect(three.some((v) => v.includes("最长连续"))).toBe(true);

    const two = varietyViolations(spec(["title", "bullets", "bullets", "chart", "quote", "big-number"]));
    expect(two).toEqual([]);
  });

  it("短 deck（< 6 页）豁免（片头/快速草稿场景）", () => {
    expect(varietyViolations(spec(["title", "bullets", "bullets", "title"]))).toEqual([]);
  });
});
