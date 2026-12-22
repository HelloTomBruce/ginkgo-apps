import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { dispatchPptAction } from "./dispatchAction";
import type { AppActionContext } from "@ginkgolab/app-sdk";

describe("dispatchPptAction 动作分发", () => {
  let workspaceDir: string;
  let ctx: AppActionContext;

  const writeDeck = async (name: string, files: Array<{ file: string; mtimeMs?: number }>) => {
    await fs.mkdir(path.join(workspaceDir, "decks"), { recursive: true });
    for (const { file, mtimeMs } of files) {
      const abs = path.join(workspaceDir, "decks", file);
      await fs.writeFile(abs, "placeholder", "utf-8");
      if (typeof mtimeMs === "number") {
        const t = new Date(mtimeMs);
        await fs.utimes(abs, t, t);
      }
    }
    void name;
  };

  beforeAll(async () => {
    workspaceDir = await fs.mkdtemp(path.join(os.tmpdir(), "ginkgo-ppt-action-"));
    ctx = { appId: "ppt", sessionId: "sess-action-1", workspaceDir } as AppActionContext;

    const now = Date.now();
    // deck A：spec 比 html 新 → 待重编译
    await writeDeck("a", [
      { file: "a.html", mtimeMs: now - 60_000 },
      { file: "a.spec.json", mtimeMs: now },
      { file: "a.pptx", mtimeMs: now - 60_000 },
    ]);
    // deck B：三件套齐全且 html 比 spec 新 → 无需编译
    await writeDeck("b", [
      { file: "b.spec.json", mtimeMs: now - 120_000 },
      { file: "b.html", mtimeMs: now - 30_000 },
      { file: "b.pptx", mtimeMs: now - 30_000 },
    ]);
    // deck C：仅 spec（从未编译）
    await writeDeck("c", [{ file: "c.spec.json", mtimeMs: now - 5_000 }]);
  });

  afterAll(async () => {
    await fs.rm(workspaceDir, { recursive: true, force: true });
  });

  it("deck_status 聚合三件套分组与待编译标记", async () => {
    const result = (await dispatchPptAction("deck_status", {}, ctx)) as {
      decksDir: string;
      total: number;
      decks: Array<{
        deckId: string;
        spec: { path: string } | null;
        html: { path: string } | null;
        pptx: { path: string } | null;
        needsCompile: boolean;
      }>;
    };

    expect(result.decksDir).toBe("decks");
    expect(result.total).toBe(3);
    const byId = new Map(result.decks.map((d) => [d.deckId, d]));

    const a = byId.get("a");
    expect(a?.needsCompile).toBe(true);
    expect(a?.spec?.path).toBe("decks/a.spec.json");
    expect(a?.pptx?.path).toBe("decks/a.pptx");

    const b = byId.get("b");
    expect(b?.needsCompile).toBe(false);

    const c = byId.get("c");
    expect(c?.html).toBeNull();
    expect(c?.needsCompile).toBe(true);
    // 最近更新的 deck 排前（a 的 spec mtime = now 为最新）
    expect(result.decks[0]?.deckId).toBe("a");
  });

  it("空沙箱返回空集（空态而非错误）", async () => {
    const emptyDir = await fs.mkdtemp(path.join(os.tmpdir(), "ginkgo-ppt-empty-"));
    try {
      const result = (await dispatchPptAction("deck_status", {}, {
        ...ctx,
        workspaceDir: emptyDir,
      } as AppActionContext)) as { decks: unknown[]; total: number };
      expect(result.decks).toEqual([]);
      expect(result.total).toBe(0);
    } finally {
      await fs.rm(emptyDir, { recursive: true, force: true });
    }
  });

  it("payload.dir 路径穿越被收敛为 toolFailure", async () => {
    const result = (await dispatchPptAction("deck_status", { dir: "../../etc" }, ctx)) as {
      error?: string;
      message?: string;
    };
    // toolFailure 形态：error 带 [toolName] 前缀
    expect(JSON.stringify(result)).toContain("deck_status");
  });

  it("未知动作抛错（宿主按未实现语义回包）", async () => {
    await expect(dispatchPptAction("nope", {}, ctx)).rejects.toThrow(/Unknown ppt action/);
  });

  it("归并 -layouts-preview.html 到主 deck preview 字段，且缺 pptx 时 needsCompile 为 true", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ginkgo-ppt-preview-"));
    try {
      const now = Date.now();
      await fs.mkdir(path.join(dir, "decks"), { recursive: true });
      await fs.writeFile(path.join(dir, "decks", "d1.spec.json"), "{}", "utf-8");
      await fs.writeFile(path.join(dir, "decks", "d1.html"), "<html/>", "utf-8");
      await fs.writeFile(path.join(dir, "decks", "d1-layouts-preview.html"), "<html/>", "utf-8");
      await fs.utimes(
        path.join(dir, "decks", "d1.spec.json"),
        new Date(now - 10_000),
        new Date(now - 10_000),
      );
      await fs.utimes(path.join(dir, "decks", "d1.html"), new Date(now), new Date(now));

      const res = (await dispatchPptAction("deck_status", {}, { ...ctx, workspaceDir: dir })) as {
        total: number;
        decks: Array<{ deckId: string; preview?: { path: string }; pptx: unknown; needsCompile: boolean }>;
      };
      expect(res.total).toBe(1);
      expect(res.decks[0]?.deckId).toBe("d1");
      expect(res.decks[0]?.preview?.path).toBe("decks/d1-layouts-preview.html");
      expect(res.decks[0]?.pptx).toBeNull();
      expect(res.decks[0]?.needsCompile).toBe(true);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("payload.dir 指向合法自定义子目录时实际扫描该目录", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ginkgo-ppt-subdir-"));
    try {
      await fs.mkdir(path.join(dir, "custom-decks"), { recursive: true });
      await fs.writeFile(path.join(dir, "custom-decks", "sub.spec.json"), "{}", "utf-8");
      const res = (await dispatchPptAction(
        "deck_status",
        { dir: "custom-decks" },
        { ...ctx, workspaceDir: dir },
      )) as {
        decksDir: string;
        total: number;
        decks: Array<{ deckId: string; spec: { path: string } | null }>;
      };
      expect(res.decksDir).toBe("custom-decks");
      expect(res.total).toBe(1);
      expect(res.decks[0]?.spec?.path).toBe("custom-decks/sub.spec.json");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  // T3 step 2：派生品牌风格档保存/列表/删除（沙箱会话域 brand-styles.json）
  const BRAND_PALETTE = {
    bg: "#FFFFFF",
    card: "#F8FAFC",
    fg: "#0F172A",
    subtle: "#64748B",
    brand: "#2563EB",
    brandSoft: "#DBEAFE",
    gold: "#F59E0B",
    border: "#E2E8F0",
    muted: "#94A3B8",
  };
  const BRAND_PAYLOAD = {
    name: "品牌定制（基于「classic」）",
    baseKey: "classic",
    baseStyle: "classic",
    brand: "#2563EB",
    paletteLight: BRAND_PALETTE,
    paletteDark: BRAND_PALETTE,
    promptSnippet: "【视觉风格：品牌定制 · 基于「classic」】调色板…",
  };

  it("brand-style-save/list/delete：网关 wiring（保存→列表→删除→列表）", async () => {
    const saved = (await dispatchPptAction("brand-style-save", BRAND_PAYLOAD, ctx)) as {
      ok: boolean;
      entry?: { id: string; savedAt: number };
    };
    expect(saved.ok).toBe(true);
    expect(saved.entry?.id).toMatch(/^brand_/);

    const list = (await dispatchPptAction("brand-style-list", {}, ctx)) as {
      ok: boolean;
      styles: Array<{ id: string }>;
    };
    expect(list.ok).toBe(true);
    expect(list.styles.map((s) => s.id)).toContain(saved.entry?.id);

    const del = (await dispatchPptAction("brand-style-delete", { id: saved.entry?.id }, ctx)) as {
      ok: boolean;
    };
    expect(del.ok).toBe(true);
    const after = (await dispatchPptAction("brand-style-list", {}, ctx)) as {
      styles: Array<{ id: string }>;
    };
    expect(after.styles.map((s) => s.id)).not.toContain(saved.entry?.id);
  });

  it("brand-style-save：非法 palette → toolFailure（success:false，不落盘）", async () => {
    const bad = { ...BRAND_PAYLOAD, paletteLight: { bg: "nothex" } };
    const res = (await dispatchPptAction("brand-style-save", bad, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(res.success).toBe(false);
    expect(res.error).toContain("payload 形态不合法");
    const list = (await dispatchPptAction("brand-style-list", {}, ctx)) as { styles: unknown[] };
    expect(list.styles).toHaveLength(0);
  });

  it("brand-style-delete：缺 id → toolFailure", async () => {
    const res = (await dispatchPptAction("brand-style-delete", {}, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(res.success).toBe(false);
    expect(res.error).toContain("缺少 id");
  });

  // T5：个人模板库网关 wiring（抽取 → 列表 → 删除，三路径）
  it("deck-template-save/list/delete：从 deck spec 抽取 → 列表 → 删除", async () => {
    await fs.mkdir(path.join(workspaceDir, "decks"), { recursive: true });
    await fs.writeFile(
      path.join(workspaceDir, "decks", "tpl-src.spec.json"),
      JSON.stringify({
        deckId: "tpl-src",
        layouts: [
          {
            id: "cover",
            name: "封面",
            compose: [
              {
                type: "text",
                x: 100,
                y: 200,
                w: 600,
                h: 90,
                text: "示例",
                scale: "hero",
                color: "fg",
                slot: "hero",
              },
            ],
          },
          {
            id: "section",
            name: "章节幕",
            compose: [
              {
                type: "text",
                x: 100,
                y: 260,
                w: 500,
                h: 70,
                text: "章节",
                scale: "title",
                color: "fg",
                slot: "title",
              },
            ],
          },
        ],
        palette: { brand: "#2563EB", bg: "#FFFFFF" },
        typeScale: { hero: 64 },
      }),
      "utf-8",
    );

    const saved = (await dispatchPptAction(
      "deck-template-save",
      { deckId: "tpl-src", name: "季度经营汇报版式", category: "科技发布" },
      ctx,
    )) as { ok: boolean; entry?: { id: string; layouts: unknown[]; palette?: Record<string, string> } };
    expect(saved.ok).toBe(true);
    expect(saved.entry?.id).toMatch(/^tpl_/);
    expect(saved.entry?.layouts).toHaveLength(2);
    expect(saved.entry?.palette).toEqual({ brand: "#2563EB", bg: "#FFFFFF" });

    const list = (await dispatchPptAction("deck-template-list", {}, ctx)) as {
      ok: boolean;
      templates: Array<{ id: string; category: string }>;
    };
    expect(list.ok).toBe(true);
    expect(list.templates.map((t) => t.id)).toContain(saved.entry?.id);
    expect(list.templates.find((t) => t.id === saved.entry?.id)?.category).toBe("科技发布");

    const del = (await dispatchPptAction("deck-template-delete", { id: saved.entry?.id }, ctx)) as {
      ok: boolean;
    };
    expect(del.ok).toBe(true);
    const after = (await dispatchPptAction("deck-template-list", {}, ctx)) as {
      templates: Array<{ id: string }>;
    };
    expect(after.templates.map((t) => t.id)).not.toContain(saved.entry?.id);
  });

  it("deck-template-save：deck 不存在 / 防穿越 / 缺 name → toolFailure", async () => {
    const missing = (await dispatchPptAction(
      "deck-template-save",
      { deckId: "no-such-deck", name: "x" },
      ctx,
    )) as { success: boolean; error?: string };
    expect(missing.success).toBe(false);
    expect(missing.error).toContain("no such file");

    const traversal = (await dispatchPptAction(
      "deck-template-save",
      { deckId: "../escape", name: "x" },
      ctx,
    )) as { success: boolean; error?: string };
    expect(traversal.success).toBe(false);
    expect(traversal.error).toContain("deckId 非法");

    const noName = (await dispatchPptAction("deck-template-save", { deckId: "tpl-src" }, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(noName.success).toBe(false);
    expect(noName.error).toContain("缺少 name");
  });

  it("deck-template-save：spec 无 layouts → toolFailure（版式未确认不抽取）", async () => {
    await fs.mkdir(path.join(workspaceDir, "decks"), { recursive: true });
    await fs.writeFile(
      path.join(workspaceDir, "decks", "bare.spec.json"),
      JSON.stringify({ deckId: "bare", pages: [] }),
      "utf-8",
    );
    const res = (await dispatchPptAction("deck-template-save", { deckId: "bare", name: "x" }, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(res.success).toBe(false);
    expect(res.error).toContain("无 layouts");
  });

  it("deck-template-delete：缺 id → toolFailure", async () => {
    const res = (await dispatchPptAction("deck-template-delete", {}, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(res.success).toBe(false);
    expect(res.error).toContain("缺少 id");
  });

  // T4：页级重生成 wiring（阶段机门槛 + 不变性校验链路 + deck_status regenLock 投影）
  const REGEN_LAYOUTS = [
    {
      id: "cover",
      name: "封面",
      compose: [
        {
          type: "text",
          x: 100,
          y: 200,
          w: 600,
          h: 90,
          text: "示例",
          scale: "hero",
          color: "fg",
          slot: "hero",
        },
      ],
    },
    {
      id: "content",
      name: "内容",
      compose: [
        {
          type: "text",
          x: 100,
          y: 260,
          w: 500,
          h: 70,
          text: "内容",
          scale: "title",
          color: "fg",
          slot: "title",
        },
      ],
    },
  ];
  const regenSpec = (deckId: string, pages: unknown[]): string =>
    JSON.stringify({
      version: 1,
      deckId,
      meta: { title: "重生成夹具" },
      style: "classic",
      layouts: REGEN_LAYOUTS,
      pages,
    });
  const writeRegenDeck = async (deckId: string, pages: unknown[]) => {
    await fs.mkdir(path.join(workspaceDir, "decks"), { recursive: true });
    await fs.writeFile(
      path.join(workspaceDir, "decks", `${deckId}.spec.json`),
      regenSpec(deckId, pages),
      "utf-8",
    );
  };

  it("page_regen_start：缺 deckId / 非法 page → toolFailure（阶段机调用前短路）", async () => {
    const noDeck = (await dispatchPptAction("page_regen_start", { page: 1 }, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(noDeck.success).toBe(false);
    expect(noDeck.error).toContain("缺少 deckId");

    const badPage = (await dispatchPptAction("page_regen_start", { deckId: "x", page: 0 }, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(badPage.success).toBe(false);
    expect(badPage.error).toContain("正整数");
  });

  it("page_regen 全链路：filling 声明 → regenLock 投影 → 违反即红 → 恢复通过；preview_ready 拒绝", async () => {
    // filling 夹具：混合页（template + bullets）→ filling（deckStage 启发式）
    await writeRegenDeck("regen-filling", [
      { layout: "template", template: "cover", params: { hero: "标题" }, notes: "n" },
      { layout: "bullets", title: "内容页", bullets: ["要点一"], notes: "n" },
    ]);
    const started = (await dispatchPptAction(
      "page_regen_start",
      { deckId: "regen-filling", page: 2 },
      ctx,
    )) as { ok: boolean; lock?: { page: number }; instruction?: string };
    expect(started.ok).toBe(true);
    expect(started.lock?.page).toBe(2);
    expect(started.instruction).toContain("仅允许改动第 2 页");

    // AC1：deck_status 投影页级动作声明（目标页 N）
    const status = (await dispatchPptAction("deck_status", {}, ctx)) as {
      decks: Array<{ deckId: string; regenLock?: { page: number } }>;
    };
    expect(status.decks.find((d) => d.deckId === "regen-filling")?.regenLock?.page).toBe(2);

    // AC3 违反即红：改非目标页（第 1 页）→ verify ok:false violations=[1]
    const raw = JSON.parse(
      await fs.readFile(path.join(workspaceDir, "decks", "regen-filling.spec.json"), "utf-8"),
    ) as { pages: Array<{ title?: string; params?: Record<string, string> }> };
    raw.pages[0].title = "被顺手改掉";
    await fs.writeFile(
      path.join(workspaceDir, "decks", "regen-filling.spec.json"),
      JSON.stringify(raw),
      "utf-8",
    );
    const red = (await dispatchPptAction("page_regen_verify", { deckId: "regen-filling" }, ctx)) as {
      ok: boolean;
      violations?: number[];
    };
    expect(red.ok).toBe(false);
    expect(red.violations).toEqual([1]);

    // 恢复后重验 → ok（锁消费）→ deck_status 投影消失
    delete raw.pages[0].title;
    await fs.writeFile(
      path.join(workspaceDir, "decks", "regen-filling.spec.json"),
      JSON.stringify(raw),
      "utf-8",
    );
    const green = (await dispatchPptAction("page_regen_verify", { deckId: "regen-filling" }, ctx)) as {
      ok: boolean;
    };
    expect(green.ok).toBe(true);
    const statusAfter = (await dispatchPptAction("deck_status", {}, ctx)) as {
      decks: Array<{ deckId: string; regenLock?: unknown }>;
    };
    expect(statusAfter.decks.find((d) => d.deckId === "regen-filling")?.regenLock).toBeUndefined();

    // AC4 阶段机门槛：全模板占位页（槽位填齐，无产物）→ preview_ready → 拒绝
    await writeRegenDeck("regen-preview", [
      { layout: "template", template: "cover", params: { hero: "占位标题" }, notes: "n" },
      { layout: "template", template: "content", params: { title: "占位章节" }, notes: "n" },
    ]);
    const rejected = (await dispatchPptAction(
      "page_regen_start",
      { deckId: "regen-preview", page: 1 },
      ctx,
    )) as { success: boolean; error?: string };
    expect(rejected.success).toBe(false);
    expect(rejected.error).toContain("preview_ready");
  });

  it("page_regen_cancel：取消后锁消失，verify 无锁 → toolFailure", async () => {
    await writeRegenDeck("regen-cancel", [
      { layout: "template", template: "cover", params: {}, notes: "n" },
      { layout: "bullets", title: "内容页", bullets: ["一"], notes: "n" },
    ]);
    await dispatchPptAction("page_regen_start", { deckId: "regen-cancel", page: 1 }, ctx);
    const cancelled = (await dispatchPptAction("page_regen_cancel", { deckId: "regen-cancel" }, ctx)) as {
      ok: boolean;
    };
    expect(cancelled.ok).toBe(true);
    const verify = (await dispatchPptAction("page_regen_verify", { deckId: "regen-cancel" }, ctx)) as {
      success: boolean;
      error?: string;
    };
    expect(verify.success).toBe(false);
    expect(verify.error).toContain("无进行中的页级重生成");
  });
});
