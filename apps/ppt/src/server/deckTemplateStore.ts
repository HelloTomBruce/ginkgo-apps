import fs from "node:fs/promises";
import path from "node:path";
import type { DeckLayoutTemplate } from "../pptSpec";
import type { StylePresetCategory } from "../compose/stylePresets";
import { templateStoreRoot } from "./pptDataRoot";

/**
 * 个人模板库存储（P4 修订·裁决版：**根目录由基座决定，应用只声明相对目录**）。
 *
 * 一模板一文件：ppt-templates/<slug>.json（模板设计流程由 LLM
 * 经基座 save_template 写原语落盘；弹窗删除/列表经本模块同目录读写）。
 * 目录不存在 = 尚无模板（正常态）；坏文件跳过 + warn（不拖垮列表）。
 * savedAt 倒序；同 id 覆盖；删除幂等（unlink）。
 */

export interface DeckTemplate {
  id: string;
  /** 来源（模板设计流程单源时代恒为 designed；字段保留供 UI 投影） */
  source?: "designed";
  /** 模板名（必填；【版式模板：名】引用键） */
  name: string;
  /** 分类沿用风格品类（商务汇报 | 科技发布 | 品牌故事 | 极简学术） */
  category: StylePresetCategory;
  description?: string;
  /** layouts 原样（版式模板数组，非空） */
  layouts: DeckLayoutTemplate[];
  /** deck 级调色板覆盖原样（可能缺省） */
  palette?: Partial<Record<string, string>>;
  /** deck 级字阶覆盖原样（可能缺省） */
  typeScale?: Partial<Record<string, number>>;
  savedAt: number;
}

const MAX_LAYOUTS = 8;
const CATEGORIES: readonly string[] = ["商务汇报", "科技发布", "品牌故事", "极简学术"];
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function templateStoreDir(): string {
  return templateStoreRoot();
}

function fileFor(id: string): string {
  if (!ID_RE.test(id)) throw new Error(`非法模板 id: ${id}`);
  return path.join(templateStoreDir(), `${id}.json`);
}

/** 单文件形态校验（LLM 写入宽进——不合格跳过 + warn，不拖垮列表） */
function normalizeEntry(raw: Record<string, unknown>, fallbackId: string): DeckTemplate | null {
  const layouts = raw.layouts;
  if (typeof raw.name !== "string" || !raw.name.trim()) return null;
  if (!Array.isArray(layouts) || layouts.length < 1 || layouts.length > MAX_LAYOUTS) return null;
  if (!layouts.every((l) => l && typeof l === "object" && !Array.isArray(l))) return null;
  const rawCategory = typeof raw.category === "string" ? raw.category : "";
  const id = typeof raw.id === "string" && raw.id ? raw.id : fallbackId;
  if (!ID_RE.test(id)) return null;
  return {
    id,
    name: raw.name,
    category: (CATEGORIES.includes(rawCategory) ? rawCategory : CATEGORIES[0]) as StylePresetCategory,
    description: typeof raw.description === "string" ? raw.description : undefined,
    layouts: layouts as DeckLayoutTemplate[],
    ...(raw.palette && typeof raw.palette === "object"
      ? { palette: raw.palette as DeckTemplate["palette"] }
      : {}),
    ...(raw.typeScale && typeof raw.typeScale === "object"
      ? { typeScale: raw.typeScale as DeckTemplate["typeScale"] }
      : {}),
    savedAt: typeof raw.savedAt === "number" ? raw.savedAt : 0,
    source: "designed",
  } as DeckTemplate;
}

/** 列表（目录扫描；savedAt 倒序；坏文件跳过 + warn） */
export async function listDeckTemplates(): Promise<DeckTemplate[]> {
  const dir = templateStoreDir();
  let names: string[] = [];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith(".json"));
  } catch {
    return []; // 目录不存在 = 尚无模板（正常态）
  }
  const out: DeckTemplate[] = [];
  for (const fileName of names) {
    try {
      const raw = JSON.parse(await fs.readFile(path.join(dir, fileName), "utf-8")) as Record<string, unknown>;
      const entry = normalizeEntry(raw, fileName.replace(/\.json$/, ""));
      if (!entry) {
        console.warn(`[ppt:templates] 跳过不合格模板 ${fileName}（name/layouts 形态不完整）`);
        continue;
      }
      out.push(entry);
    } catch (err) {
      console.warn(`[ppt:templates] 跳过坏模板文件 ${fileName}: ${err instanceof Error ? err.message : err}`);
    }
  }
  return out.sort((a, b) => b.savedAt - a.savedAt || a.id.localeCompare(b.id));
}

/** 读单个模板（含 layouts 全文） */
export async function getDeckTemplate(id: string): Promise<DeckTemplate | null> {
  try {
    const raw = JSON.parse(await fs.readFile(fileFor(id), "utf-8")) as Record<string, unknown>;
    return normalizeEntry(raw, id);
  } catch {
    return null;
  }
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

/** 保存（同 id 覆盖；id 省略自动生成；原子写 tmp+rename）；形态不合法抛错 */
export async function saveDeckTemplate(entry: SaveDeckTemplateInput): Promise<DeckTemplate> {
  if (!entry.name?.trim()) throw new Error("name 不能为空");
  if (!Array.isArray(entry.layouts) || entry.layouts.length < 1 || entry.layouts.length > MAX_LAYOUTS) {
    throw new Error(`layouts 必须为 1-${MAX_LAYOUTS} 个版式的数组`);
  }
  if (!entry.layouts.every((l) => l && typeof l === "object" && !Array.isArray(l))) {
    throw new Error("layouts 条目必须为版式对象");
  }
  const dir = templateStoreDir();
  await fs.mkdir(dir, { recursive: true });
  const id = entry.id?.trim() || `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const next: DeckTemplate = {
    ...entry,
    id,
    name: entry.name.trim(),
    savedAt: Date.now(),
    source: "designed",
  } as DeckTemplate;
  const tmp = path.join(dir, `${id}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(next, null, 2), "utf-8");
  await fs.rename(tmp, fileFor(id));
  return next;
}

/** 删除（幂等：不存在也成功） */
export async function removeDeckTemplate(id: string): Promise<void> {
  try {
    await fs.unlink(fileFor(id));
  } catch {
    /* 不存在 = 幂等成功 */
  }
}
