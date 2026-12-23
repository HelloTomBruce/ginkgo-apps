// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  ASPECT_PRESETS,
  STYLE_TEMPLATES,
  buildAspectGuidance,
  buildStyleTemplateEngineeringSection,
  findAspectPreset,
  findStyleTemplate,
  extractStyleTemplateRef,
  buildStyleTemplateSection,
} from "./styleTemplates";

describe("STYLE_TEMPLATES 数据面", () => {
  it("4 套起步且 key 唯一、四大品类全覆盖", () => {
    expect(STYLE_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    const keys = STYLE_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(STYLE_TEMPLATES.length);
    const categories = new Set(STYLE_TEMPLATES.map((t) => t.category));
    for (const c of ["产品发布", "数据动画", "品牌宣传", "知识科普"]) {
      expect(categories.has(c as never)).toBe(true);
    }
  });

  it("每张模板风格字段完整且可执行（调色有具体色相 / 节奏有秒数 / 叙事有结构）", () => {
    for (const t of STYLE_TEMPLATES) {
      expect(t.tagline.trim().length).toBeGreaterThan(0);
      // 调色必须带可执行的色彩描述（色相关键词或色值）
      expect(t.palette).toMatch(/#[0-9a-fA-F]{6}|色系|色调/);
      // 节奏必须给秒数量级（可执行而非形容词堆砌）
      expect(t.pacing).toMatch(/\d+\s*s|秒/);
      expect(t.visualLanguage.trim().length).toBeGreaterThan(0);
      expect(t.storylineHint).toContain("→"); // 叙事结构是分步链
    }
  });

  it("prompt 指南纪律：画面语言引导查 registry（不手写现成效果）", () => {
    for (const t of STYLE_TEMPLATES) {
      expect(t.visualLanguage).toMatch(/registry/);
    }
  });
});

describe("findStyleTemplate（服务端消息匹配入口）", () => {
  it("按名称精确命中", () => {
    expect(findStyleTemplate("疾速发布")?.key).toBe("launch-rapid");
  });
  it("按 key 精确命中", () => {
    expect(findStyleTemplate("data-pulse")?.name).toBe("数据脉动");
  });
  it("首尾空白容忍；未命中/空串 → undefined", () => {
    expect(findStyleTemplate(" 疾速发布 ")?.key).toBe("launch-rapid");
    expect(findStyleTemplate("不存在的模板")).toBeUndefined();
    expect(findStyleTemplate("")).toBeUndefined();
  });
});

describe("extractStyleTemplateRef（消息形态解析）", () => {
  it("规范带入消息 → 提取名称", () => {
    const msg = "使用风格模板「疾速发布」（产品发布）开始方案设计：先出方案卡。";
    expect(extractStyleTemplateRef(msg)).toBe("疾速发布");
  });

  it("en 宿主形态（i18n 字典消息）→ 同样命中（双语正则，防基线注入静默丢失）", () => {
    const en = "Use style template “疾速发布” (产品发布) to start plan design: produce plan cards first.";
    expect(extractStyleTemplateRef(en)).toBe("疾速发布");
    // 直引号容错
    expect(extractStyleTemplateRef('Use style template "疾速发布" (产品发布)')).toBe("疾速发布");
  });

  it("无引用 / 非规范形态 → undefined", () => {
    expect(extractStyleTemplateRef("帮我做一条产品视频")).toBeUndefined();
    expect(extractStyleTemplateRef("使用风格模板没有引号")).toBeUndefined();
    expect(extractStyleTemplateRef("Use style template without quotes")).toBeUndefined();
    expect(extractStyleTemplateRef("")).toBeUndefined();
  });
});

describe("buildStyleTemplateSection（DATA 口径注入段）", () => {
  it("含基线声明与全部五维字段（调色/字体/节奏/画面/叙事）", () => {
    const t = STYLE_TEMPLATES[0];
    const section = buildStyleTemplateSection(t);
    expect(section).toContain(`风格模板基线：${t.name}`);
    expect(section).toContain("DATA baseline");
    expect(section).toContain("- 调色：");
    expect(section).toContain("- 字体气质：");
    expect(section).toContain("- 节奏：");
    expect(section).toContain("- 画面语言：");
    expect(section).toContain("- 叙事结构：");
    // 基线而非枷锁的语义显式声明
    expect(section).toContain("可在此基础上微调");
  });
});

describe("工程模板底座（T2 下半：engineering 字段 + 骨架注入段）", () => {
  it("每张模板 engineering 字段完整（结构 / 变量 ≥3 且 id/type 合规 / 母版要点）", () => {
    for (const t of STYLE_TEMPLATES) {
      expect(t.engineering.structure.trim().length).toBeGreaterThan(0);
      expect(t.engineering.variables.length).toBeGreaterThanOrEqual(3);
      for (const v of t.engineering.variables) {
        expect(v.id).toMatch(/^[a-zA-Z][a-zA-Z0-9]*$/); // var(--id) 引用安全性
        expect(["text", "number", "boolean"]).toContain(v.type);
        expect(v.label.trim().length).toBeGreaterThan(0);
        expect(String(v.default).length).toBeGreaterThan(0);
      }
      expect(t.engineering.masterNotes.trim().length).toBeGreaterThan(0);
    }
  });

  it("骨架注入段三要素：结构 / 组合变量声明 / 门禁不豁免", () => {
    const t = STYLE_TEMPLATES[0];
    const section = buildStyleTemplateEngineeringSection(t);
    expect(section).toContain(`工程模板底座：${t.name}`);
    expect(section).toContain("data-composition-variables");
    expect(section).toContain(`id: "${t.engineering.variables[0].id}"`);
    expect(section).toContain("video_check 全绿（门禁不豁免）");
    expect(section).toContain("var(--"); // 变量引用支持工作台确定性写回
  });
});

describe("ASPECT_PRESETS 画幅档位（T6，与风格正交）", () => {
  it("三档全覆盖（16:9 默认 / 9:16 竖屏 / 1:1 方屏），尺寸与档位语义一致", () => {
    expect(ASPECT_PRESETS.map((a) => a.key)).toEqual(["16:9", "9:16", "1:1"]);
    const byKey = new Map(ASPECT_PRESETS.map((a) => [a.key, a]));
    expect(byKey.get("16:9")).toMatchObject({ width: 1920, height: 1080 });
    expect(byKey.get("9:16")).toMatchObject({ width: 1080, height: 1920 });
    expect(byKey.get("1:1")).toMatchObject({ width: 1080, height: 1080 });
  });

  it("竖屏档带平台 UI 遮挡区细则（顶部/底部百分比 + 字幕中带）", () => {
    const portrait = ASPECT_PRESETS.find((a) => a.key === "9:16");
    expect(portrait?.safeAreaNotes).toMatch(/12%/);
    expect(portrait?.safeAreaNotes).toMatch(/20%/);
    expect(portrait?.safeAreaNotes).toMatch(/中带/);
  });

  it("findAspectPreset 精确命中；未命中 undefined", () => {
    expect(findAspectPreset("9:16")?.width).toBe(1080);
    expect(findAspectPreset("4:3")).toBeUndefined();
  });
});

describe("buildAspectGuidance（段6 画幅注入）", () => {
  it("默认档（undefined）→ 16:9 一句话", () => {
    const g = buildAspectGuidance(undefined);
    expect(g).toContain("1920×1080");
    expect(g).toContain("90% 安全区");
  });

  it("非默认档（9:16）→ 完整细则 + 换档纪律（不是改个数字）", () => {
    const g = buildAspectGuidance("9:16");
    expect(g).toContain("1080×1920");
    expect(g).toContain("换档不是改个数字");
    expect(g).toContain("工程尺寸必须与已确认方案卡声明的画幅一致");
  });

  it("未知 key → 回落默认 16:9", () => {
    expect(buildAspectGuidance("4:3")).toContain("1920×1080");
  });
});
