import path from "node:path";
import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import { toolFailure, type AppActionContext } from "@ginkgolab/app-sdk";
import { assertSafePath } from "@ginkgolab/sandbox";
import { DECKS_DIR } from "../pptSpec";
import { PPT_ACTIONS, isPptAction } from "./actions";
import { hasCompletePaletteSlots, listBrandStyles, removeBrandStyle, saveBrandStyle } from "./brandStyleStore";
import {
  extractTemplateFromSpec,
  listDeckTemplates,
  removeDeckTemplate,
  saveDeckTemplate,
} from "./deckTemplateStore";
import { STYLE_PRESET_CATEGORIES } from "../compose/stylePresets";
import { cancelPageRegen, readPageRegenLock, startPageRegen, verifyPageRegen } from "./pageRegen";
import { inspectDeckStage } from "./deckStage";

/**
 * 演示工坊自治动作分发（承接宿主统一网关 POST /api/apps/ppt/action）。
 *
 * 工作台的文件内容读取走宿主通用 `/api/workspace` 只读端点（与 app-general
 * 同款投影通道）；本网关承载应用特有的聚合语义：
 * - deck_status：三件套分组与「spec 已修改未编译」标记。
 */

export interface DeckArtifactFile {
  path: string;
  updatedAt: number;
}

export interface DeckStatusItem {
  deckId: string;
  spec: DeckArtifactFile | null;
  html: DeckArtifactFile | null;
  pptx: DeckArtifactFile | null;
  /** 版式库预览 HTML（decks/<deckId>-layouts-preview.html，仅作过渡预览，不单列条目） */
  preview?: DeckArtifactFile | null;
  /** spec 比 html/pptx 新，或缺失 html/pptx → 需要重编译（与 deckStage.fresh 对齐） */
  needsCompile: boolean;
  /** T4 页级重生成进行中（deck-templates 同款沙箱锁；仅默认 decks/ 目录投影） */
  regenLock?: { page: number; total: number; startedAt: number };
}

export interface DeckStatusPayload {
  decksDir: string;
  decks: DeckStatusItem[];
  total: number;
}

const LAYOUTS_PREVIEW_SUFFIX = "-layouts-preview.html";

function deckArtifactOf(
  relDir: string,
  file: string,
  mtimeMs: number,
): { kind: "spec" | "html" | "pptx" | "preview"; deckId: string; artifact: DeckArtifactFile } | null {
  if (file.endsWith(LAYOUTS_PREVIEW_SUFFIX)) {
    const deckId = file.slice(0, -LAYOUTS_PREVIEW_SUFFIX.length);
    if (!deckId) return null;
    return {
      kind: "preview",
      deckId,
      artifact: { path: `${relDir}/${file}`, updatedAt: mtimeMs },
    };
  }
  if (file.endsWith(".spec.json")) {
    const deckId = file.slice(0, -".spec.json".length);
    return deckId
      ? { kind: "spec", deckId, artifact: { path: `${relDir}/${file}`, updatedAt: mtimeMs } }
      : null;
  }
  if (file.endsWith(".html")) {
    const deckId = file.slice(0, -".html".length);
    return deckId
      ? { kind: "html", deckId, artifact: { path: `${relDir}/${file}`, updatedAt: mtimeMs } }
      : null;
  }
  if (file.endsWith(".pptx")) {
    const deckId = file.slice(0, -".pptx".length);
    return deckId
      ? { kind: "pptx", deckId, artifact: { path: `${relDir}/${file}`, updatedAt: mtimeMs } }
      : null;
  }
  return null;
}

/** 三件套分组读取（产物协议 listArtifacts 与 deck_status 动作共用） */
export async function readDeckStatus(workspaceDir: string, relDir = DECKS_DIR): Promise<DeckStatusPayload> {
  const normalizedDir = relDir.replace(/\/+$/, "") || DECKS_DIR;
  const decksDirAbs = assertSafePath(workspaceDir, normalizedDir);
  let entries: Dirent[] = [];
  try {
    entries = await fs.readdir(decksDirAbs, { withFileTypes: true });
  } catch {
    // 目录不存在 = 尚无产物（空态），非错误
    return { decksDir: normalizedDir, decks: [], total: 0 };
  }

  const byDeck = new Map<string, Record<"spec" | "html" | "pptx" | "preview", DeckArtifactFile | null>>();
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const stat = await fs.stat(path.join(decksDirAbs, entry.name));
    const mapped = deckArtifactOf(normalizedDir, entry.name, stat.mtimeMs);
    if (!mapped) continue;
    const bucket = byDeck.get(mapped.deckId) ?? {
      spec: null,
      html: null,
      pptx: null,
      preview: null,
    };
    bucket[mapped.kind] = mapped.artifact;
    byDeck.set(mapped.deckId, bucket);
  }

  const decks: DeckStatusItem[] = [...byDeck.entries()]
    .map(([deckId, parts]) => ({
      deckId,
      spec: parts.spec,
      html: parts.html,
      pptx: parts.pptx,
      ...(parts.preview ? { preview: parts.preview } : {}),
      // 与 deckStage.ts fresh 判定对齐：spec 存在且（缺失 html/pptx 或任一产物早于 spec）
      needsCompile: Boolean(
        parts.spec &&
        (!parts.html ||
          !parts.pptx ||
          parts.spec.updatedAt > parts.html.updatedAt ||
          parts.spec.updatedAt > parts.pptx.updatedAt),
      ),
    }))
    .sort((a, b) => {
      const ta = a.spec?.updatedAt ?? a.html?.updatedAt ?? a.preview?.updatedAt ?? 0;
      const tb = b.spec?.updatedAt ?? b.html?.updatedAt ?? b.preview?.updatedAt ?? 0;
      return tb - ta;
    });

  // T4 AC1：deck_status 投影页级动作声明（目标页 N）——仅默认 decks/ 目录扫描锁
  if (normalizedDir === DECKS_DIR) {
    for (const deck of decks) {
      const lock = await readPageRegenLock(workspaceDir, deck.deckId);
      if (lock) {
        deck.regenLock = { page: lock.page, total: lock.total, startedAt: lock.startedAt };
      }
    }
  }

  return { decksDir: normalizedDir, decks, total: decks.length };
}

/**
 * 演示工坊动作分发。路径边界由宿主网关归一化 + 本地 assertSafePath 双保险；
 * 未知动作抛错（宿主按未实现语义回包），可预期失败经 toolFailure 收敛。
 */
export async function dispatchPptAction(
  action: string,
  payload: Record<string, unknown>,
  ctx: AppActionContext,
): Promise<unknown> {
  if (!isPptAction(action)) {
    throw new Error(`Unknown ppt action: ${action}（合法动作见 server/actions.ts）`);
  }
  if (action === PPT_ACTIONS.usageStats) {
    const { readSpecUsage } = await import("./specUsage");
    return { ok: true, usage: await readSpecUsage() };
  }

  if (action === PPT_ACTIONS.deckStatus) {
    try {
      // payload.dir 允许指定任意沙箱内子目录（缺省 DECKS_DIR），校验后实际生效
      const target = typeof payload.dir === "string" && payload.dir ? payload.dir : DECKS_DIR;
      assertSafePath(ctx.workspaceDir, target);
      return await readDeckStatus(ctx.workspaceDir, target);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("deck_status", err instanceof Error ? err.message : String(err));
    }
  }

  // T3 step 2（沙箱内会话域）：派生品牌风格档保存/列表/删除——可复用条目的
  // 持久化面（跨会话持久化见 Open Question 1，随基座能力后置）
  if (action === PPT_ACTIONS.brandStyleSave) {
    const body = payload as {
      name?: unknown;
      baseKey?: unknown;
      baseStyle?: unknown;
      brand?: unknown;
      accent?: unknown;
      paletteLight?: unknown;
      paletteDark?: unknown;
      promptSnippet?: unknown;
    };
    if (
      typeof body.name !== "string" ||
      !body.name.trim() ||
      typeof body.baseKey !== "string" ||
      typeof body.baseStyle !== "string" ||
      typeof body.brand !== "string" ||
      typeof body.promptSnippet !== "string" ||
      !hasCompletePaletteSlots(body.paletteLight) ||
      !hasCompletePaletteSlots(body.paletteDark)
    ) {
      return toolFailure(
        "brand-style-save",
        "payload 形态不合法（name/baseKey/baseStyle/brand/promptSnippet 字符串，paletteLight/paletteDark 9 键 #RRGGBB）",
      );
    }
    try {
      const entry = await saveBrandStyle(ctx.workspaceDir, {
        name: body.name,
        baseKey: body.baseKey,
        baseStyle: body.baseStyle,
        brand: body.brand,
        ...(typeof body.accent === "string" && body.accent ? { accent: body.accent } : {}),
        paletteLight: body.paletteLight,
        paletteDark: body.paletteDark,
        promptSnippet: body.promptSnippet,
      });
      return { ok: true, entry };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("brand-style-save", err instanceof Error ? err.message : String(err));
    }
  }

  if (action === PPT_ACTIONS.brandStyleList) {
    return { ok: true, styles: await listBrandStyles(ctx.workspaceDir) };
  }

  if (action === PPT_ACTIONS.brandStyleDelete) {
    const id = typeof payload.id === "string" ? payload.id : "";
    if (!id) return toolFailure("brand-style-delete", "缺少 id");
    await removeBrandStyle(ctx.workspaceDir, id);
    return { ok: true };
  }

  // T5：个人模板库——已交付 deck 的 layouts + palette/typeScale 沉淀为可复用条目
  // （沙箱会话域 deck-templates.json；跨会话持久化见 OQ1 随基座）
  if (action === PPT_ACTIONS.deckTemplateSave) {
    const deckId = typeof payload.deckId === "string" ? payload.deckId : "";
    const name = typeof payload.name === "string" ? payload.name : "";
    const categoryRaw = typeof payload.category === "string" ? payload.category : "";
    const category = (STYLE_PRESET_CATEGORIES as readonly string[]).includes(categoryRaw)
      ? (categoryRaw as (typeof STYLE_PRESET_CATEGORIES)[number])
      : STYLE_PRESET_CATEGORIES[0];
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(deckId) || deckId.includes("..")) {
      return toolFailure("deck-template-save", "deckId 非法（仅字母数字与 .-_，禁止路径穿越）");
    }
    if (!name.trim()) return toolFailure("deck-template-save", "缺少 name（模板命名必填）");
    try {
      const raw = await fs.readFile(path.join(ctx.workspaceDir, DECKS_DIR, `${deckId}.spec.json`), "utf-8");
      const spec = JSON.parse(raw) as unknown;
      const extracted = extractTemplateFromSpec(spec);
      const entry = await saveDeckTemplate(ctx.workspaceDir, {
        name,
        category,
        ...(typeof payload.description === "string" && payload.description.trim()
          ? { description: payload.description.trim() }
          : {}),
        ...extracted,
      });
      return { ok: true, entry };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("deck-template-save", err instanceof Error ? err.message : String(err));
    }
  }

  if (action === PPT_ACTIONS.deckTemplateList) {
    return { ok: true, templates: await listDeckTemplates(ctx.workspaceDir) };
  }

  if (action === PPT_ACTIONS.deckTemplateDelete) {
    const id = typeof payload.id === "string" ? payload.id : "";
    if (!id) return toolFailure("deck-template-delete", "缺少 id");
    await removeDeckTemplate(ctx.workspaceDir, id);
    return { ok: true };
  }

  // T4：单页重生成语义动作（声明目标页 → 编辑 → 不变性校验，违反即红）
  if (action === PPT_ACTIONS.pageRegenStart) {
    const deckId = typeof payload.deckId === "string" ? payload.deckId : "";
    const page = Number(payload.page);
    if (!deckId) return toolFailure("page_regen_start", "缺少 deckId");
    if (!Number.isInteger(page) || page < 1) {
      return toolFailure("page_regen_start", "page 必须为正整数（1-based）");
    }
    try {
      // AC4 阶段机门槛：仅 filling / deliverable 可用（preview_ready 前无页可重做）
      const stage = await inspectDeckStage(ctx.workspaceDir, `${DECKS_DIR}/${deckId}.spec.json`, "full");
      if (stage.stage !== "filling" && stage.stage !== "deliverable") {
        return toolFailure(
          "page_regen_start",
          `当前阶段 ${stage.stage} 无页可重做（页级重生成仅 filling/deliverable 阶段可用）`,
        );
      }
      const lock = await startPageRegen(ctx.workspaceDir, deckId, page);
      return {
        ok: true,
        lock: { deckId, page: lock.page, total: lock.total, startedAt: lock.startedAt },
        instruction: `页级硬约束：仅允许改动第 ${lock.page} 页（pages[${lock.page - 1}]）；其余页必须逐字节保持不变。编辑后调用 validate_deck 自修，再调用 page_regen_verify 确认不变性（violations 非空即红：恢复被改页后重验）。`,
      };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("page_regen_start", err instanceof Error ? err.message : String(err));
    }
  }

  if (action === PPT_ACTIONS.pageRegenVerify) {
    const deckId = typeof payload.deckId === "string" ? payload.deckId : "";
    if (!deckId) return toolFailure("page_regen_verify", "缺少 deckId");
    try {
      const result = await verifyPageRegen(ctx.workspaceDir, deckId);
      return result; // ok:true 消费锁；ok:false 违反即红（violations + detail，锁保留）
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("page_regen_verify", err instanceof Error ? err.message : String(err));
    }
  }

  if (action === PPT_ACTIONS.pageRegenCancel) {
    const deckId = typeof payload.deckId === "string" ? payload.deckId : "";
    if (!deckId) return toolFailure("page_regen_cancel", "缺少 deckId");
    await cancelPageRegen(ctx.workspaceDir, deckId);
    return { ok: true };
  }

  // 评审 F2 同款：入口类型收窄（未登记动作在此抛错，宿主按未实现语义回包）
  throw new Error(`Unknown ppt action: ${action}（合法动作见 server/actions.ts）`);
}
