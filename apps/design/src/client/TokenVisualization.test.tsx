// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { parseTokens, filterColorsByTheme, looksLikeColorValue } from "./tokenViz";
import { TokenVisualization } from "./TokenVisualization";

/** 夹具：与 v3 列表格式 tokens.json 同构（fixtureCorpus ds-good 同款形状） */
const FIXTURE_TOKENS = {
  name: "Acme DS",
  version: 1,
  color: {
    themes: [
      { id: "light", name: "Light" },
      { id: "dark", name: "Dark" },
    ],
    tokens: [
      { name: "bg-surface-light", type: "color", value: "#ffffff", theme: "light" },
      { name: "bg-surface-dark", type: "color", value: "#111111", theme: "dark" },
      { name: "primary-light", type: "color", value: "#2563eb", theme: "light" },
      { name: "primary-dark", type: "color", value: "#3b82f6", theme: "dark" },
    ],
  },
  type: {
    fonts: [],
    families: { sans: "system-ui, sans-serif" },
    groups: [
      { name: "display-xl", size: "36px", weight: "700" },
      { name: "body-md", size: "14px", weight: "400" },
    ],
  },
  spacing: {
    tokens: [
      { name: "space-1", type: "dimension", value: "4px" },
      { name: "space-2", type: "dimension", value: "8px" },
    ],
  },
  radius: { tokens: [{ name: "radius-md", type: "dimension", value: "8px" }] },
};

describe("parseTokens 解析层", () => {
  it("解析主题 / 色板 / 间距 / 圆角 / 字阶", () => {
    const p = parseTokens(FIXTURE_TOKENS);
    expect(p.themes.map((t) => t.id)).toEqual(["light", "dark"]);
    expect(p.colors).toHaveLength(4);
    expect(p.spacing.map((s) => s.name)).toEqual(["space-1", "space-2"]);
    expect(p.radius.map((r) => r.name)).toEqual(["radius-md"]);
    expect(p.typeScale.map((t) => t.name)).toEqual(["display-xl", "body-md"]);
    expect(p.warnings).toEqual([]);
  });

  it("坏例：非对象返回空集 + 警告（不抛错，上层走引导态）", () => {
    const p = parseTokens("not-an-object");
    expect(p.colors).toEqual([]);
    expect(p.warnings).toEqual([{ code: "tokens-not-object" }]);
  });

  it("坏例：缺 value 的行进警告不进色板", () => {
    const p = parseTokens({ color: { themes: [], tokens: [{ name: "x" }] } });
    expect(p.colors).toHaveLength(0);
    expect(p.warnings).toEqual([{ code: "missing-value", name: "x" }]);
  });

  it("坏例：非法颜色值进警告但仍渲染（交给 CSS 兜底）", () => {
    const p = parseTokens({ color: { themes: [], tokens: [{ name: "x", value: "not-a-color" }] } });
    expect(p.colors).toHaveLength(1);
    expect(p.warnings).toEqual([{ code: "bad-color-string", name: "x" }]);
  });

  it("主题对象 value（prompt 契约允许的形态）按主题展开为每主题一行", () => {
    const p = parseTokens({
      color: {
        themes: [
          { id: "light", name: "Light" },
          { id: "dark", name: "Dark" },
        ],
        tokens: [
          { name: "surface", value: { light: "#fbf7f1", dark: "#1d1a17" }, usage: "页面背景" },
        ],
      },
    });
    expect(p.colors).toEqual([
      { name: "surface", value: "#fbf7f1", theme: "light" },
      { name: "surface", value: "#1d1a17", theme: "dark" },
    ]);
    // 明暗双档切换后各可见一行
    expect(filterColorsByTheme(p.colors, "dark")).toEqual([
      { name: "surface", value: "#1d1a17", theme: "dark" },
    ]);
  });

  it("主题对象 value 中非字符串条目进警告不进色板", () => {
    const p = parseTokens({
      color: { themes: [], tokens: [{ name: "bad", value: { light: 42 } }] },
    });
    expect(p.colors).toHaveLength(0);
    expect(p.warnings).toEqual([{ code: "theme-value-not-string", name: "bad", themeId: "light" }]);
  });
});

describe("filterColorsByTheme 明暗双档过滤", () => {
  const colors = parseTokens(FIXTURE_TOKENS).colors;

  it("选中 dark 只留 dark 与无主题行", () => {
    const dark = filterColorsByTheme(colors, "dark");
    expect(dark.every((c) => c.theme === "dark" || c.theme === null)).toBe(true);
    expect(dark.map((c) => c.name)).toEqual(["bg-surface-dark", "primary-dark"]);
  });

  it("未选主题全量展示", () => {
    expect(filterColorsByTheme(colors, null)).toHaveLength(4);
  });
});

describe("looksLikeColorValue", () => {
  it("hex / rgb / hsl 命中，裸词不命中", () => {
    expect(looksLikeColorValue("#2563eb")).toBe(true);
    expect(looksLikeColorValue("rgb(1,2,3)")).toBe(true);
    expect(looksLikeColorValue("hsl(210 90% 50%)")).toBe(true);
    expect(looksLikeColorValue("4px")).toBe(false);
  });
});

describe("TokenVisualization 渲染", () => {
  it("渲染色板墙 / 字阶尺 / 间距刻度三视图", () => {
    render(<TokenVisualization tokens={FIXTURE_TOKENS} />);
    expect(screen.getByTestId("gk-ds-tok-swatches").children.length).toBe(2); // 默认 light 档
    expect(screen.getByText("bg-surface-light")).toBeDefined();
    expect(screen.getByTestId("gk-ds-tok-spacing").children.length).toBe(2);
    expect(screen.getAllByTestId("gk-ds-tok-type-item").length).toBe(2);
  });

  it("明暗双档切换过滤色板", () => {
    render(<TokenVisualization tokens={FIXTURE_TOKENS} />);
    fireEvent.click(screen.getByText("Dark"));
    expect(screen.getByText("bg-surface-dark")).toBeDefined();
    expect(screen.queryByText("bg-surface-light")).toBeNull();
  });

  it("无 tokens 时显示引导而非空白", () => {
    render(<TokenVisualization tokens={null} />);
    expect(screen.getByText(/未检测到 project\/tokens\.json/)).toBeDefined();
  });

  it("无组件预览资产时显示引导而非空白", () => {
    render(<TokenVisualization tokens={FIXTURE_TOKENS} />);
    expect(screen.getByText(/组件预览资产尚未生成/)).toBeDefined();
  });
});
