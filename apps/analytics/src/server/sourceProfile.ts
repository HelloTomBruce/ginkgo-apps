import fs from "node:fs/promises";
import path from "node:path";
import type { AppPresetQuery } from "@ginkgolab/app-sdk";
import type { DynamicSourceConfig, McpConnection } from "@ginkgolab/datasources";
import { assertReadOnlySql } from "@ginkgolab/datasources/sqlGuard";
import { parseMcpToolResult } from "@ginkgolab/datasources/parseToolResult";
import { extractQueryRows } from "@ginkgolab/app-analytics/isomorphic";
import { resolveAnalyticsStorageDirs } from "./storage";

/**
 * 数据源画像（plan.md Task 11a：画像数据面）。
 *
 * 目的：帮用户跨出「不知道能问什么」的第一步——每个启用源一张画像卡
 * （行数量级 / 时间字段跨度 / 枚举字段 top 分布），同时给动态推荐问题供料
 * （推荐面 11b 另行交付）。
 *
 * 安全面：全部查询经 assertReadOnlySql（与刷新重放同款词法守卫），且只允许
 * 聚合形态（COUNT / MIN / MAX / GROUP BY + LIMIT）——不拉全量行；标识符只放行
 * 严格字符集且不加引号（方言无关），超集字符一律跳过该项（降级不报错）。
 *
 * 降级纪律（对齐 schemaDigest 读卡失败语义）：任一子查询失败只丢该项并记
 * degraded 说明，绝不让画像失败冒泡到提问主链路；源不可用回退最近一次
 * 陈旧缓存（若有）。
 *
 * 缓存：data/source-profiles/<sourceId>.json，TTL 内直接复用（画像变更前
 * 不重复算）；无注入直读时读旧缓存的概率由 TTL 界定。
 */

/** 画像缓存有效期：TTL 内不重复取数 */
export const PROFILE_TTL_MS = 60 * 60 * 1000;
/** 单源最多画像表数（画像卡是概览面，不是全量目录） */
export const TABLES_PER_PROFILE = 3;
/** 单表最多枚举字段数（控制取数面） */
export const ENUM_FIELDS_PER_TABLE = 2;
/** 标识符白名单：不加引号的前提（含 CJK 表/列名；命中失败即跳过该项） */
const IDENT_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]+$/;
/** 时间字段名启发式 */
const TIME_FIELD_RE = /(date|time|month|week|day|_at$|创建|时间|日期)/i;
/** 枚举字段名启发式（低基数分类维度的常见命名） */
const ENUM_FIELD_RE =
  /(status|state|type|category|channel|level|region|city|kind|grade|group|tag|stage|priority)/i;
/** 字符串类类型启发式（枚举分布只看字符列，数值列 GROUP BY 无意义） */
const STRING_TYPE_RE = /(char|text|enum|string|varchar)/i;
/** 表名 / 列名提取的常见字段名（不同引擎 describe 形态不一，防御性读取） */
const NAME_KEYS = [
  "name",
  "table_name",
  "tableName",
  "table",
  "column_name",
  "columnName",
  "column",
  "field",
];
const TYPE_KEYS = ["type", "data_type", "dataType", "column_type", "columnType"];

export interface ProfileGateway {
  get(id: string): DynamicSourceConfig | undefined;
  connect(source: DynamicSourceConfig): Promise<McpConnection>;
}

export interface TableProfile {
  table: string;
  /** 行数量级（COUNT(*)）；查询失败为 null */
  rowCount: number | null;
  timeRange?: { field: string; min: string; max: string } | null;
  enums?: Array<{ field: string; top: Array<{ value: string; count: number }> }>;
}

export interface SourceProfile {
  sourceId: string;
  /** 画像生成时刻（epoch ms；缓存命中时为首次画像时刻） */
  profiledAt: number;
  tables: TableProfile[];
  /** 降级说明（部分子查询失败 / 陈旧缓存回退时非空） */
  degraded?: string;
}

export type ProfileResult =
  { available: true; profile: SourceProfile } | { available: false; reason: string };

function profileDir(): string {
  return path.join(resolveAnalyticsStorageDirs().dataDir, "source-profiles");
}

function safeId(sourceId: string): string {
  return sourceId.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/** 单条只读聚合查询：失败返回 null（调用方按项降级） */
async function aggregateQuery(
  conn: McpConnection,
  sql: string,
  label: string,
): Promise<Record<string, unknown>[] | null> {
  try {
    assertReadOnlySql(sql);
    const res = await conn.callTool("execute_sql", { sql });
    return extractQueryRows(parseMcpToolResult(res, label));
  } catch (err) {
    console.warn(`[sourceProfile] ${label} 失败:`, err instanceof Error ? err.message : err);
    return null;
  }
}

function rowString(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const v = row[key];
    if (typeof v === "string" && v) return v;
  }
  return null;
}

/** 标识符安全校验：不在白名单字符集内（含引号/空格/点）一律拒绝 */
function safeIdent(name: string): string | null {
  return IDENT_RE.test(name) ? name : null;
}

async function callRows(
  conn: McpConnection,
  tool: string,
  args: Record<string, unknown>,
  label: string,
): Promise<Record<string, unknown>[] | null> {
  try {
    const res = await conn.callTool(tool, args);
    return extractQueryRows(parseMcpToolResult(res, label));
  } catch (err) {
    console.warn(`[sourceProfile] ${label} 失败:`, err instanceof Error ? err.message : err);
    return null;
  }
}

async function profileTable(
  conn: McpConnection,
  table: string,
): Promise<{ profile: TableProfile; degraded: string[] }> {
  const profile: TableProfile = { table, rowCount: null };
  const degraded: string[] = [];
  const t = safeIdent(table) ?? table;

  // 行数量级（聚合下推，不拉行）
  const countRows = await aggregateQuery(
    conn,
    `SELECT COUNT(*) AS row_count FROM ${t}`,
    `画像 COUNT ${table}`,
  );
  const count = countRows?.[0]?.row_count;
  profile.rowCount = typeof count === "number" ? count : null;
  if (profile.rowCount === null) degraded.push(`${table}:行数不可得`);

  // 列清单（describe 形态防御性读取；解析失败 → 跳过时间/枚举维度）
  const descRows = await callRows(conn, "describe_table", { table }, `画像 describe ${table}`);
  const columns: Array<{ name: string; type: string }> = [];
  for (const row of descRows ?? []) {
    const name = rowString(row, NAME_KEYS);
    if (!name) continue;
    columns.push({ name, type: rowString(row, TYPE_KEYS) ?? "" });
  }

  if (columns.length > 0) {
    // 时间跨度：首个时间启发式命中列的 MIN/MAX
    const timeCol = columns.find((c) => TIME_FIELD_RE.test(c.name) && safeIdent(c.name));
    if (timeCol) {
      const c = safeIdent(timeCol.name) as string;
      const rows = await aggregateQuery(
        conn,
        `SELECT MIN(${c}) AS mn, MAX(${c}) AS mx FROM ${t}`,
        `画像 MIN/MAX ${table}.${c}`,
      );
      const mn = rows?.[0]?.mn;
      const mx = rows?.[0]?.mx;
      profile.timeRange =
        mn !== undefined && mn !== null && mx !== undefined && mx !== null
          ? { field: timeCol.name, min: String(mn), max: String(mx) }
          : null;
    }

    // 枚举分布：字符串类 + 分类命名启发式命中列，GROUP BY + LIMIT（聚合下推）
    const enumCols = columns
      .filter((c) => ENUM_FIELD_RE.test(c.name) && STRING_TYPE_RE.test(c.type) && safeIdent(c.name))
      .slice(0, ENUM_FIELDS_PER_TABLE);
    const enums: Array<{ field: string; top: Array<{ value: string; count: number }> }> = [];
    for (const col of enumCols) {
      const c = safeIdent(col.name) as string;
      const rows = await aggregateQuery(
        conn,
        `SELECT ${c} AS value, COUNT(*) AS cnt FROM ${t} GROUP BY ${c} ORDER BY cnt DESC LIMIT 5`,
        `画像 枚举 ${table}.${c}`,
      );
      if (!rows || rows.length === 0) continue;
      enums.push({
        field: col.name,
        top: rows
          .map((r) => ({ value: String(r.value ?? ""), count: Number(r.cnt ?? 0) }))
          .filter((e) => e.value !== "" && Number.isFinite(e.count)),
      });
    }
    if (enums.length > 0) profile.enums = enums;
  } else {
    degraded.push(`${table}:列清单不可得（describe 形态未识别）`);
  }

  return { profile, degraded };
}

/** 计算画像（不读缓存）；整体失败抛错由 getProfile 转译为 unavailable */
async function computeProfile(sourceId: string, gateway: ProfileGateway): Promise<SourceProfile> {
  const conf = gateway.get(sourceId);
  if (!conf || conf.enabled === false) {
    throw new Error(`数据源不可用: ${sourceId}（不存在或已停用）`);
  }
  let conn: McpConnection;
  try {
    conn = await gateway.connect(conf);
  } catch {
    throw new Error(`数据源连接失败: ${sourceId}`);
  }

  const degraded: string[] = [];
  const listRows = await callRows(conn, "list_tables", {}, `画像 list_tables ${sourceId}`);
  const tables: string[] = [];
  for (const row of listRows ?? []) {
    const name = rowString(row, NAME_KEYS);
    if (name && safeIdent(name) && !tables.includes(name)) tables.push(name);
    if (tables.length >= TABLES_PER_PROFILE) break;
  }
  if (tables.length === 0) throw new Error(`数据源 ${sourceId} 无可画像表（list_tables 无结果）`);

  const tableProfiles: TableProfile[] = [];
  for (const table of tables) {
    const { profile: tp, degraded: tableDegraded } = await profileTable(conn, table);
    degraded.push(...tableDegraded);
    tableProfiles.push(tp);
  }

  const profile: SourceProfile = {
    sourceId,
    profiledAt: Date.now(),
    tables: tableProfiles,
  };
  if (degraded.length > 0) profile.degraded = degraded.join("；");
  return profile;
}

/**
 * 画像信号 → 推荐问题（纯函数，T11b）：时间跨度 → 趋势类问法；枚举维度 →
 * 分布对比问法（引用真实表名/字段/top 值——数据相关而非卡模板）。总量上限
 * PROFILE_RECOMMENDATIONS_MAX，与静态方法卡合集合并时画像信号打头。
 */
export const PROFILE_RECOMMENDATIONS_MAX = 3;

export function buildProfileRecommendations(profile: SourceProfile): AppPresetQuery[] {
  const recs: AppPresetQuery[] = [];
  const category = `画像 · ${profile.sourceId}`;
  for (const t of profile.tables) {
    if (recs.length >= PROFILE_RECOMMENDATIONS_MAX) break;
    if (t.timeRange) {
      recs.push({
        id: `profile-trend-${t.table}`,
        text: `${t.table} 的时间走势：按 ${t.timeRange.field} 看 ${t.timeRange.min} ~ ${t.timeRange.max} 的变化趋势`,
        category,
      });
    }
    for (const e of t.enums ?? []) {
      if (recs.length >= PROFILE_RECOMMENDATIONS_MAX) break;
      const top = e.top
        .slice(0, 3)
        .map((v) => v.value)
        .join("、");
      recs.push({
        id: `profile-dist-${t.table}-${e.field}`,
        text: `${t.table}.${e.field} 的分布对比：主要值有 ${top}，做一个占比与对比看板`,
        category,
      });
    }
  }
  return recs;
}

async function readCache(sourceId: string, dir: string): Promise<SourceProfile | null> {
  try {
    const raw = await fs.readFile(path.join(dir, `${safeId(sourceId)}.json`), "utf-8");
    const parsed = JSON.parse(raw) as SourceProfile;
    return parsed && parsed.sourceId === sourceId && Array.isArray(parsed.tables) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeCache(profile: SourceProfile, dir: string): Promise<void> {
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, `${safeId(profile.sourceId)}.json`),
      JSON.stringify(profile, null, 2),
      "utf-8",
    );
  } catch (err) {
    console.warn(`[sourceProfile] 缓存落盘失败（${profile.sourceId}）:`, err);
  }
}

/**
 * 画像入口：TTL 内命中缓存直接返回；否则计算并落缓存。
 * 计算失败（源不可用/连接失败/无表）回退陈旧缓存（标 degraded），都没有才
 * unavailable——画像失败永不冒泡到提问主链路。
 * @param opts.force 跳过 TTL 直接重算；dir 注入缓存目录（测试用，默认包数据根）
 */
export async function getProfile(
  sourceId: string,
  gateway: ProfileGateway,
  opts: { force?: boolean; dir?: string } = {},
): Promise<ProfileResult> {
  const dir = opts.dir ?? profileDir();
  const cached = await readCache(sourceId, dir);
  if (!opts.force && cached && Date.now() - cached.profiledAt < PROFILE_TTL_MS) {
    return { available: true, profile: cached };
  }
  try {
    const profile = await computeProfile(sourceId, gateway);
    await writeCache(profile, dir);
    return { available: true, profile };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (cached) {
      return {
        available: true,
        profile: { ...cached, degraded: `陈旧缓存回退（本次刷新失败：${reason}）` },
      };
    }
    return { available: false, reason };
  }
}
