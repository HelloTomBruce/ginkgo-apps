import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  DashboardOrigin,
  DashboardRecord,
  DashboardSummary,
} from "@ginkgolab/app-analytics/isomorphic";
import {
  DEFAULT_DASHBOARD_APP_ID,
  ID_RE,
  APP_ID_RE,
  deriveDashboardTitle,
  isRecord,
  mergeLiveFields,
  toSummary,
  validateDashboardFields,
  type DashboardWriteInput,
} from "./dashboardSchema";

/**
 * 看板收藏存储的 IO 实现层（Phase 1 / T1.3 三拆）：
 * createDashboardStore 工厂——每条收藏 = data/dashboards/<id>.json 一个文件
 * （不可变值对象，重建即整体替换）。目录内坏 JSON 静默跳过；重复收藏依据
 * origin.messageId upsert 覆盖；列表只回摘要。
 * 纯校验与合并语义见 dashboardSchema.ts；应用级单例见 dashboardStore.ts。
 */
export interface DashboardStore {
  /** 摘要列表（updatedAt 降序；坏文件静默跳过；可按归属应用过滤） */
  list(filter?: { appId?: string }): Promise<DashboardSummary[]>;
  /** 详情（含 dsl）；未知/坏文件返回 null */
  get(id: string): Promise<DashboardRecord | null>;
  /** 收藏/覆盖收藏：dsl 必填；同 origin.messageId 命中已有记录则覆盖更新（活看板字段整体替换） */
  upsert(
    body: DashboardWriteInput,
  ): Promise<{ ok: true; record: DashboardRecord } | { ok: false; status: 400 | 413; errors: string[] }>;
  /** 局部更新：title / dsl / prompt / sourceNames / origin / queries / bindings / dataUpdatedAt 至少一项 */
  update(
    id: string,
    body: DashboardWriteInput,
  ): Promise<
    { ok: true; record: DashboardRecord } | { ok: false; status: 400 | 404 | 413; errors: string[] }
  >;
  /** 删除；不存在返回 false */
  remove(id: string): Promise<boolean>;
}

export function createDashboardStore(opts: {
  /** 目录字面量，或惰性求值函数（模块级单例应传函数，避免早于存储根引导固化路径） */
  dir: string | (() => string);
}): DashboardStore {
  let resolvedDir: string | null = null;
  const dir = (): string => {
    if (resolvedDir === null) {
      resolvedDir = typeof opts.dir === "function" ? opts.dir() : opts.dir;
    }
    return resolvedDir;
  };
  const fileFor = (id: string) => path.join(dir(), `${id}.json`);

  /** 严格 id 白名单（防路径穿越；id 一律由本存储层生成） */
  const isValidId = (id: string) => ID_RE.test(id);

  async function readRecord(fileName: string): Promise<DashboardRecord | null> {
    try {
      const raw = await fs.readFile(path.join(dir(), fileName), "utf-8");
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) return null;
      // 形态校验：缺关键字段或类型不对按坏文件跳过
      if (
        typeof parsed.id !== "string" ||
        typeof parsed.title !== "string" ||
        typeof parsed.dsl !== "string" ||
        typeof parsed.createdAt !== "number" ||
        typeof parsed.updatedAt !== "number"
      ) {
        return null;
      }
      const record = parsed as unknown as DashboardRecord;
      // 读时归一：存量记录无 appId（平台化前全站共享库），补默认应用归属
      if (typeof record.appId !== "string" || !APP_ID_RE.test(record.appId)) {
        record.appId = DEFAULT_DASHBOARD_APP_ID;
      }
      return record;
    } catch {
      return null;
    }
  }

  async function readAll(): Promise<DashboardRecord[]> {
    let names: string[];
    try {
      names = await fs.readdir(dir());
    } catch {
      return [];
    }
    const records = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readRecord(n)));
    return records.filter((r): r is DashboardRecord => r !== null);
  }

  async function writeRecord(record: DashboardRecord): Promise<void> {
    await fs.mkdir(dir(), { recursive: true });
    await fs.writeFile(fileFor(record.id), JSON.stringify(record, null, 2), "utf-8");
  }

  /**
   * origin.messageId → dashboard id 内存索引：upsert 覆盖判定的 O(1) 通道
   * （替代每次全目录扫描）。首次使用惰性构建；写路径同步维护。
   * 假设：所有写经本实例（应用单例），进程外改文件后重启即可自愈。
   */
  let messageIdIndex: Map<string, string> | null = null;
  const indexByMessageId = async (): Promise<Map<string, string>> => {
    if (messageIdIndex === null) {
      messageIdIndex = new Map();
      for (const r of await readAll()) {
        if (r.origin?.messageId) messageIdIndex.set(r.origin.messageId, r.id);
      }
    }
    return messageIdIndex;
  };
  const reindexOrigin = (
    prev: DashboardOrigin | undefined,
    next: DashboardOrigin | undefined,
    id: string,
  ): void => {
    if (messageIdIndex === null) return; // 索引未构建无需维护（下次构建即准确）
    if (prev?.messageId && prev.messageId !== next?.messageId) {
      messageIdIndex.delete(prev.messageId);
    }
    if (next?.messageId) messageIdIndex.set(next.messageId, id);
  };

  return {
    async list(filter) {
      const records = await readAll();
      records.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
      const filtered = filter?.appId ? records.filter((r) => r.appId === filter.appId) : records;
      return filtered.map(toSummary);
    },

    async get(id) {
      if (!isValidId(id)) return null;
      return readRecord(`${id}.json`);
    },

    async upsert(body) {
      const verdict = validateDashboardFields(body);
      if (!verdict.ok) return verdict;
      const fields = verdict.value;
      if (fields.dsl === undefined) {
        return { ok: false, status: 400, errors: ["dsl 不能为空"] };
      }

      const now = Date.now();
      let existing: DashboardRecord | null = null;
      const messageId = fields.origin?.messageId;
      if (messageId) {
        const index = await indexByMessageId();
        const hitId = index.get(messageId);
        existing = hitId ? ((await readRecord(`${hitId}.json`)) ?? null) : null;
      }

      if (existing) {
        // 覆盖更新：保 id/createdAt 与（可能已重命名的）标题；显式字段覆盖
        // 活看板字段：收藏覆盖时捕获结果整体替换（空 = 清空），引用完整性按合并后判定
        const live = mergeLiveFields(existing, fields, now);
        if (!live.ok) return { ok: false, status: 400, errors: live.errors };
        const record: DashboardRecord = {
          ...existing,
          // 归属应用不可变更（收藏覆盖发生在同一应用的会话内）
          ...(fields.appId !== undefined ? { appId: fields.appId } : {}),
          dsl: fields.dsl,
          ...(fields.title !== undefined ? { title: fields.title } : {}),
          ...(fields.prompt !== undefined ? { prompt: fields.prompt } : {}),
          ...(fields.sourceNames !== undefined ? { sourceNames: fields.sourceNames } : {}),
          ...(fields.origin !== undefined ? { origin: fields.origin } : {}),
          ...(live.queries !== undefined ? { queries: live.queries } : {}),
          ...(live.bindings !== undefined ? { bindings: live.bindings } : {}),
          ...(live.transforms !== undefined ? { transforms: live.transforms } : {}),
          ...(live.dataUpdatedAt !== undefined ? { dataUpdatedAt: live.dataUpdatedAt } : {}),
          updatedAt: now,
        };
        // 清空语义：合并结果无对应字段时显式剔除（避免残留旧值）
        if (live.queries === undefined) delete record.queries;
        if (live.bindings === undefined) delete record.bindings;
        if (live.transforms === undefined) delete record.transforms;
        if (live.dataUpdatedAt === undefined) delete record.dataUpdatedAt;
        reindexOrigin(existing.origin, record.origin, record.id);
        await writeRecord(record);
        return { ok: true, record };
      }

      const live = mergeLiveFields(null, fields, now);
      if (!live.ok) return { ok: false, status: 400, errors: live.errors };
      const record: DashboardRecord = {
        id: `dash_${crypto.randomBytes(4).toString("hex")}`,
        appId: fields.appId ?? DEFAULT_DASHBOARD_APP_ID,
        title: fields.title ?? deriveDashboardTitle(fields.prompt) ?? "未命名看板",
        dsl: fields.dsl,
        ...(fields.kind !== undefined ? { kind: fields.kind } : {}),
        ...(fields.templateMeta !== undefined ? { templateMeta: fields.templateMeta } : {}),
        ...(fields.prompt !== undefined ? { prompt: fields.prompt } : {}),
        ...(fields.sourceNames !== undefined ? { sourceNames: fields.sourceNames } : {}),
        ...(fields.origin !== undefined ? { origin: fields.origin } : {}),
        ...(live.queries !== undefined ? { queries: live.queries } : {}),
        ...(live.bindings !== undefined ? { bindings: live.bindings } : {}),
        ...(live.transforms !== undefined ? { transforms: live.transforms } : {}),
        ...(live.dataUpdatedAt !== undefined ? { dataUpdatedAt: live.dataUpdatedAt } : {}),
        createdAt: now,
        updatedAt: now,
      };
      reindexOrigin(undefined, record.origin, record.id);
      await writeRecord(record);
      return { ok: true, record };
    },

    async update(id, body) {
      if (!isValidId(id)) {
        return { ok: false, status: 404, errors: [`看板不存在: ${id}`] };
      }
      const existing = await readRecord(`${id}.json`);
      if (!existing) {
        return { ok: false, status: 404, errors: [`看板不存在: ${id}`] };
      }
      const verdict = validateDashboardFields(body);
      if (!verdict.ok) return verdict;
      const fields = verdict.value;
      if (
        fields.kind === undefined &&
        fields.templateMeta === undefined &&
        fields.dsl === undefined &&
        fields.title === undefined &&
        fields.prompt === undefined &&
        fields.sourceNames === undefined &&
        fields.origin === undefined &&
        fields.queries === undefined &&
        fields.bindings === undefined &&
        fields.transforms === undefined &&
        fields.dataUpdatedAt === undefined
      ) {
        return { ok: false, status: 400, errors: ["无可更新字段"] };
      }

      // 活看板字段按合并后记录复核引用完整性；dataUpdatedAt 缺省保留旧值
      const live = mergeLiveFields(existing, fields, existing.dataUpdatedAt ?? 0);
      if (!live.ok) return { ok: false, status: 400, errors: live.errors };
      const record: DashboardRecord = {
        ...existing,
        ...(fields.kind !== undefined ? { kind: fields.kind } : {}),
        // kind 归位 favorite 即模板退役：显式清空 templateMeta（无残留）
        ...(fields.kind === "favorite" ? { templateMeta: undefined } : {}),
        ...(fields.templateMeta !== undefined ? { templateMeta: fields.templateMeta } : {}),
        ...(fields.dsl !== undefined ? { dsl: fields.dsl } : {}),
        ...(fields.title !== undefined ? { title: fields.title } : {}),
        ...(fields.prompt !== undefined ? { prompt: fields.prompt } : {}),
        ...(fields.sourceNames !== undefined ? { sourceNames: fields.sourceNames } : {}),
        ...(fields.origin !== undefined ? { origin: fields.origin } : {}),
        ...(live.queries !== undefined ? { queries: live.queries } : {}),
        ...(live.bindings !== undefined ? { bindings: live.bindings } : {}),
        ...(live.transforms !== undefined ? { transforms: live.transforms } : {}),
        ...(live.dataUpdatedAt !== undefined ? { dataUpdatedAt: live.dataUpdatedAt } : {}),
        updatedAt: Date.now(),
      };
      if (live.queries === undefined) delete record.queries;
      if (live.bindings === undefined) delete record.bindings;
      if (live.transforms === undefined) delete record.transforms;
      if (live.dataUpdatedAt === undefined) delete record.dataUpdatedAt;
      reindexOrigin(existing.origin, record.origin, record.id);
      await writeRecord(record);
      return { ok: true, record };
    },

    async remove(id) {
      if (!isValidId(id)) return false;
      const record = await readRecord(`${id}.json`);
      try {
        await fs.unlink(fileFor(id));
        if (record?.origin?.messageId && messageIdIndex) {
          messageIdIndex.delete(record.origin.messageId);
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}
