import fs from "node:fs/promises";
import path from "node:path";

/**
 * 大纲 ↔ spec 对齐守卫（plan-ppt.md Task 2）。
 *
 * 背景：规划模式确认的叙事大纲（逐页大纲表）与执行档落盘的 spec 页清单之间
 * 无校验——多轮对话后页数/章节结构漂移无人发现，填充完才发现大纲走样返工
 * 成本高。本模块提供对齐检查：validate_deck 附带对齐结果（漂移提醒不阻塞，
 * 「以哪边为准」交用户裁决——大纲守卫是增强面不是门禁）。
 *
 * 落盘形态：规划确认后由执行档首步把已确认大纲写入 decks/outline.json
 * （prompt 规则驱动；plan 档只读无法写盘）。文件缺失/损坏 = 无大纲 → 静默跳过
 * （用户跳过规划档直出属合法路径，不阻塞）。
 *
 * 对齐语义：
 * - 页数：spec 页数 ≠ 大纲页数 → drift（附两计数）
 * - 章节覆盖：大纲中 section 类页的标题须在 spec 的 section 页标题中出现
 *   （大小写不敏感、双向包含任一即覆盖）；缺失 → drift 附缺失清单
 * - 都满足 → aligned
 */
export interface OutlinePage {
  layout?: string;
  title?: string;
}

export interface OutlineFile {
  pages?: OutlinePage[];
}

export type OutlineAlignment =
  | { status: "no-outline" }
  | { status: "aligned"; outlinePages: number; specPages: number }
  | {
      status: "drift";
      outlinePages: number;
      specPages: number;
      missingSectionTitles: string[];
      note: string;
    };

/** 读取大纲文件（decks/outline.json）；缺失/损坏 → null（静默跳过语义） */
export async function readOutline(sandboxDir: string): Promise<OutlineFile | null> {
  try {
    const raw = await fs.readFile(path.join(sandboxDir, "decks", "outline.json"), "utf-8");
    const parsed = JSON.parse(raw) as OutlineFile;
    return parsed && Array.isArray(parsed.pages) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeTitle(t: string | undefined): string {
  return (t ?? "").trim().toLowerCase();
}

/** 章节覆盖检查：大纲 section 标题在 spec 页标题中出现（双向包含任一即覆盖） */
export function missingSectionTitles(
  outline: OutlinePage[],
  specPages: Array<{ layout?: string; title?: string }>,
): string[] {
  const specTitles = specPages.map((p) => normalizeTitle(p.title)).filter(Boolean);
  const outlineSections = outline
    .filter((p) => (p.layout ?? "").toLowerCase() === "section")
    .map((p) => normalizeTitle(p.title))
    .filter(Boolean);
  return outlineSections.filter(
    (t) => !specTitles.some((specTitle) => specTitle.includes(t) || t.includes(specTitle)),
  );
}

/**
 * 对齐检查（纯函数）：spec 页清单 vs 已确认大纲。
 * @param outlinePages 已确认大纲的页清单；null = 无大纲（静默跳过）
 */
export function checkOutlineAlignment(
  outlinePages: OutlinePage[] | null,
  specPages: Array<{ layout?: string; title?: string }>,
): OutlineAlignment {
  if (!outlinePages || outlinePages.length === 0) return { status: "no-outline" };
  const specCount = specPages.length;
  const outlineCount = outlinePages.length;
  if (specCount !== outlineCount) {
    return {
      status: "drift",
      outlinePages: outlineCount,
      specPages: specCount,
      missingSectionTitles: [],
      note: `大纲与 spec 漂移（页数）：大纲 ${outlineCount} 页 / spec ${specCount} 页`,
    };
  }
  // 页数一致时再查章节标题覆盖（outline 的 section 标题须在 spec 标题中出现）
  const specTitles = specPages.map((p) => normalizeTitle(p.title)).filter(Boolean);
  const outlineSections = outlinePages
    .filter((p) => (p.layout ?? "").toLowerCase() === "section")
    .map((p) => normalizeTitle(p.title))
    .filter(Boolean);
  const missing = outlineSections.filter(
    (t) => !specTitles.some((specTitle) => specTitle.includes(t) || t.includes(specTitle)),
  );
  if (missing.length > 0) {
    return {
      status: "drift",
      outlinePages: outlineCount,
      specPages: specCount,
      missingSectionTitles: missing,
      note: `大纲与 spec 漂移（章节）：大纲章节标题未在 spec 中出现——${missing.join("、")}`,
    };
  }
  return { status: "aligned", outlinePages: outlineCount, specPages: specCount };
}
