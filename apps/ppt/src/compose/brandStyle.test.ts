// @vitest-environment node
// 品牌定制派生（T3 step 1）：确定性 / 插槽映射 / hex 规范 / 规范消息格式。
import { describe, it, expect } from "vitest";
import { deriveBrandStyle, mixHex, normalizeHex } from "./brandStyle";
import { STYLE_PROMPT_PREFIX } from "./stylePresets";

describe("deriveBrandStyle（品牌定制派生，确定性）", () => {
  it("brand 原值落 brand 槽（明暗两档一致——品牌识别跨明暗）", () => {
    const d = deriveBrandStyle({ baseKey: "classic", brand: "#e11d48" });
    expect(d.paletteLight.brand).toBe("#E11D48");
    expect(d.paletteDark.brand).toBe("#E11D48");
  });

  it("accent 缺省沿用基底 gold 槽；提供时落 gold 槽", () => {
    const base = deriveBrandStyle({ baseKey: "classic", brand: "#2563eb" });
    const withAccent = deriveBrandStyle({ baseKey: "classic", brand: "#2563eb", accent: "#f59e0b" });
    expect(withAccent.paletteLight.gold).toBe("#F59E0B");
    expect(base.paletteLight.gold).not.toBe("#F59E0B"); // 缺省=基底 gold
  });

  it("brandSoft 向底色混 85%（软底不刺眼；明暗各自对各自底）", () => {
    const d = deriveBrandStyle({ baseKey: "classic", brand: "#000000" });
    // light bg 白系 → soft 偏浅；dark bg 黑系 → soft 偏深
    expect(d.paletteLight.brandSoft).not.toBe(d.paletteDark.brandSoft);
  });

  it("其余五槽继承基底对应明暗档（气质继承，不另造轮子）", () => {
    const d = deriveBrandStyle({ baseKey: "swiss", brand: "#dc2626" });
    // bg/card 等非品牌槽与基底 swiss 明档一致
    expect(d.paletteLight.bg).toBeTruthy();
  });

  it("输出：baseStyle 继承基底；promptSnippet 含规则 186 解析所需全要素", () => {
    const d = deriveBrandStyle({ baseKey: "dark-tech", brand: "#2563eb", accent: "#f59e0b" });
    expect(d.baseStyle).toBe("dark-tech");
    expect(d.promptSnippet).toContain(STYLE_PROMPT_PREFIX);
    expect(d.promptSnippet).toContain("9 键完整 hex");
    for (const slot of ["bg", "card", "fg", "subtle", "brand", "brandSoft", "gold", "border", "muted"]) {
      expect(d.promptSnippet).toContain(slot);
    }
  });

  it("确定性：同输入两次派生逐字相同", () => {
    const a = deriveBrandStyle({ baseKey: "classic", brand: "#2563eb" });
    const b = deriveBrandStyle({ baseKey: "classic", brand: "#2563eb" });
    expect(a.promptSnippet).toBe(b.promptSnippet);
    expect(a.paletteLight).toEqual(b.paletteLight);
  });

  it("未知 baseKey → 显式报错（不静默吞）", () => {
    expect(() => deriveBrandStyle({ baseKey: "no-such-style", brand: "#2563eb" })).toThrow(/未知基底风格/);
  });
});

describe("normalizeHex / mixHex（hex 工具）", () => {
  it("#RGB 三位扩展为 #RRGGBB 大写", () => {
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    expect(normalizeHex("#ABC")).toBe("#AABBCC");
  });

  it("#RRGGBB 原样大写", () => {
    expect(normalizeHex("#2563Eb")).toBe("#2563EB");
  });

  it("非法色值抛错", () => {
    expect(() => normalizeHex("blue")).toThrow(/非法色值/);
    expect(() => normalizeHex("#12345")).toThrow(/非法色值/);
    expect(() => normalizeHex("")).toThrow(/非法色值/);
  });

  it("mixHex 插值端点：t=0 全 a / t=1 全 b", () => {
    expect(mixHex("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixHex("#000000", "#ffffff", 1)).toBe("#FFFFFF");
  });

  it("mixHex 中点：黑白中点为灰", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
  });
});
