// @vitest-environment node
// 品牌风格档存储（T3 step 2）：save/list/delete 往返 + 覆盖更新 + 损坏容错。
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { listBrandStyles, removeBrandStyle, saveBrandStyle } from "./brandStyleStore";

const ENTRY_A = {
  name: "品牌定制（基于「classic」）",
  baseKey: "classic",
  baseStyle: "classic",
  brand: "#2563EB",
  accent: "#F59E0B",
  paletteLight: {
    bg: "#FFFFFF",
    card: "#F8FAFC",
    fg: "#0F172A",
    subtle: "#64748B",
    brand: "#2563EB",
    brandSoft: "#DBEAFE",
    gold: "#F59E0B",
    border: "#E2E8F0",
    muted: "#94A3B8",
  },
  paletteDark: {
    bg: "#0F172A",
    card: "#1E293B",
    fg: "#F1F5F9",
    subtle: "#94A3B8",
    brand: "#3B82F6",
    brandSoft: "#1E3A5F",
    gold: "#F59E0B",
    border: "#334155",
    muted: "#64748B",
  },
  promptSnippet: "【视觉风格：品牌定制 · 基于「classic」】调色板（9 键完整 hex，浅色档）：…",
};

describe("brandStyleStore（沙箱会话域存储）", () => {
  let workspaceDir: string;
  beforeEach(async () => {
    workspaceDir = await fs.mkdtemp(path.join(os.tmpdir(), "brand-store-"));
  });

  it("save → list 往返（id/savedAt 自动生成，savedAt 倒序）", async () => {
    // savedAt = Date.now()：mock 确定性时间戳，避免同毫秒平局导致排序断言抖动
    // （ENTRY_A 无 id → id+savedAt 两次 Date.now；brand_b 有 id → 仅 savedAt 一次）
    const nowSpy = vi
      .spyOn(Date, "now")
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(2_000);
    await saveBrandStyle(workspaceDir, ENTRY_A);
    await saveBrandStyle(workspaceDir, { ...ENTRY_A, id: "brand_b", name: "第二套" });
    nowSpy.mockRestore();
    const list = await listBrandStyles(workspaceDir);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe("第二套"); // 倒序：最新在前
    expect(list.every((s) => s.id && s.savedAt > 0)).toBe(true);
  });

  it("同 id 再保存 → 覆盖更新（不重复追加）", async () => {
    await saveBrandStyle(workspaceDir, { ...ENTRY_A, id: "brand_fixed" });
    await saveBrandStyle(workspaceDir, { ...ENTRY_A, id: "brand_fixed", name: "改名后" });
    const list = await listBrandStyles(workspaceDir);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("改名后");
  });

  it("remove 幂等：存在则删，不存在也成功", async () => {
    await saveBrandStyle(workspaceDir, { ...ENTRY_A, id: "brand_x" });
    await removeBrandStyle(workspaceDir, "brand_x");
    expect(await listBrandStyles(workspaceDir)).toHaveLength(0);
    await expect(removeBrandStyle(workspaceDir, "brand_x")).resolves.toBeUndefined();
  });

  it("校验防线：palette 形态不完整 / name 空 / 关键字段空 → 抛错不落盘", async () => {
    const bad = { ...ENTRY_A, paletteLight: { bg: "not-hex" } } as unknown as Parameters<
      typeof saveBrandStyle
    >[1];
    await expect(saveBrandStyle(workspaceDir, bad)).rejects.toThrow(/palette 形态不完整/);
    await expect(saveBrandStyle(workspaceDir, { ...ENTRY_A, name: "  " })).rejects.toThrow(/name 不能为空/);
    await expect(listBrandStyles(workspaceDir)).resolves.toHaveLength(0);
  });

  it("存储文件损坏 → 读降级空表（不抛错，UI 降级语义）", async () => {
    await fs.writeFile(path.join(workspaceDir, "brand-styles.json"), "不是 JSON", "utf-8");
    expect(await listBrandStyles(workspaceDir)).toEqual([]);
  });
});
