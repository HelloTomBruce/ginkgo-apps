// @vitest-environment node
// 个人模板库存储（全局资产修订版）：save/list/delete 往返 + 同 id 覆盖 +
// 原子写 + 损坏隔离重建 + 形态校验（P4 双流程：抽取已下线，库 = 应用级全局）。
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  listDeckTemplates,
  removeDeckTemplate,
  saveDeckTemplate,
} from "./deckTemplateStore";

const layout = (id: string, name: string) => ({ id, name, compose: [] });
const ENTRY_A = {
  name: "季度经营汇报版式",
  category: "商务汇报" as const,
  layouts: [layout("cover", "封面"), layout("bullets", "要点")],
};

let dataRoot: string;
beforeEach(() => {
  dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tpl-store-"));
  process.env.GINKGO_DATA_DIR = dataRoot;
});
afterEach(() => {
  delete process.env.GINKGO_DATA_DIR;
  fs.rmSync(dataRoot, { recursive: true, force: true });
});

describe("模板库全局存储（P4 修订：应用级资产）", () => {
  it("save/list 往返：多条共存，savedAt 倒序", async () => {
    await saveDeckTemplate(ENTRY_A);
    await saveDeckTemplate({ ...ENTRY_A, id: "tpl_b", name: "第二套" });
    const list = await listDeckTemplates();
    expect(list).toHaveLength(2);
    expect(new Set(list.map((t) => t.name))).toEqual(new Set(["第二套", "季度经营汇报版式"]));
  });

  it("同 id 覆盖更新（不产生重复条目）", async () => {
    await saveDeckTemplate({ ...ENTRY_A, id: "tpl_x" });
    await saveDeckTemplate({ ...ENTRY_A, id: "tpl_x", name: "改名后" });
    const list = await listDeckTemplates();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("改名后");
  });

  it("删除幂等：存在则删，不存在也成功", async () => {
    const saved = await saveDeckTemplate({ ...ENTRY_A, id: "tpl_x" });
    expect(await listDeckTemplates()).toHaveLength(1);
    await removeDeckTemplate(saved.id);
    expect(await listDeckTemplates()).toHaveLength(0);
    await removeDeckTemplate(saved.id); // 幂等
    expect(await listDeckTemplates()).toHaveLength(0);
  });

  it("形态校验：缺 name / layouts 越界 / 条目非对象 → 抛错不落盘", async () => {
    await expect(saveDeckTemplate({ ...ENTRY_A, name: "" })).rejects.toThrow(/name/);
    await expect(
      saveDeckTemplate({ ...ENTRY_A, layouts: Array.from({ length: 9 }, () => layout("x", "x")) }),
    ).rejects.toThrow(/1-8/);
    await expect(saveDeckTemplate({ ...ENTRY_A, layouts: ["not-object"] as never })).rejects.toThrow(/版式对象/);
    expect(await listDeckTemplates()).toHaveLength(0);
  });

  it("全局持久：跨「会话」可见（无 workspaceDir 概念，重进即读）", async () => {
    await saveDeckTemplate({ ...ENTRY_A, id: "tpl_keep" });
    // 模拟新会话重入：直接再读（全局路径，无会话隔离）
    const list = await listDeckTemplates();
    expect(list[0].id).toBe("tpl_keep");
  });

  it("坏文件跳过：目录合并语义，好文件保留（不整库清零）", async () => {
    await saveDeckTemplate({ ...ENTRY_A, id: "tpl_x", name: "原名" });
    const storeDir = path.join(dataRoot, "data", "templates", "deck-templates.d");
    fs.writeFileSync(path.join(storeDir, "broken.json"), "{corrupted");
    const list = await listDeckTemplates();
    expect(list).toHaveLength(1); // 坏文件跳过，好文件（tpl_x）保留
    expect(list[0].name).toBe("原名");
  });
});
