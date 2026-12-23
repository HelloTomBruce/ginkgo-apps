// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  listDeckTemplates,
  saveDeckTemplate,
  removeDeckTemplate,
} from "./deckTemplateStore";

const layout = (id: string, name: string) => ({ id, name, compose: [] });

let workspaceDir: string;
beforeEach(() => {
  workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), "ppt-tpl-dual-"));
});
afterEach(() => {
  fs.rmSync(workspaceDir, { recursive: true, force: true });
});

describe("模板库双来源（模板设计流程 T-A）", () => {
  it("双来源合并：extracted 存储 + designed 目录，designed 同 id 优先", async () => {
    await saveDeckTemplate(workspaceDir, {
      name: "抽取模板",
      category: "商务汇报",
      layouts: [layout("cover", "封面")],
    });
    // 设计模板目录：同 id（覆盖）+ 独立条目
    const designedDir = path.join(workspaceDir, "deck-templates.d");
    fs.mkdirSync(designedDir, { recursive: true });
    const extractedId = (await listDeckTemplates(workspaceDir))[0].id;
    fs.writeFileSync(
      path.join(designedDir, `${extractedId}.json`),
      JSON.stringify({
        id: extractedId,
        name: "设计模板（同名覆盖）",
        category: "科技发布",
        layouts: [layout("cover", "封面"), layout("bullets", "要点")],
        savedAt: Date.now(),
      }),
    );
    fs.writeFileSync(
      path.join(designedDir, "tpl_designed01.json"),
      JSON.stringify({
        name: "纯设计模板",
        category: "品牌故事",
        layouts: [layout("cover", "封面")],
        savedAt: Date.now() - 5,
      }),
    );

    const list = await listDeckTemplates(workspaceDir);
    expect(list).toHaveLength(2);
    const overridden = list.find((t) => t.id === extractedId);
    expect(overridden?.source).toBe("designed");
    expect(overridden?.name).toBe("设计模板（同名覆盖）");
    const pure = list.find((t) => t.name === "纯设计模板");
    expect(pure?.source).toBe("designed");
    // designed 无 id → 文件名 stem 兜底
    expect(pure?.id).toBe("tpl_designed01");
  });

  it("坏 designed 文件跳过 + warn（不拖垮列表）", async () => {
    const designedDir = path.join(workspaceDir, "deck-templates.d");
    fs.mkdirSync(designedDir, { recursive: true });
    fs.writeFileSync(path.join(designedDir, "broken.json"), "{oops");
    fs.writeFileSync(
      path.join(designedDir, "incomplete.json"),
      JSON.stringify({ name: "无版式" }), // 缺 layouts → 形态不合格
    );
    const list = await listDeckTemplates(workspaceDir);
    expect(list).toHaveLength(0);
  });

  it("删除路由：designed 条目删除文件；extracted 条目删存储", async () => {
    const designedDir = path.join(workspaceDir, "deck-templates.d");
    fs.mkdirSync(designedDir, { recursive: true });
    fs.writeFileSync(
      path.join(designedDir, "tpl_designed01.json"),
      JSON.stringify({ name: "设计模板", category: "科技发布", layouts: [layout("c", "封面")], savedAt: 1 }),
    );
    await removeDeckTemplate(workspaceDir, "tpl_designed01");
    expect(fs.existsSync(path.join(designedDir, "tpl_designed01.json"))).toBe(false);

    const saved = await saveDeckTemplate(workspaceDir, {
      name: "抽取模板",
      category: "商务汇报",
      layouts: [layout("cover", "封面")],
    });
    await removeDeckTemplate(workspaceDir, saved.id);
    expect(await listDeckTemplates(workspaceDir)).toHaveLength(0);
  });

  it("designed 条目 category 非法 → 回落缺省品类（不跳过）", async () => {
    const designedDir = path.join(workspaceDir, "deck-templates.d");
    fs.mkdirSync(designedDir, { recursive: true });
    fs.writeFileSync(
      path.join(designedDir, "tpl_weird.json"),
      JSON.stringify({
        name: "怪品类模板",
        category: "赛博朋克",
        layouts: [layout("cover", "封面")],
        savedAt: 1,
      }),
    );
    const list = await listDeckTemplates(workspaceDir);
    expect(list[0].category).toBe("商务汇报");
  });
});
