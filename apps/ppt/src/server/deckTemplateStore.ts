import fs from "node:fs/promises";
import path from "node:path";
import type { DeckLayoutTemplate } from "../pptSpec";
import type { StylePresetCategory } from "../compose/stylePresets";

/**
 * 个人模板库存储（plan-ppt.md Task 5，沙箱内会话域）。
 *
 * 已交付 deck 的 layouts（3-5 个版式模板）+ palette/typeScale 是一次性资产；
 * 本模块把它们沉淀为可复用模板条目（命名必填 / 分类沿用风格品类），下次
 * 生成时以 deck 级 layouts 注入 spec（既有 template 版式机制，零编译改动）。
 *
 * 位置：<workspaceDir>/deck-templates.json（与 decks/ 平级，随沙箱会话存续——
 * 跨会话持久化见 Open Question 1，随基座能力后置）。存储语义与 brandStyleStore
 * 同款（T3 step 2 惯例）：宽容读（损坏降级空表）、savedAt 倒序、同 id 覆盖、
 * 删除幂等；写失败抛给网关转 toolFailure。
 */

export interface DeckTemplate {
  id: string;
  /** 模板名（必填，唯一性不做强制——同 id 覆盖是唯一更新通道） */
  name: string;
  /** 分类沿用风格品类（商务汇报 | 科技发布 | 品牌故事 | 极简学术） */
  category: StylePresetCategory;
  description?: string;
  /** deck.layouts 原样（版式模板数组，非空） */
  layouts: DeckLayoutTemplate[];
  /** deck 级调色板覆盖原样（可能缺省） */
  palette?: Partial<Record<string, string>>;
  /** deck 级字阶覆盖原样（可能缺省） */
  typeScale?: Partial<Record<string, number>>;
  savedAt: number;
}

const STORE_FILE = "deck-templates.json";
const MAX_LAYOUTS = 8;

function storePath(workspaceDir: string): string {
  return path.join(workspaceDir, STORE_FILE);
}

async function readStore(workspaceDir: string): Promise<DeckTemplate[]> {
  try {
    const raw = await fs.readFile(storePath(workspaceDir), "utf-8");
    const parsed = JSON.parse(raw) as { templates?: DeckTemplate[] };
    return Array.isArray(parsed.templates) ? parsed.templates : [];
  } catch {
    return [];
  }
}

async function writeStore(workspaceDir: string, templates: DeckTemplate[]): Promise<void> {
  await fs.mkdir(workspaceDir, { recursive: true });
  await fs.writeFile(storePath(workspaceDir), JSON.stringify({ templates }, null, 2), "utf-8");
}

/** 列表（savedAt 倒序——最新的在前） */
export async function listDeckTemplates(workspaceDir: string): Promise<DeckTemplate[]> {
  const templates = await readStore(workspaceDir);
  return [...templates].sort((a, b) => b.savedAt - a.savedAt);
}

export interface SaveDeckTemplateInput {
  id?: string;
  name: string;
  category: StylePresetCategory;
  description?: string;
  layouts: DeckLayoutTemplate[];
  palette?: Partial<Record<string, string>>;
  typeScale?: Partial<Record<string, number>>;
}

/** 保存（同 id 覆盖更新；id 省略自动生成）；形态不合法抛错（网关转 toolFailure） */
export async function saveDeckTemplate(
  workspaceDir: string,
  entry: SaveDeckTemplateInput,
): Promise<DeckTemplate> {
  if (!entry.name?.trim()) throw new Error("name 不能为空");
  if (!Array.isArray(entry.layouts) || entry.layouts.length < 1 || entry.layouts.length > MAX_LAYOUTS) {
    throw new Error(`layouts 必须为 1-${MAX_LAYOUTS} 个版式的数组`);
  }
  if (!entry.layouts.every((l) => l && typeof l === "object" && !Array.isArray(l))) {
    throw new Error("layouts 条目必须为版式对象");
  }
  const templates = await readStore(workspaceDir);
  const id = entry.id?.trim() || `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const savedAt = Date.now();
  const next: DeckTemplate = { ...entry, id, name: entry.name.trim(), savedAt };
  const idx = templates.findIndex((t) => t.id === id);
  if (idx >= 0) templates[idx] = next;
  else templates.push(next);
  await writeStore(workspaceDir, templates);
  return next;
}

/** 删除（幂等：不存在也成功） */
export async function removeDeckTemplate(workspaceDir: string, id: string): Promise<void> {
  const templates = await readStore(workspaceDir);
  await writeStore(
    workspaceDir,
    templates.filter((t) => t.id !== id),
  );
}

/**
 * 从已落盘的 deck spec 抽取模板条目（layouts + palette/typeScale 原样沉淀）。
 * spec 形态不完整（无 layouts）抛错——抽取必须来自已确认版式的 deck。
 */
export function extractTemplateFromSpec(
  spec: unknown,
): Pick<DeckTemplate, "layouts" | "palette" | "typeScale"> {
  const rec = (spec ?? {}) as Record<string, unknown>;
  const layouts = rec.layouts;
  if (!Array.isArray(layouts) || layouts.length < 1) {
    throw new Error("deck spec 无 layouts（版式未确认），不能抽取模板");
  }
  if (layouts.length > MAX_LAYOUTS) {
    throw new Error(`layouts 超过 ${MAX_LAYOUTS} 个，异常 spec`);
  }
  if (!layouts.every((l) => l && typeof l === "object" && !Array.isArray(l))) {
    throw new Error("layouts 条目形态异常，不能抽取模板");
  }
  return {
    layouts: layouts as DeckLayoutTemplate[],
    ...(rec.palette && typeof rec.palette === "object" && !Array.isArray(rec.palette)
      ? { palette: rec.palette as Partial<Record<string, string>> }
      : {}),
    ...(rec.typeScale && typeof rec.typeScale === "object" && !Array.isArray(rec.typeScale)
      ? { typeScale: rec.typeScale as Partial<Record<string, number>> }
      : {}),
  };
}
