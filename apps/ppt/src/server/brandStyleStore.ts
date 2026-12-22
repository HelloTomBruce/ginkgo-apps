import fs from "node:fs/promises";
import path from "node:path";
import type { StyleColorSet } from "../compose/stylePresets";

/**
 * 品牌定制派生档存储（plan-ppt.md Task 3 step 2，沙箱内会话域）。
 *
 * 位置：<workspaceDir>/brand-styles.json（与 decks/ 平级，随沙箱会话存续——
 * 跨会话持久化见 Open Question 1，随基座能力后置）。
 *
 * 语义：
 * - list 按 savedAt 倒序（最新的在前，弹层「已存条目区」直接用）
 * - save 追加/按 id 覆盖（重复保存同名条目 = 更新）
 * - remove 按 id 删除；删不存在的 id 静默成功（幂等）
 * - 读失败/损坏 → 空表（UI 降级为无已存条目，不阻塞弹层主链路）
 * - 写失败 → 抛给网关转 toolFailure（用户需知道保存失败）
 *
 * 校验：palette 9 键完整 hex 由网关写入前校验（hasCompletePaletteSlots），
 * 存储层只做最终防线（防御性再验）。
 */

export interface SavedBrandStyle {
  id: string;
  name: string;
  /** 基底预设 key（气质继承来源） */
  baseKey: string;
  /** deck 级风格档（baseStyle 枚举值，validateSlideSpec 接受） */
  baseStyle: string;
  /** 用户品牌主色（原值） */
  brand: string;
  /** 用户辅色（可能缺省沿用基底 gold） */
  accent?: string;
  paletteLight: StyleColorSet;
  paletteDark: StyleColorSet;
  /** 一键带入的规范消息（与规则 186 解析格式对齐） */
  promptSnippet: string;
  savedAt: number;
}

const PALETTE_KEYS = ["bg", "card", "fg", "subtle", "brand", "brandSoft", "gold", "border", "muted"] as const;

/** palette 槽位防线：9 键齐全且均为 #RRGGBB */
export function hasCompletePaletteSlots(v: unknown): v is StyleColorSet {
  if (!v || typeof v !== "object") return false;
  const rec = v as Record<string, unknown>;
  return PALETTE_KEYS.every((k) => typeof rec[k] === "string" && /^#[0-9a-fA-F]{6}$/.test(rec[k] as string));
}

const STORE_FILE = "brand-styles.json";

function storePath(workspaceDir: string): string {
  return path.join(workspaceDir, STORE_FILE);
}

async function readStore(workspaceDir: string): Promise<SavedBrandStyle[]> {
  try {
    const raw = await fs.readFile(storePath(workspaceDir), "utf-8");
    const parsed = JSON.parse(raw) as { styles?: SavedBrandStyle[] };
    return Array.isArray(parsed.styles) ? parsed.styles : [];
  } catch {
    return [];
  }
}

async function writeStore(workspaceDir: string, styles: SavedBrandStyle[]): Promise<void> {
  await fs.mkdir(workspaceDir, { recursive: true });
  await fs.writeFile(storePath(workspaceDir), JSON.stringify({ styles }, null, 2), "utf-8");
}

/** 列表（savedAt 倒序——最新的在前） */
export async function listBrandStyles(workspaceDir: string): Promise<SavedBrandStyle[]> {
  const styles = await readStore(workspaceDir);
  return [...styles].sort((a, b) => b.savedAt - a.savedAt);
}

export interface SaveBrandStyleInput {
  id?: string;
  name: string;
  baseKey: string;
  baseStyle: string;
  brand: string;
  accent?: string;
  paletteLight: StyleColorSet;
  paletteDark: StyleColorSet;
  promptSnippet: string;
}

/** 保存（同 id 覆盖更新；新条目 id 省略时自动生成）；形态不合法抛错（网关转 toolFailure） */
export async function saveBrandStyle(
  workspaceDir: string,
  entry: SaveBrandStyleInput,
): Promise<SavedBrandStyle> {
  if (!entry.name?.trim()) throw new Error("name 不能为空");
  if (!hasCompletePaletteSlots(entry.paletteLight) || !hasCompletePaletteSlots(entry.paletteDark)) {
    throw new Error("palette 形态不完整（9 键 #RRGGBB）");
  }
  if (!entry.baseKey?.trim() || !entry.baseStyle?.trim() || !entry.promptSnippet?.trim()) {
    throw new Error("baseKey/baseStyle/promptSnippet 不能为空");
  }
  const styles = await readStore(workspaceDir);
  const id = entry.id?.trim() || `brand_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const savedAt = Date.now();
  const next: SavedBrandStyle = { ...entry, id, name: entry.name.trim(), savedAt };
  const idx = styles.findIndex((s) => s.id === id);
  if (idx >= 0) styles[idx] = next;
  else styles.push(next);
  await writeStore(workspaceDir, styles);
  return next;
}

/** 删除（幂等：不存在也成功） */
export async function removeBrandStyle(workspaceDir: string, id: string): Promise<void> {
  const styles = await readStore(workspaceDir);
  await writeStore(
    workspaceDir,
    styles.filter((s) => s.id !== id),
  );
}
