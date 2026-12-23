import path from "node:path";
import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import { toolFailure, type AppActionContext } from "@ginkgolab/app-sdk";
import { assertSafePath } from "@ginkgolab/sandbox";
import { DECKS_DIR } from "../pptSpec";
import { PPT_ACTIONS, isPptAction } from "./actions";
import { readDeckStatus, type DeckStatusPayload } from "./deckStatus";
import { saveDeckTemplate } from "./deckTemplateStore";
import { hasCompletePaletteSlots, listBrandStyles, removeBrandStyle, saveBrandStyle } from "./brandStyleStore";
import {
  listDeckTemplates,
  removeDeckTemplate,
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
  // （应用级全局模板库；条目来自抽取留存与模板设计流程）
  // 双写通道语义（评审 R3 裁决）：save_template（模型通道）直写
  // ppt-templates/ 库目录（写面经基座原语限定在该目录，形态由 list 侧
  // normalizeEntry 宽进跳过兜底）；deck-template-designed-save（UI 通道）
  // 带严格形态校验。两通道落同一全局库，语义互补不矛盾。
  // 双写通道语义（评审 R3 裁决）：save_template（模型通道）直写
  // ppt-templates/ 库目录（写面经基座原语限定在该目录，形态由 list 侧
  // normalizeEntry 宽进跳过兜底）；deck-template-designed-save（UI 通道）
  // 带严格形态校验。两通道落同一全局库，语义互补不矛盾。
  if (action === PPT_ACTIONS.deckTemplateDesignedSave) {
    // 模板设计流程落盘（P4 双流程）：模型产 JSON 围栏 → 用户点击保存 →
    // 应用级全局库（跨会话/跨工作区复用；写入经应用通道，模型不直接写存储）
    const body = payload as Record<string, unknown>;
    const tpl = body.template as unknown;
    if (typeof tpl !== "object" || tpl === null) {
      return toolFailure("deck-template-designed-save", "缺 template 对象");
    }
    try {
      const entry = await saveDeckTemplate(tpl as Parameters<typeof saveDeckTemplate>[0]);
      return { ok: true, entry };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      return toolFailure("deck-template-designed-save", err instanceof Error ? err.message : String(err));
    }
  }

  if (action === PPT_ACTIONS.deckTemplateList) {
    return { ok: true, templates: await listDeckTemplates() };
  }

  if (action === PPT_ACTIONS.deckTemplateDelete) {
    const id = typeof payload.id === "string" ? payload.id : "";
    if (!id) return toolFailure("deck-template-delete", "缺少 id");
    await removeDeckTemplate(id);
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
