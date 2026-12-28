/**
 * deck 三件套存储层（评审 C5 依赖方向收敛）：三件套分组读取自 dispatchAction
 * 下沉至本模块——deck 存储能力 ≠ 动作分发能力；dispatchAction 与
 * artifactProtocol 同层引用。
 */
import fs from "node:fs/promises";
import path from "node:path";
import type { Dirent } from "node:fs";
import { assertPathWithinWorkspace } from "@ginkgolab/app-sdk/fs-guard";
import { DECKS_DIR } from "../pptSpec";
import { readPageRegenLock } from "./pageRegen";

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
  const decksDirAbs = await assertPathWithinWorkspace(workspaceDir, normalizedDir);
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
