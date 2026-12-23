/**
 * deck 规格使用遥测（架构对齐 P3 / G4，analytics componentUsage 同款模式）：
 * compile_deck 成功时按 **键计数** 落盘（不含 deck 内容与用户文本）——
 * 版式（layouts 模板 id）/ 图表型（chartSpec 枚举）/ 风格档 / 主题。
 *
 * 用途：数据驱动 few-shot 补强与版式库运营（哪些版式/风格真的被用）。
 * 存储为应用全局数据（data/usage/ppt-spec-usage.json，跨会话聚合）；
 * 计数失败绝不阻断编译（遥测零副作用原则）。
 */
import fs from "node:fs/promises";
import path from "node:path";
import type { SlideSpec } from "../pptSpec";

export interface SpecUsageTotals {
  style: Record<string, number>;
  theme: Record<string, number>;
  layout: Record<string, number>;
  /** 版式库模板 id（spec.layouts 引用） */
  template: Record<string, number>;
  chart: Record<string, number>;
}

export interface SpecUsageFile {
  totals: SpecUsageTotals;
  updatedAt: number;
}

/** 应用全局数据根（对齐 server/index 的 resolveWorkspaceRoot 解析顺序） */
function resolveAppDataDir(): string {
  const explicit = process.env.GINKGO_DATA_DIR?.trim() || process.env.GINKGO_HOME?.trim();
  if (explicit) return path.join(path.resolve(explicit), "data");
  const resolved = process.env.GINKGO_RESOLVED_HOME?.trim();
  if (resolved) return path.join(path.resolve(resolved), "data");
  return path.join(process.cwd(), "data");
}

const USAGE_REL = path.join("usage", "ppt-spec-usage.json");

const emptyTotals = (): SpecUsageTotals => ({
  style: {},
  theme: {},
  layout: {},
  template: {},
  chart: {},
});

function bump(totals: Record<string, number>, key: string): void {
  if (!key) return;
  totals[key] = (totals[key] ?? 0) + 1;
}

/** 从 spec 提取键面（入参 = 编译器已校验/已模板展开的 spec——评审 C4 口径对齐） */
export function extractSpecUsageKeys(spec: SlideSpec): {
  style: string;
  theme: string;
  layout: string[];
  template: string[];
  chart: string[];
} {
  const layout: string[] = [];
  const template: string[] = [];
  const chart: string[] = [];
  for (const page of spec.pages) {
    layout.push(page.layout);
    if (page.layout === "template" && page.template) template.push(page.template);
    // 图表型：layout:"chart" 页的 chart.type（chartSpec 枚举；compose 元素无图表形态）
    if (page.layout === "chart" && page.chart?.type) chart.push(page.chart.type);
  }
  return {
    style: spec.style ?? "classic",
    theme: spec.theme ?? "auto",
    layout,
    template,
    chart,
  };
}

/** 键防御：截断 64 字符（评审 R1——遥测键面必须有界） */
function safeKey(key: string): string {
  return key.length > 64 ? key.slice(0, 64) : key;
}

/**
 * 进程内串行队列（评审 R2）：compile_deck 并发成功时 read-modify-write
 * 交错会丢计数——单进程遥测用链式 promise 串行化足够。
 */
let writeQueue: Promise<void> = Promise.resolve();

/** 计数一次（compile_deck 成功后调用）；失败静默（遥测零副作用） */
export async function recordSpecUsage(spec: SlideSpec): Promise<void> {
  writeQueue = writeQueue
    .then(() => doRecord(spec))
    .catch(() => {
      /* 遥测绝不阻断交付（含队列内前序失败） */
    });
  return writeQueue;
}

async function doRecord(spec: SlideSpec): Promise<void> {
  const keys = extractSpecUsageKeys(spec);
  const file = path.join(resolveAppDataDir(), USAGE_REL);
  let current: SpecUsageFile = { totals: emptyTotals(), updatedAt: 0 };
  try {
    current = JSON.parse(await fs.readFile(file, "utf-8")) as SpecUsageFile;
    current.totals = { ...emptyTotals(), ...current.totals };
  } catch (err) {
    // 坏文件隔离（评审 R2）：解析失败 = 历史不可信，quarantine 后从零起 + 留痕
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      try {
        await fs.rename(file, `${file}.corrupt-${Date.now()}`);
      } catch {
        /* 隔离失败也无妨：写覆盖即 */
      }
      console.warn("[ppt:usage] 遥测文件损坏，已隔离并从零重建");
    }
  }
  bump(current.totals.style, safeKey(keys.style));
  bump(current.totals.theme, safeKey(keys.theme));
  for (const k of keys.layout) bump(current.totals.layout, safeKey(k));
  for (const k of keys.template) bump(current.totals.template, safeKey(k));
  for (const k of keys.chart) bump(current.totals.chart, safeKey(k));
  current.updatedAt = Date.now();
  await fs.mkdir(path.dirname(file), { recursive: true });
  // 原子写：tmp + rename（评审 R2——进程中断不留截断 JSON）
  const tmp = `${file}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(current, null, 2), "utf-8");
  await fs.rename(tmp, file);
}

/** 读取聚合（usage_stats 动作投影） */
export async function readSpecUsage(): Promise<SpecUsageFile> {
  try {
    const file = path.join(resolveAppDataDir(), USAGE_REL);
    const parsed = JSON.parse(await fs.readFile(file, "utf-8")) as SpecUsageFile;
    return { totals: { ...emptyTotals(), ...parsed.totals }, updatedAt: parsed.updatedAt ?? 0 };
  } catch {
    return { totals: emptyTotals(), updatedAt: 0 };
  }
}
