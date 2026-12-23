"use client";

/**
 * 看板工作集客户端（工作台激活 M3）：
 * 经宿主工作区文件 API（GET /api/workspace，鉴权 request 通道）列目录与读文件——
 * `<sandboxDir>/dashboards/<id>.dash.json` 是工具落盘的会话工作集真源
 * （见 tasks/plan-analytics-workbench.md §1/§3）。
 */

import type { DashboardRecord } from "@ginkgolab/app-analytics/isomorphic";

export const DASH_DIR = "dashboards";
export const DASH_EXT = ".dash.json";

export interface WorksetItem {
  id: string;
  path: string;
  updatedAt: number;
}

interface WorkbenchFileItem {
  name: string;
  path: string;
  type: string;
  updatedAt: number;
}

type AuthedRequest = (path: string, init?: RequestInit) => Promise<Response>;

/** 列工作集（宿主文件树过滤 dashboards/*.dash.json；updatedAt 降序） */
export async function listWorkset(
  request: AuthedRequest,
  opts: { appId?: string; sessionId?: string },
): Promise<WorksetItem[]> {
  const params = new URLSearchParams({
    appId: opts.appId || "analytics",
    sessionId: opts.sessionId || "default",
  });
  const res = await request(`/api/workspace?${params}`);
  if (!res.ok) return [];
  const body = (await res.json().catch(() => null)) as { files?: WorkbenchFileItem[] } | null;
  const items = (body?.files ?? [])
    .filter(
      (f) =>
        f.type === "file" &&
        f.path.startsWith(`${DASH_DIR}/`) &&
        f.path.endsWith(DASH_EXT),
    )
    .map((f) => ({
      id: f.name.slice(0, -DASH_EXT.length),
      path: f.path,
      updatedAt: f.updatedAt,
    }));
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  return items;
}

/** 读单个工作集看板（含 DSL）；坏 JSON/不存在返回 null */
export async function readWorksetDashboard(
  request: AuthedRequest,
  opts: { appId?: string; sessionId?: string },
  item: Pick<WorksetItem, "path">,
): Promise<DashboardRecord | null> {
  const params = new URLSearchParams({
    appId: opts.appId || "analytics",
    sessionId: opts.sessionId || "default",
    filePath: item.path,
  });
  const res = await request(`/api/workspace?${params}`);
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { content?: string } | null;
  if (typeof body?.content !== "string") return null;
  try {
    const parsed = JSON.parse(body.content) as DashboardRecord;
    return typeof parsed.dsl === "string" ? parsed : null;
  } catch {
    return null;
  }
}

