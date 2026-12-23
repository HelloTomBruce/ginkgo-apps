import { describe, it, expect } from "vitest";
import { diffTokens, buildChangelog, flattenTokens } from "./tokenDiff";

/** 四类变更分类夹具（锁 v3 列表格式字段语义） */
const OLD_TOKENS = {
  name: "Acme DS",
  version: 1,
  color: {
    themes: [{ id: "light", name: "Light" }],
    tokens: [
      { name: "primary", value: "#2563eb", usage: "主操作色" },
      { name: "surface", value: "#ffffff", usage: "页面背景" },
      { name: "legacy-red", value: "#f00", usage: "旧强调色" },
    ],
  },
  spacing: { tokens: [{ name: "space-1", value: "4px", usage: "紧凑内边距" }] },
  radius: { tokens: [] as unknown[] },
};

const NEW_TOKENS = {
  name: "Acme DS",
  version: 2,
  color: {
    themes: [{ id: "light", name: "Light" }],
    tokens: [
      // 值变更：primary 改色
      { name: "primary", value: "#1d4ed8", usage: "主操作色" },
      // 语义变更：值不变，usage 改写
      { name: "surface", value: "#ffffff", usage: "卡片背景" },
      // 新增
      { name: "accent", value: "#10b981", usage: "强调色" },
      // legacy-red 删除
    ],
  },
  spacing: { tokens: [{ name: "space-1", value: "4px", usage: "紧凑内边距" }] },
  radius: { tokens: [{ name: "radius-md", value: "8px" }] },
};

describe("flattenTokens 展平", () => {
  it("三类 category 按键展开；非对象返回空 Map", () => {
    const flat = flattenTokens(NEW_TOKENS);
    expect(flat.has("color:primary")).toBe(true);
    expect(flat.has("spacing:space-1")).toBe(true);
    expect(flat.has("radius:radius-md")).toBe(true);
    expect(flattenTokens("junk").size).toBe(0);
  });
});

describe("diffTokens 四类变更分类", () => {
  const diff = diffTokens(OLD_TOKENS, NEW_TOKENS);

  it("新增：accent / radius-md", () => {
    expect(diff.added.map((a) => a.name).sort()).toEqual(["accent", "radius-md"]);
  });

  it("删除：legacy-red", () => {
    expect(diff.removed.map((r) => r.name)).toEqual(["legacy-red"]);
  });

  it("值变更：primary #2563eb → #1d4ed8", () => {
    expect(diff.valueChanged).toEqual([
      { category: "color", name: "primary", from: "#2563eb", to: "#1d4ed8" },
    ]);
  });

  it("值变更伴随 usage 变更：语义信息随条目携带不吞（O5）", () => {
    const both = diffTokens(
      {
        color: { themes: [], tokens: [{ name: "primary", value: "#111", usage: "旧用法" }] },
        spacing: { tokens: [] },
        radius: { tokens: [] },
      },
      {
        color: { themes: [], tokens: [{ name: "primary", value: "#222", usage: "新用法" }] },
        spacing: { tokens: [] },
        radius: { tokens: [] },
      },
    );
    expect(both.valueChanged).toEqual([
      {
        category: "color",
        name: "primary",
        from: "#111",
        to: "#222",
        usageFrom: "旧用法",
        usageTo: "新用法",
      },
    ]);
    expect(both.semanticChanged).toHaveLength(0);
    const md = buildChangelog(both);
    expect(md).toContain("usage 同步变更");
  });

  it("主题对象 value 键序不同不误报 diff（稳定规范化）", () => {
    const a = {
      color: { themes: [], tokens: [{ name: "surface", value: { light: "#fff", dark: "#111" } }] },
      spacing: { tokens: [] },
      radius: { tokens: [] },
    };
    const b = {
      color: { themes: [], tokens: [{ name: "surface", value: { dark: "#111", light: "#fff" } }] },
      spacing: { tokens: [] },
      radius: { tokens: [] },
    };
    const d = diffTokens(a, b);
    expect(d.valueChanged).toHaveLength(0);
    expect(d.semanticChanged).toHaveLength(0);
  });

  it("语义变更：surface 值不变 usage 改写", () => {
    expect(diff.semanticChanged).toEqual([
      {
        category: "color",
        name: "surface",
        value: "#ffffff",
        usageFrom: "页面背景",
        usageTo: "卡片背景",
        themeFrom: undefined,
        themeTo: undefined,
      },
    ]);
  });

  it("无变更：同一份输入 diff 为空", () => {
    const empty = diffTokens(OLD_TOKENS, OLD_TOKENS);
    expect(empty.added).toHaveLength(0);
    expect(empty.removed).toHaveLength(0);
    expect(empty.valueChanged).toHaveLength(0);
    expect(empty.semanticChanged).toHaveLength(0);
  });
});

describe("buildChangelog markdown 生成", () => {
  it("四类分段 + 影响面提示（删除/值变更警示下游）", () => {
    const md = buildChangelog(diffTokens(OLD_TOKENS, NEW_TOKENS), "Acme DS", {
      boards: ["project/Main.dc.html"],
    });
    expect(md).toContain("# Acme DS 变更记录");
    expect(md).toContain("共 5 处变更");
    expect(md).toContain("## 新增");
    expect(md).toContain("## 删除");
    expect(md).toContain("## 值变更");
    expect(md).toContain("`#2563eb` → `#1d4ed8`");
    expect(md).toContain("## 语义变更（值不变）");
    expect(md).toContain("project/Main.dc.html");
    expect(md).toContain("删除与值变更会影响所有引用它们的组件规格与画板");
  });

  it("空 diff：无变更文案", () => {
    const md = buildChangelog(diffTokens(OLD_TOKENS, OLD_TOKENS));
    expect(md).toContain("未发现 Token 变更");
  });

  it("仅新增时影响面为安全采用提示", () => {
    const only = {
      added: [{ category: "color" as const, name: "x", value: "#111" }],
      removed: [],
      valueChanged: [],
      semanticChanged: [],
    };
    const md = buildChangelog(only);
    expect(md).toContain("仅新增 token，可安全采用");
  });
});
