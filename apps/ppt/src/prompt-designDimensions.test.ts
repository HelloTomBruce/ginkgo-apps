import { describe, it, expect } from "vitest";
import { DESIGN_DIMENSIONS, renderDesignDimensions } from "./prompt-designDimensions";

describe("设计维度清单（P 松绑·抓手面）", () => {
  it("十个维度覆盖：风格/配色/字体/构图/边框/背景/间距/动效/配图图表/密度", () => {
    const names = DESIGN_DIMENSIONS.map((d) => d.name);
    for (const required of [
      "风格基调",
      "配色",
      "字体与字阶",
      "构图与版式",
      "卡片与边框",
      "装饰与形状",
      "背景",
      "间距与对齐",
      "动效",
      "配图与图表",
      "信息密度与节奏",
    ]) {
      expect(names).toContain(required);
    }
    expect(DESIGN_DIMENSIONS.length).toBeGreaterThanOrEqual(11);
  });

  it("每个维度都有 spec 落点与抓手（防空维度）", () => {
    for (const d of DESIGN_DIMENSIONS) {
      expect(d.specField.length).toBeGreaterThan(0);
      expect(d.handles.length).toBeGreaterThan(0);
      for (const h of d.handles) expect(h.length).toBeGreaterThan(4);
    }
  });

  it("渲染：维度名与 spec 落点都进 prompt 文本", () => {
    const text = renderDesignDimensions(); // 条目体；"设计维度清单" 标题由 prompt.ts 包装
    for (const field of ["palette", "typeScale", "grid"]) {
      expect(text).toContain(field);
    }
    expect(text).toContain("风格基调");
  });

  it("与校验分级互补：warning 面规则在清单中有对应维度（抽查）", () => {
    // P1 松绑后的 warning 面规则（notes/bullets/palette）应能在清单中找到归属维度
    const all = renderDesignDimensions();
    expect(all).toContain("notes");
    expect(all).toContain("bullets");
    expect(all).toContain("palette");
  });
});
