// @vitest-environment node
// 个人模板库存储（T5）：save/list/delete 往返 + spec 抽取 + 损坏容错。
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  extractTemplateFromSpec,
  listDeckTemplates,
  removeDeckTemplate,
  saveDeckTemplate,
} from "./deckTemplateStore";

const ENTRY_A = {
  name: "季度经营汇报版式",
  category: "商务汇报" as const,
  layouts: [
    {
      id: "cover",
      name: "封面",
      compose: [
        {
          type: "text" as const,
          x: 100,
          y: 200,
          w: 600,
          h: 90,
          text: "示例",
          scale: "hero" as const,
          color: "fg" as const,
          slot: "hero",
        },
      ],
    },
    {
      id: "section",
      name: "章节幕",
      compose: [
        {
          type: "text" as const,
          x: 100,
          y: 260,
          w: 500,
          h: 70,
          text: "章节",
          scale: "title" as const,
          color: "fg" as const,
          slot: "title",
        },
      ],
    },
  ],
  palette: { brand: "#2563EB", bg: "#FFFFFF" },
  typeScale: { hero: 64 },
};

describe("deckTemplateStore（沙箱会话域存储）", () => {
  let workspaceDir: string;
  beforeEach(async () => {
    workspaceDir = await fs.mkdtemp(path.join(os.tmpdir(), "tpl-store-"));
  });

  it("save → list 往返（id/savedAt 自动生成，savedAt 倒序）", async () => {
    // savedAt = Date.now()：mock 确定性时间戳，避免同毫秒平局导致排序断言抖动
    // （ENTRY_A 无 id → id+savedAt 两次 Date.now；tpl_b 有 id → 仅 savedAt 一次）
    const nowSpy = vi
      .spyOn(Date, "now")
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(2_000);
    await saveDeckTemplate(workspaceDir, ENTRY_A);
    await saveDeckTemplate(workspaceDir, { ...ENTRY_A, id: "tpl_b", name: "第二套" });
    nowSpy.mockRestore();
    const list = await listDeckTemplates(workspaceDir);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe("第二套");
    expect(list.every((t) => t.id.startsWith("tpl_") && t.savedAt > 0)).toBe(true);
  });

  it("同 id 再保存 → 覆盖更新；remove 幂等", async () => {
    await saveDeckTemplate(workspaceDir, { ...ENTRY_A, id: "tpl_x" });
    await saveDeckTemplate(workspaceDir, { ...ENTRY_A, id: "tpl_x", name: "改名后" });
    expect(await listDeckTemplates(workspaceDir)).toHaveLength(1);
    expect((await listDeckTemplates(workspaceDir))[0].name).toBe("改名后");
    await removeDeckTemplate(workspaceDir, "tpl_x");
    expect(await listDeckTemplates(workspaceDir)).toHaveLength(0);
    await expect(removeDeckTemplate(workspaceDir, "tpl_x")).resolves.toBeUndefined();
  });

  it("校验防线：name 空 / layouts 空 / layouts 非对象 → 抛错不落盘", async () => {
    await expect(saveDeckTemplate(workspaceDir, { ...ENTRY_A, name: " " })).rejects.toThrow(/name 不能为空/);
    await expect(saveDeckTemplate(workspaceDir, { ...ENTRY_A, layouts: [] })).rejects.toThrow(/1-8 个版式/);
    await expect(
      saveDeckTemplate(workspaceDir, { ...ENTRY_A, layouts: ["not-object"] as never }),
    ).rejects.toThrow(/版式对象/);
    expect(await listDeckTemplates(workspaceDir)).toHaveLength(0);
  });

  it("extractTemplateFromSpec：layouts + palette/typeScale 原样沉淀", () => {
    const spec = {
      deckId: "q1",
      layouts: ENTRY_A.layouts,
      palette: ENTRY_A.palette,
      typeScale: ENTRY_A.typeScale,
      pages: [{ layout: "template", template: "cover", params: { hero: "x" } }],
    };
    const extracted = extractTemplateFromSpec(spec);
    expect(extracted.layouts).toEqual(ENTRY_A.layouts);
    expect(extracted.palette).toEqual(ENTRY_A.palette);
    expect(extracted.typeScale).toEqual(ENTRY_A.typeScale);
    // pages 不进模板（模板只沉淀版式面）
    expect("pages" in extracted).toBe(false);
  });

  it("extractTemplateFromSpec：无 layouts / layouts 空数组 / 条目异常 → 抛错", () => {
    expect(() => extractTemplateFromSpec({ pages: [] })).toThrow(/无 layouts/);
    expect(() => extractTemplateFromSpec({ layouts: [] })).toThrow(/无 layouts|1-8/);
    expect(() => extractTemplateFromSpec({ layouts: [42] })).toThrow(/形态异常/);
  });

  it("存储文件损坏 → 读降级空表（不抛错）", async () => {
    await fs.writeFile(path.join(workspaceDir, "deck-templates.json"), "broken", "utf-8");
    expect(await listDeckTemplates(workspaceDir)).toEqual([]);
  });
});
