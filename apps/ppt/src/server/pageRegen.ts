import fs from "node:fs/promises";
import path from "node:path";
import { DECKS_DIR } from "../pptSpec";

/**
 * 页级重生成不变性守卫（plan-ppt.md Task 4）。
 *
 * 修订场景「重做第 N 页」过去只靠 prompt 软规则约束意图；本模块把约束
 * 机械化：page_regen_start 时对非目标页做 canonical JSON 快照（锁文件），
 * page_regen_verify 时逐页比对——除目标页外内容 diff 必须为零，违反即红
 * （verify 返回 ok:false + 违规页清单，锁保留供修复后重验；验证通过才
 * 消费锁）。
 *
 * 锁文件：<DECKS_DIR>/<deckId>.regen-lock.json（与 spec 同目录，deck_status
 * 扫描按 .spec.json 后缀过滤，不受杂音文件影响）。损坏/缺失锁 → null
 * （守卫降级为未激活，不阻塞常规编辑流）。
 *
 * canonical：JSON.parse → JSON.stringify（键序继承自 parse，双侧同构化后
 * 逐字节可比）。
 */

export interface PageRegenLock {
  deckId: string;
  /** 目标页（1-based，与对话语义一致） */
  page: number;
  total: number;
  /** 非目标页快照：键 = 1-based 页码字符串，值 = canonical JSON */
  expect: Record<string, string>;
  startedAt: number;
}

export type PageRegenVerifyResult =
  | { ok: true; page: number; total: number }
  | { ok: false; page: number; total: number; violations: number[]; detail: string };

const DECK_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function assertDeckId(deckId: string): void {
  if (!DECK_ID_RE.test(deckId) || deckId.includes("..")) {
    throw new Error("deckId 非法（仅字母数字与 .-_，禁止路径穿越）");
  }
}

function lockPath(workspaceDir: string, deckId: string): string {
  return path.join(workspaceDir, DECKS_DIR, `${deckId}.regen-lock.json`);
}

function specPath(workspaceDir: string, deckId: string): string {
  return path.join(workspaceDir, DECKS_DIR, `${deckId}.spec.json`);
}

/** 读 spec 的 pages（缺失/无 pages 抛错——无页即无可重做） */
async function readSpecPages(workspaceDir: string, deckId: string): Promise<unknown[]> {
  const raw = await fs.readFile(specPath(workspaceDir, deckId), "utf-8");
  const rec = JSON.parse(raw) as { pages?: unknown };
  if (!Array.isArray(rec.pages) || rec.pages.length < 1) {
    throw new Error("deck spec 无 pages（无可重做页）");
  }
  return rec.pages;
}

/** 锁文件宽容读（损坏 → null：守卫未激活语义） */
export async function readPageRegenLock(workspaceDir: string, deckId: string): Promise<PageRegenLock | null> {
  assertDeckId(deckId);
  try {
    const raw = await fs.readFile(lockPath(workspaceDir, deckId), "utf-8");
    const parsed = JSON.parse(raw) as PageRegenLock;
    if (!parsed || typeof parsed !== "object" || !Number.isInteger(parsed.page)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * 声明页级重生成：快照非目标页并落锁。page 超范围/无效即抛错（网关转
 * toolFailure）。重复 start 覆盖旧锁（以最新声明为准）。
 */
export async function startPageRegen(
  workspaceDir: string,
  deckId: string,
  page: number,
): Promise<PageRegenLock> {
  assertDeckId(deckId);
  if (!Number.isInteger(page) || page < 1) throw new Error("page 必须为正整数（1-based）");
  const pages = await readSpecPages(workspaceDir, deckId);
  if (page > pages.length) {
    throw new Error(`page 超出范围：deck 共 ${pages.length} 页，收到第 ${page} 页`);
  }
  const expect: Record<string, string> = {};
  pages.forEach((p, i) => {
    if (i !== page - 1) expect[String(i + 1)] = JSON.stringify(p);
  });
  const lock: PageRegenLock = { deckId, page, total: pages.length, expect, startedAt: Date.now() };
  await fs.mkdir(path.join(workspaceDir, DECKS_DIR), { recursive: true });
  await fs.writeFile(lockPath(workspaceDir, deckId), JSON.stringify(lock, null, 2), "utf-8");
  return lock;
}

/**
 * 不变性校验（违反即红）：除目标页外逐页比对快照。通过 → 消费锁并返回
 * ok；违反 → 锁保留（修复后重验），返回违规页清单。页数漂移视为全体
 * 非目标页违规（结构破坏）。
 */
export async function verifyPageRegen(workspaceDir: string, deckId: string): Promise<PageRegenVerifyResult> {
  assertDeckId(deckId);
  const lock = await readPageRegenLock(workspaceDir, deckId);
  if (!lock) throw new Error("无进行中的页级重生成（先调用 page_regen_start 声明目标页）");
  const pages = await readSpecPages(workspaceDir, deckId);
  const page = lock.page;
  const total = pages.length;
  const base = { page, total };

  if (total !== lock.total) {
    const violations = Object.keys(lock.expect).map(Number);
    return {
      ok: false,
      ...base,
      violations,
      detail: `页数漂移：锁定时 ${lock.total} 页，现 ${total} 页——页级重生成不得增删页`,
    };
  }
  const violations: number[] = [];
  for (const [idx, expected] of Object.entries(lock.expect)) {
    const i = Number(idx) - 1;
    if (JSON.stringify(pages[i]) !== expected) violations.push(Number(idx));
  }
  if (violations.length > 0) {
    return {
      ok: false,
      ...base,
      violations,
      detail: `不变性违反：第 ${violations.join("、")} 页在重生成期间被改动（仅允许改第 ${page} 页）`,
    };
  }
  await fs.rm(lockPath(workspaceDir, deckId), { force: true });
  return { ok: true, ...base };
}

/** 取消页级重生成（幂等：无锁也成功） */
export async function cancelPageRegen(workspaceDir: string, deckId: string): Promise<void> {
  assertDeckId(deckId);
  await fs.rm(lockPath(workspaceDir, deckId), { force: true });
}
