"use client";
/**
 * 看板收藏库客户端状态（headless，自宿主 src/hooks/useDashboards 下沉）：
 * 列表 / 收藏 / 重命名 / 删除 / 活看板刷新 / 模板互转的纯数据 CRUD。
 *
 * **共享桶语义（2026-12-22）**：状态按 `baseUrl|appId` 分桶存放在模块级
 * Map——同一应用的所有消费实例（消息围栏操作条 × N + 侧栏收藏面板）共享同一
 * 份快照：首实例挂载拉取一次列表，其余实例零请求直接读桶；任一实例的收藏/
 * 删除/模板变更即时同步到全部实例（修掉「工具条收藏后侧栏不刷新」与
 * 「每个围栏块各拉一次列表」的 N+1）。跨 key（换应用/baseUrl）天然隔离。
 *
 * 依赖注入（零宿主 import，依赖单向）：宿主是唯一的组合根——
 * - `baseUrl`：看板产物 REST 宿主地址（应用自知：`/api/apps/<id>/dashboards`；
 *   null = 看板能力整体不可用，全部请求短路）；
 * - `authHeaders`：部署令牌请求头（缺省空头）；
 * - `request`：宿主签发的带鉴权请求函数（插件 IIFE 场景：令牌存储归宿主，
 *   提供时优先于裸 fetch，应用不感知鉴权实现）；
 * - `appId`：收藏归属过滤（各应用收藏互不可见）。
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { setPreviewQueryUrl } from "../charts/chartServices";
import type {
  DashboardQuery,
  DashboardRecord,
  DashboardSummary,
} from "./dashboardTypes";
import type { TransformSpec } from "./transforms";

export interface FavoriteDashboardInput {
  dsl: string;
  /** 产物归属应用 id（缺省由服务端补默认应用） */
  appId?: string;
  title?: string;
  prompt?: string;
  sourceNames?: string[];
  origin?: { sessionId?: string; messageId?: string };
  /** 活看板（P2-A）：生成期捕获的直取数查询与组件绑定；缺省 = 纯快照收藏 */
  queries?: DashboardQuery[];
  bindings?: Record<string, string>;
  /** 派生变换绑定（transform 推测 + 一致性验证通过）；键必 ⊆ bindings 键 */
  transforms?: Record<string, TransformSpec>;
}

export type FavoriteResult = { ok: true } | { ok: false; error: string };

/** 活看板刷新结果：成功附最新摘要与 stale 组件列表；失败附归一文案 */
export type DashboardRefreshResult =
  | { ok: true; summary: DashboardSummary; stale: string[] }
  | { ok: false, error: string };

export interface DashboardLibraryDeps {
  /** 看板 REST 宿主基址；null = 看板功能整体不可用（全部请求短路） */
  baseUrl: string | null;
  /** 收藏归属过滤 */
  appId?: string;
  /** 部署令牌请求头（宿主注入；缺省空头） */
  authHeaders?: () => Record<string, string>;
  /**
   * 宿主签发的带鉴权请求函数（插件 IIFE 场景：令牌存储归宿主，应用组件经此
   * 发起请求；提供时优先于裸 fetch，应用不感知鉴权实现）。
   */
  request?: (path: string, init?: RequestInit) => Promise<Response>;
}

/** 错误体归一：优先展开服务端 errors 数组，其次单条 error 文案，兜底状态码文案 */
async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => null);
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (Array.isArray(errors) && errors.every((e) => typeof e === "string")) {
    return errors.join("；");
  }
  const single = (body as { error?: unknown } | null)?.error;
  if (typeof single === "string" && single.length > 0) return single;
  return `${fallback}（${res.status}）`;
}

// ===== 共享桶（模块级，按 baseUrl|appId 分桶） =====

interface LibrarySnapshot {
  summaries: DashboardSummary[];
  loaded: boolean;
}

interface LibraryBucket {
  baseUrl: string | null;
  appId: string | undefined;
  summaries: DashboardSummary[];
  loaded: boolean;
  /** useSyncExternalStore 的稳定快照引用（仅在变更时替换） */
  snapshot: LibrarySnapshot;
  listeners: Set<() => void>;
  /** 由 hook 的 configure effect 注入（首个订阅者挂载时即就绪） */
  dispatch: ((url: string, init?: RequestInit) => Promise<Response>) | null;
  inflight: Promise<void> | null;
  subscribe: (listener: () => void) => () => void;
}

const buckets = new Map<string, LibraryBucket>();

function bucketKey(baseUrl: string | null, appId?: string): string {
  return `${baseUrl ?? ""}|${appId ?? ""}`;
}

function getBucket(baseUrl: string | null, appId?: string): LibraryBucket {
  const key = bucketKey(baseUrl, appId);
  let b = buckets.get(key);
  if (!b) {
    const bucket: LibraryBucket = {
      baseUrl,
      appId,
      summaries: [],
      loaded: false,
      snapshot: { summaries: [], loaded: false },
      listeners: new Set(),
      dispatch: null,
      inflight: null,
      subscribe: (listener) => {
        bucket.listeners.add(listener);
        return () => {
          bucket.listeners.delete(listener);
        };
      },
    };
    b = bucket;
    buckets.set(key, b);
  }
  return b;
}

function emitBucket(b: LibraryBucket): void {
  b.snapshot = { summaries: b.summaries, loaded: b.loaded };
  for (const l of b.listeners) l();
}

function dispatchOf(b: LibraryBucket): (url: string, init?: RequestInit) => Promise<Response> {
  return (
    b.dispatch ??
    ((url, init) => fetch(url, init))
  );
}

/** 拉取收藏列表（可按归属应用过滤）；失败返回 null（调用方静默降级） */
async function bucketFetchSummaries(
  b: LibraryBucket,
  callAppId?: string
): Promise<DashboardSummary[] | null> {
  if (!b.baseUrl) return null;
  try {
    const query = callAppId ? `?appId=${encodeURIComponent(callAppId)}` : "";
    const res = await dispatchOf(b)(`${b.baseUrl}${query}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    const list = (body as { dashboards?: unknown } | null)?.dashboards;
    return Array.isArray(list) ? (list as DashboardSummary[]) : null;
  } catch {
    return null;
  }
}

/** 首次加载（幂等）：loaded 即短路；并发挂载经 inflight 去重为一次请求 */
async function bucketLoad(b: LibraryBucket): Promise<void> {
  if (b.loaded) return;
  if (!b.inflight) {
    b.inflight = (async () => {
      const data = await bucketFetchSummaries(b, b.appId);
      if (data) b.summaries = data;
      b.loaded = true;
      emitBucket(b);
      b.inflight = null;
    })();
  }
  await b.inflight;
}

/** 显式刷新（总是重新拉取；变更操作成功后调用） */
async function bucketRefresh(b: LibraryBucket): Promise<void> {
  const data = await bucketFetchSummaries(b, b.appId);
  if (data) b.summaries = data;
  b.loaded = true;
  emitBucket(b);
}

/** 拉取单条完整记录（含 dsl，预览用）；未知/失败返回 null */
async function bucketGet(b: LibraryBucket, id: string): Promise<DashboardRecord | null> {
  if (!b.baseUrl) return null;
  try {
    const res = await dispatchOf(b)(`${b.baseUrl}/${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    const record = (body as { dashboard?: unknown } | null)?.dashboard;
    return record !== null &&
      typeof record === "object" &&
      typeof (record as DashboardRecord).dsl === "string"
      ? (record as DashboardRecord)
      : null;
  } catch {
    return null;
  }
}

/** 收藏/覆盖收藏；成功后自动刷新列表 */
async function bucketFavorite(
  b: LibraryBucket,
  input: FavoriteDashboardInput
): Promise<FavoriteResult> {
  try {
    if (!b.baseUrl) return { ok: false, error: "看板功能不可用" };
    const res = await dispatchOf(b)(b.baseUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.status === 201) {
      await bucketRefresh(b);
      return { ok: true };
    }
    return {
      ok: false,
      error: await readErrorMessage(res, "收藏失败"),
    };
  } catch {
    return { ok: false, error: "收藏失败：网络错误" };
  }
}

/** 重命名；成功返回 true 并刷新 */
async function bucketRename(b: LibraryBucket, id: string, title: string): Promise<boolean> {
  if (!b.baseUrl) return false;
  try {
    const res = await dispatchOf(b)(`${b.baseUrl}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) return false;
    await bucketRefresh(b);
    return true;
  } catch {
    return false;
  }
}

/** 删除；成功返回 true 并刷新 */
async function bucketRemove(b: LibraryBucket, id: string): Promise<boolean> {
  if (!b.baseUrl) return false;
  try {
    const res = await dispatchOf(b)(`${b.baseUrl}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) return false;
    await bucketRefresh(b);
    return true;
  } catch {
    return false;
  }
}

/**
 * 活看板数据刷新（P2-A）：POST :id/refresh（零 LLM）。
 * 成功回填摘要（dataUpdatedAt 已由服务端更新）并同步列表；stale 为保留旧数据的
 * 组件 statementId 列表（部分过期）。失败：400 静态快照 / 502 数据源不可用 / 其他。
 */
async function bucketRefreshOne(b: LibraryBucket, id: string): Promise<DashboardRefreshResult> {
  if (!b.baseUrl) return { ok: false, error: "看板功能不可用" };
  try {
    const res = await dispatchOf(b)(`${b.baseUrl}/${encodeURIComponent(id)}/refresh`, {
      method: "POST",
    });
    if (!res.ok) {
      return { ok: false, error: await readErrorMessage(res, "刷新失败") };
    }
    const body = (await res.json().catch(() => null)) as {
      dashboard?: DashboardSummary;
      stale?: unknown;
    } | null;
    if (!body || !body.dashboard) {
      return { ok: false, error: "刷新失败：响应缺少看板摘要" };
    }
    const stale = Array.isArray(body.stale)
      ? body.stale.filter((s): s is string => typeof s === "string")
      : [];
    const fresh = body.dashboard;
    b.summaries = b.summaries.map((s) => (s.id === fresh.id ? fresh : s));
    emitBucket(b);
    return { ok: true, summary: fresh, stale };
  } catch {
    return { ok: false, error: "刷新失败：网络错误" };
  }
}

/**
 * 存为模板 / 取消模板（M3-4）：save-as-template 切 template；取消走 update kind=favorite。
 * 成功后原位替换摘要（含 kind/templateMeta）。
 */
async function bucketToggleTemplate(
  b: LibraryBucket,
  id: string
): Promise<{ ok: boolean; error?: string }> {
  if (!b.baseUrl) return { ok: false, error: "看板功能不可用" };
  const current = b.summaries.find((s) => s.id === id);
  try {
    const isTemplate = current?.kind === "template";
    const url = isTemplate
      ? `${b.baseUrl}/${encodeURIComponent(id)}`
      : `${b.baseUrl}/${encodeURIComponent(id)}/save-as-template`;
    const res = await dispatchOf(b)(url, {
      // 取消模板走 PUT 合并 update（kind=favorite 即显式清空 templateMeta）
      method: isTemplate ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      ...(isTemplate ? { body: JSON.stringify({ kind: "favorite" }) } : { body: "{}" }),
    });
    const body = (await res.json().catch(() => null)) as {
      dashboard?: DashboardSummary;
      error?: string;
      errors?: string[];
    } | null;
    if (!res.ok || !body?.dashboard) {
      return { ok: false, error: body?.error ?? body?.errors?.join("；") ?? "操作失败" };
    }
    b.summaries = b.summaries.map((s) => (s.id === id ? body.dashboard! : s));
    emitBucket(b);
    return { ok: true };
  } catch {
    return { ok: false, error: "网络错误" };
  }
}

/** 用模板新建（M3-4）：from-template 换源重绑定 → 新看板入列表头部 */
async function bucketCreateFromTemplate(
  b: LibraryBucket,
  templateId: string,
  targetSourceId: string
): Promise<{ ok: boolean; error?: string; newId?: string }> {
  if (!b.baseUrl) return { ok: false, error: "看板功能不可用" };
  try {
    const res = await dispatchOf(b)(`${b.baseUrl}/from-template`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, targetSourceId }),
    });
    const body = (await res.json().catch(() => null)) as {
      dashboard?: DashboardSummary;
      error?: string;
    } | null;
    if (!res.ok || !body?.dashboard) {
      return { ok: false, error: body?.error ?? "用模板新建失败" };
    }
    b.summaries = [body.dashboard!, ...b.summaries];
    emitBucket(b);
    return { ok: true, newId: body.dashboard.id };
  } catch {
    return { ok: false, error: "网络错误" };
  }
}

/** 测试专用：清空全部共享桶（同 key 用例间隔离） */
export function resetDashboardLibraryForTesting(): void {
  buckets.clear();
}

export function useDashboardLibrary({
  baseUrl,
  appId,
  authHeaders,
  request,
}: DashboardLibraryDeps) {
  const bucket = getBucket(baseUrl, appId);

  /** 统一请求出口：宿主 request 优先（自带鉴权），否则裸 fetch + authHeaders */
  const dispatch = useCallback(
    (url: string, init?: RequestInit): Promise<Response> => {
      if (request) return request(url, init);
      const headers = new Headers(init?.headers);
      const extra = authHeaders ? authHeaders() : {};
      for (const [k, v] of Object.entries(extra)) {
        if (!headers.has(k)) headers.set(k, v);
      }
      return fetch(url, { ...init, headers });
    },
    [request, authHeaders]
  );

  // 注入请求出口（configure 先于 load effect 执行——effect 按声明顺序跑）
  useEffect(() => {
    bucket.dispatch = dispatch;
  }, [bucket, dispatch]);

  // 筛选联动物化端点注入（图表组件包消费；宿主解析就绪后生效）
  useEffect(() => {
    if (!baseUrl) return;
    setPreviewQueryUrl(`${baseUrl}/preview-query`);
  }, [baseUrl]);

  // 首次加载（共享桶幂等：同 key 多实例只发一次请求）
  useEffect(() => {
    void bucketLoad(bucket);
  }, [bucket]);

  const snapshot = useSyncExternalStore(
    bucket.subscribe,
    () => bucket.snapshot,
    () => bucket.snapshot
  );

  return {
    summaries: snapshot.summaries,
    loaded: snapshot.loaded,
    refresh: () => bucketRefresh(bucket),
    get: (id: string) => bucketGet(bucket, id),
    favorite: (input: FavoriteDashboardInput) => bucketFavorite(bucket, input),
    rename: (id: string, title: string) => bucketRename(bucket, id, title),
    remove: (id: string) => bucketRemove(bucket, id),
    refreshOne: (id: string) => bucketRefreshOne(bucket, id),
    toggleTemplate: (id: string) => bucketToggleTemplate(bucket, id),
    createFromTemplate: (templateId: string, targetSourceId: string) =>
      bucketCreateFromTemplate(bucket, templateId, targetSourceId),
  };
}
