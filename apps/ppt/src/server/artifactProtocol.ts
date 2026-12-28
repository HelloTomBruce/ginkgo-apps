/**
 * 产物协议（工作台激活 P1，对齐 analytics 产物域模式）：
 * - listArtifacts：decks/ 三件套目录 → AppArtifactItem 投影（宿主产物面板/
 *   徽章计数等平台级消费）
 * - refreshArtifact：**compute-only**——从 spec 重算自包含 HTML（零 LLM、
 *   零落盘），payload 交给平台路由持久化
 *
 * 会话域解析：refreshArtifact 入参只有 artifactId，沙箱位置经
 * sessionWorkspaces 注册表解析（artifactId 编码会话前缀，见 ARTIFACT_ID）。
 * 分发动作名常量见 actions.ts。
 */
import fs from "node:fs/promises";
import type { AppWorkspaceContext } from "@ginkgolab/app-sdk";
import { DECKS_DIR } from "../pptSpec";
import { assertPathWithinWorkspace } from "@ginkgolab/app-sdk/fs-guard";
import { readDeckStatus } from "./deckStatus";
import { expandTemplates, validateSlideSpec, type SlideSpec } from "../pptSpec";
import { resolveDiagramAssets, resolveImageAssets } from "./compileDeck";
import { renderDeckHtml } from "./deckHtml";
import { resolveSessionWorkspace } from "./sessionWorkspaces";

/** 产物 id：`<sessionId>:<deckId>`（会话前缀使 refreshArtifact 可解析沙箱；
 * 两段均不含冒号——sessionId 为 sess_xxx，deckId 经 deckSlug 收敛） */
export function artifactIdOf(sessionId: string | undefined, deckId: string): string {
  return `${sessionId ?? "default"}:${deckId}`;
}

/** 解析产物 id；形态非法返回 null */
export function parseArtifactId(artifactId: string): { sessionId: string; deckId: string } | null {
  const idx = artifactId.indexOf(":");
  if (idx <= 0 || idx === artifactId.length - 1) return null;
  const sessionId = artifactId.slice(0, idx);
  const deckId = artifactId.slice(idx + 1);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(deckId) || deckId.includes("..")) return null;
  return { sessionId, deckId };
}

interface DeckSpecMeta {
  spec: SlideSpec;
  title: string;
}

/** 读单个 deck spec（校验 + 模板展开）；坏文件返回 null */
async function readDeckSpec(sandboxDir: string, deckId: string): Promise<DeckSpecMeta | null> {
  try {
    const safe = await assertPathWithinWorkspace(sandboxDir, `${DECKS_DIR}/${deckId}.spec.json`);
    const parsed: unknown = JSON.parse(await fs.readFile(safe, "utf-8"));
    const verdict = validateSlideSpec(parsed);
    if (!verdict.ok) return null;
    const spec = expandTemplates(verdict.spec);
    return { spec, title: spec.meta.title || deckId };
  } catch {
    return null;
  }
}

/** 产物列表：decks 目录 → AppArtifactItem 投影（只列有 spec 的 deck——spec 是
 * 真源，孤立 html/pptx 不成资产） */
export async function listArtifacts(
  ctx: AppWorkspaceContext,
): Promise<Array<{ id: string; name: string; type: string; path: string; updatedAt: number }>> {
  const status = await readDeckStatus(ctx.sandboxDir);
  const items = [];
  for (const deck of status.decks) {
    if (!deck.spec) continue; // 无 spec = 无真源（半成品产物不进资产面）
    const meta = await readDeckSpec(ctx.sandboxDir, deck.deckId);
    items.push({
      id: artifactIdOf(ctx.sessionId, deck.deckId),
      name: meta?.title ?? deck.deckId,
      type: "deck",
      path: deck.spec.path,
      updatedAt: deck.spec.updatedAt,
    });
  }
  return items;
}

/**
 * 活产物刷新（compute-only）：spec → 重算自包含 HTML 字符串。
 * 配图缺失容忍（占位框兜底，评审口径：部分资产退化不阻断刷新）；
 * diagram 页缺失按编译器同一纪律抛错（不静默产出半成品）。
 */
export async function refreshArtifact(input: {
  artifactId: string;
}): Promise<
  { ok: true; payload: string; dataUpdatedAt: number } | { ok: false; reason: string; error?: string }
> {
  const parsed = parseArtifactId(input.artifactId);
  if (!parsed) {
    return { ok: false, reason: "not-found", error: `产物 id 形态非法: ${input.artifactId}` };
  }
  const sandboxDir = resolveSessionWorkspace(parsed.sessionId);
  if (!sandboxDir) {
    return {
      ok: false,
      reason: "not-found",
      error: `会话工作区未注册: ${parsed.sessionId}（本会话未携带沙箱上下文）`,
    };
  }
  const meta = await readDeckSpec(sandboxDir, parsed.deckId);
  if (!meta) {
    return { ok: false, reason: "not-found", error: `deck spec 不存在或校验失败: ${parsed.deckId}` };
  }
  try {
    const assets = await resolveImageAssets(meta.spec, sandboxDir, { tolerateMissing: true });
    const diagrams = await resolveDiagramAssets(meta.spec, sandboxDir);
    const payload = renderDeckHtml(meta.spec, assets, diagrams);
    return { ok: true, payload, dataUpdatedAt: Date.now() };
  } catch (err) {
    return {
      ok: false,
      reason: "replay-failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
