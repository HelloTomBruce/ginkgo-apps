import { isValidTransformSpec, type TransformSpec } from "@ginkgolab/app-analytics/isomorphic";
import type {
  DashboardOrigin,
  DashboardQuery,
  DashboardKind,
  TemplateSlot,
  TemplateMeta,
  DashboardRecord,
  DashboardSummary,
} from "@ginkgolab/app-analytics/isomorphic";

/**
 * 看板收藏存储的纯校验层（Phase 1 / T1.3 三拆）：
 * 常量 + 字段校验（validateDashboardFields）+ 缺省标题推导 + 活看板字段合并语义。
 * 零 IO、零单例——可脱离 fs 独立单测；IO 实现见 dashboardFsStore.ts，
 * 应用级单例见 dashboardStore.ts。记录形状唯一事实在 app-analytics isomorphic。
 */

/** 单条 dsl 上限（按字符数计，2MB） */
export const DASHBOARD_DSL_MAX = 2 * 1024 * 1024;
export const DASHBOARD_TITLE_MAX = 200;
export const DASHBOARD_PROMPT_MAX = 2000;
export const DASHBOARD_QUERIES_MAX = 50;
/** 单条查询 payload 上限（SQL 文本或 {tool,args} JSON，64KB） */
export const DASHBOARD_QUERY_PAYLOAD_MAX = 64 * 1024;
export const DASHBOARD_BINDINGS_MAX = 100;
/** 模板抽象提问长度上限 */
export const TEMPLATE_ABSTRACT_PROMPT_MAX = 1000;
/** 模板槽位数量上限 */
export const TEMPLATE_SLOTS_MAX = 50;

export const ID_RE = /^dash_[0-9a-f]{8}$/;
/** 产物归属应用 id 规则（与 sessionStore 的 APP_ID_RE 一致） */
export const APP_ID_RE = /^[a-z0-9_-]{1,64}$/i;
/** 存量记录（平台化前）无 appId 字段，读时归一到默认应用 */
export const DEFAULT_DASHBOARD_APP_ID = "analytics";
/** 查询 id：q_ + 1-32 位小写字母数字（生成期捕获为 q_ + 8 位十六进制散列） */
const QUERY_ID_RE = /^q_[0-9a-z]{1,32}$/;
/** 源 id 规则与数据源配置层一致（packages/ginkgo-datasources SOURCE_ID_PATTERN） */
const QUERY_SOURCE_ID_RE = /^[a-z][a-z0-9-]{0,31}$/;
/** 绑定键：DSL statementId（标识符语法，长度 ≤ 64） */
const BINDING_KEY_RE = /^[$_a-zA-Z][$_a-zA-Z0-9]{0,63}$/;

// 类型出口收敛在 dashboardStore.ts（消费方统一入口）；本文件仅 import 自用

export function toSummary(record: DashboardRecord): DashboardSummary {
  return {
    id: record.id,
    appId: record.appId,
    title: record.title,
    kind: record.kind,
    templateMeta: record.templateMeta,
    prompt: record.prompt,
    sourceNames: record.sourceNames,
    origin: record.origin,
    queries: record.queries,
    bindings: record.bindings,
    transforms: record.transforms,
    dataUpdatedAt: record.dataUpdatedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/** 入参宽容（未经校验的 JSON body）；校验统一收敛在 validateDashboardFields */
export interface DashboardWriteInput {
  appId?: unknown;
  kind?: unknown;
  templateMeta?: unknown;
  dsl?: unknown;
  title?: unknown;
  prompt?: unknown;
  sourceNames?: unknown;
  origin?: unknown;
  queries?: unknown;
  bindings?: unknown;
  transforms?: unknown;
  dataUpdatedAt?: unknown;
}

export interface ValidFields {
  appId?: string;
  kind?: DashboardKind;
  templateMeta?: TemplateMeta;
  dsl?: string;
  title?: string;
  prompt?: string;
  sourceNames?: string[];
  origin?: DashboardOrigin;
  /** 空数组 = 清空语义（显式清除旧查询） */
  queries?: DashboardQuery[];
  /** 空对象 = 清空语义 */
  bindings?: Record<string, string>;
  /** 空对象 = 清空语义；键必须 ⊆ 同请求/合并后 bindings 键 */
  transforms?: Record<string, TransformSpec>;
  dataUpdatedAt?: number;
}

export type DashboardVerdict<T> = { ok: true; value: T } | { ok: false; status: 400 | 413; errors: string[] };

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * 字段级校验（全部字段可选，必填语义由调用方叠加）：
 * 返回 400（形态非法）/ 413（超限）/ ok（规范化后的字段，字符串已 trim）。
 */
export function validateDashboardFields(body: unknown): DashboardVerdict<ValidFields> {
  const errors: string[] = [];
  if (!isRecord(body)) {
    return { ok: false, status: 400, errors: ["请求体必须是 JSON 对象"] };
  }

  // appId：产物归属应用（缺省由存储层补默认应用；非法格式 400）
  let appId: string | undefined;
  if (body.appId !== undefined && body.appId !== null && body.appId !== "") {
    const raw = String(body.appId).trim();
    if (!APP_ID_RE.test(raw)) {
      errors.push("appId 非法（小写字母数字与 - _，长度 1-64）");
    } else {
      appId = raw;
    }
  }

  // kind：缺省 favorite；显式值仅允许枚举内
  let kind: DashboardKind | undefined;
  if (body.kind !== undefined && body.kind !== null && body.kind !== "") {
    if (body.kind !== "favorite" && body.kind !== "template") {
      errors.push('kind 仅允许 "favorite" | "template"');
    } else {
      kind = body.kind;
    }
  }

  // templateMeta：形态 + 长度/数量上限（kind=template 时由调用方保证存在）
  let templateMeta: TemplateMeta | undefined;
  if (body.templateMeta !== undefined && body.templateMeta !== null) {
    if (!isRecord(body.templateMeta)) {
      errors.push("templateMeta 必须是对象");
    } else {
      const rawMeta = body.templateMeta;
      const ap = rawMeta.abstractPrompt;
      if (typeof ap !== "string" || ap.trim().length === 0) {
        errors.push("templateMeta.abstractPrompt 必须是非空字符串");
      } else if (ap.length > TEMPLATE_ABSTRACT_PROMPT_MAX) {
        errors.push(`templateMeta.abstractPrompt 超过 ${TEMPLATE_ABSTRACT_PROMPT_MAX} 字符上限`);
      } else {
        const meta: TemplateMeta = { abstractPrompt: ap.trim() };
        if (rawMeta.slots !== undefined && rawMeta.slots !== null) {
          if (!Array.isArray(rawMeta.slots)) {
            errors.push("templateMeta.slots 必须是数组");
          } else if (rawMeta.slots.length > TEMPLATE_SLOTS_MAX) {
            errors.push(`templateMeta.slots 超过 ${TEMPLATE_SLOTS_MAX} 项上限`);
          } else {
            const slots: TemplateSlot[] = [];
            for (const rawSlot of rawMeta.slots) {
              if (
                !isRecord(rawSlot) ||
                typeof rawSlot.bindingKey !== "string" ||
                rawSlot.bindingKey.trim().length === 0
              ) {
                errors.push("templateMeta.slots[] 每项须含非空 bindingKey");
                break;
              }
              if (rawSlot.role !== "source" && rawSlot.role !== "filter") {
                errors.push('templateMeta.slots[].role 仅允许 "source" | "filter"');
                break;
              }
              slots.push({
                bindingKey: rawSlot.bindingKey.trim(),
                role: rawSlot.role,
                ...(rawSlot.required === true ? { required: true } : {}),
              });
            }
            if (errors.length === 0) meta.slots = slots;
          }
        }
        if (errors.length === 0) templateMeta = meta;
      }
    }
  }

  let dsl: string | undefined;
  if (body.dsl !== undefined && body.dsl !== null) {
    if (typeof body.dsl !== "string" || body.dsl.trim().length === 0) {
      errors.push("dsl 必须是非空字符串");
    } else if (body.dsl.length > DASHBOARD_DSL_MAX) {
      return {
        ok: false,
        status: 413,
        errors: [`dsl 超过 ${DASHBOARD_DSL_MAX} 字符上限（2MB）`],
      };
    } else {
      dsl = body.dsl;
    }
  }

  let title: string | undefined;
  if (body.title !== undefined && body.title !== null && body.title !== "") {
    if (typeof body.title !== "string") {
      errors.push("title 必须是字符串");
    } else {
      const trimmed = body.title.trim();
      if (trimmed.length === 0) {
        errors.push("title 不能为空白");
      } else if (trimmed.length > DASHBOARD_TITLE_MAX) {
        errors.push(`title 超过 ${DASHBOARD_TITLE_MAX} 字符上限`);
      } else {
        title = trimmed;
      }
    }
  }

  let prompt: string | undefined;
  if (body.prompt !== undefined && body.prompt !== null && body.prompt !== "") {
    if (typeof body.prompt !== "string") {
      errors.push("prompt 必须是字符串");
    } else if (body.prompt.length > DASHBOARD_PROMPT_MAX) {
      errors.push(`prompt 超过 ${DASHBOARD_PROMPT_MAX} 字符上限`);
    } else {
      prompt = body.prompt;
    }
  }

  let sourceNames: string[] | undefined;
  if (body.sourceNames !== undefined && body.sourceNames !== null) {
    const raw = body.sourceNames;
    if (!Array.isArray(raw)) {
      errors.push("sourceNames 必须是字符串数组");
    } else if (raw.length === 0) {
      // 空数组视为未提供（清空语义不进存储层，列表展示自然缺省）
    } else if (raw.length > 20) {
      errors.push("sourceNames 最多 20 项");
    } else if (!raw.every((n) => typeof n === "string" && n.trim().length > 0 && n.trim().length <= 100)) {
      errors.push("sourceNames 每项必须是不超过 100 字符的非空字符串");
    } else {
      sourceNames = raw.map((n) => (n as string).trim());
    }
  }

  let origin: DashboardOrigin | undefined;
  if (body.origin !== undefined && body.origin !== null) {
    if (!isRecord(body.origin)) {
      errors.push("origin 必须是对象");
    } else {
      const sessionId =
        body.origin.sessionId !== undefined && body.origin.sessionId !== null && body.origin.sessionId !== ""
          ? String(body.origin.sessionId)
          : undefined;
      const messageId =
        body.origin.messageId !== undefined && body.origin.messageId !== null && body.origin.messageId !== ""
          ? String(body.origin.messageId)
          : undefined;
      if (
        (sessionId !== undefined && sessionId.length > 200) ||
        (messageId !== undefined && messageId.length > 200)
      ) {
        errors.push("origin.sessionId/messageId 各不超过 200 字符");
      } else {
        origin = {
          ...(sessionId !== undefined ? { sessionId } : {}),
          ...(messageId !== undefined ? { messageId } : {}),
        };
      }
    }
  }

  let queries: DashboardQuery[] | undefined;
  if (body.queries !== undefined && body.queries !== null) {
    const raw = body.queries;
    if (!Array.isArray(raw)) {
      errors.push("queries 必须是数组");
    } else if (raw.length === 0) {
      queries = []; // 显式空数组 = 清空语义（保留「已提供」信号）
    } else if (raw.length > DASHBOARD_QUERIES_MAX) {
      errors.push(`queries 最多 ${DASHBOARD_QUERIES_MAX} 条`);
    } else {
      const seen = new Set<string>();
      const list: DashboardQuery[] = [];
      for (const item of raw) {
        if (!isRecord(item)) {
          errors.push("queries 每项必须是对象");
          break;
        }
        const id = typeof item.id === "string" ? item.id : "";
        const sourceId = typeof item.sourceId === "string" ? item.sourceId : "";
        const payload = typeof item.payload === "string" ? item.payload.trim() : "";
        if (!QUERY_ID_RE.test(id)) {
          errors.push(`queries[].id 非法（需 q_ 前缀）: "${id}"`);
        } else if (seen.has(id)) {
          errors.push(`queries[].id 重复: "${id}"`);
        }
        if (!QUERY_SOURCE_ID_RE.test(sourceId)) {
          errors.push(`queries[].sourceId 非法: "${sourceId}"`);
        }
        if (item.kind !== "sql" && item.kind !== "tool") {
          errors.push("queries[].kind 必须是 sql 或 tool");
        }
        if (payload.length === 0) {
          errors.push("queries[].payload 必须是非空字符串");
        } else if (payload.length > DASHBOARD_QUERY_PAYLOAD_MAX) {
          errors.push(`queries[].payload 超过 ${DASHBOARD_QUERY_PAYLOAD_MAX} 字符上限`);
        }
        if (errors.length > 0) break;
        seen.add(id);
        list.push({ id, sourceId, kind: item.kind as "sql" | "tool", payload });
      }
      if (errors.length === 0) queries = list;
    }
  }

  let bindings: Record<string, string> | undefined;
  if (body.bindings !== undefined && body.bindings !== null) {
    if (!isRecord(body.bindings)) {
      errors.push("bindings 必须是对象（组件 id → query id）");
    } else {
      const entries = Object.entries(body.bindings);
      if (entries.length === 0) {
        bindings = {}; // 显式空对象 = 清空语义
      } else if (entries.length > DASHBOARD_BINDINGS_MAX) {
        errors.push(`bindings 最多 ${DASHBOARD_BINDINGS_MAX} 项`);
      } else {
        const map: Record<string, string> = {};
        for (const [key, value] of entries) {
          if (!BINDING_KEY_RE.test(key)) {
            errors.push(`bindings 键非法（DSL 组件标识符）: "${key}"`);
            break;
          }
          if (typeof value !== "string" || !QUERY_ID_RE.test(value)) {
            errors.push(`bindings["${key}"] 必须是 q_ 前缀的 query id`);
            break;
          }
          map[key] = value;
        }
        if (errors.length === 0) bindings = map;
      }
    }
  }

  let transforms: Record<string, TransformSpec> | undefined;
  if (body.transforms !== undefined && body.transforms !== null) {
    if (!isRecord(body.transforms)) {
      errors.push("transforms 必须是对象（组件 id → 变换 spec）");
    } else {
      const entries = Object.entries(body.transforms);
      if (entries.length === 0) {
        transforms = {}; // 显式空对象 = 清空语义
      } else if (entries.length > DASHBOARD_BINDINGS_MAX) {
        errors.push(`transforms 最多 ${DASHBOARD_BINDINGS_MAX} 项`);
      } else {
        const map: Record<string, TransformSpec> = {};
        for (const [key, value] of entries) {
          if (!BINDING_KEY_RE.test(key)) {
            errors.push(`transforms 键非法（DSL 组件标识符）: "${key}"`);
            break;
          }
          if (!isValidTransformSpec(value)) {
            errors.push(`transforms["${key}"] 不是合法的变换 spec`);
            break;
          }
          map[key] = value;
        }
        if (errors.length === 0) transforms = map;
      }
    }
  }

  let dataUpdatedAt: number | undefined;
  if (body.dataUpdatedAt !== undefined && body.dataUpdatedAt !== null) {
    if (
      typeof body.dataUpdatedAt !== "number" ||
      !Number.isInteger(body.dataUpdatedAt) ||
      body.dataUpdatedAt <= 0
    ) {
      errors.push("dataUpdatedAt 必须是正整数时间戳");
    } else {
      dataUpdatedAt = body.dataUpdatedAt;
    }
  }

  // 引用完整性：非空 bindings 的值必须指向同请求内的 query id
  // （空 bindings/空 queries = 清空语义不参与；update 局部更新时由调用方按合并后记录复核）
  const hasBindings = bindings !== undefined && Object.keys(bindings).length > 0;
  if (hasBindings) {
    if (queries === undefined) {
      errors.push("提供 bindings 时必须同时提供 queries");
    } else {
      const ids = new Set(queries.map((q) => q.id));
      for (const [key, value] of Object.entries(bindings as Record<string, string>)) {
        if (!ids.has(value)) {
          errors.push(`bindings["${key}"] 引用了不存在的 query: "${value}"`);
        }
      }
    }
  }

  // 引用完整性：非空 transforms 的键必须 ⊆ 同请求 bindings 键
  // （transform 绑定建立在 query 绑定之上；合并后复核在 mergeLiveFields）
  const hasTransforms = transforms !== undefined && Object.keys(transforms).length > 0;
  if (hasTransforms) {
    if (!hasBindings) {
      errors.push("提供 transforms 时必须同时提供非空 bindings");
    } else {
      for (const key of Object.keys(transforms as Record<string, TransformSpec>)) {
        if (!(bindings as Record<string, string>)[key]) {
          errors.push(`transforms["${key}"] 没有对应的 bindings 绑定`);
        }
      }
    }
  }

  // kind=template 时 templateMeta 必须同时提供
  if (kind === "template" && templateMeta === undefined) {
    errors.push("kind=template 时必须同时提供 templateMeta（含 abstractPrompt）");
  }

  if (errors.length > 0) return { ok: false, status: 400, errors };
  return {
    ok: true,
    value: {
      ...(appId !== undefined ? { appId } : {}),
      ...(kind !== undefined ? { kind } : {}),
      ...(templateMeta !== undefined ? { templateMeta } : {}),
      ...(dsl !== undefined ? { dsl } : {}),
      ...(title !== undefined ? { title } : {}),
      ...(prompt !== undefined ? { prompt } : {}),
      ...(sourceNames !== undefined ? { sourceNames } : {}),
      ...(origin !== undefined ? { origin } : {}),
      ...(queries !== undefined ? { queries } : {}),
      ...(bindings !== undefined ? { bindings } : {}),
      ...(transforms !== undefined ? { transforms } : {}),
      ...(dataUpdatedAt !== undefined ? { dataUpdatedAt } : {}),
    },
  };
}

/**
 * 缺省标题推导：与 sessionStorage.generateSessionTitle 同规则
 * （去 markdown 记号与【】前缀、20 字截断加省略号）；无 prompt 返回 null。
 */
export function deriveDashboardTitle(prompt?: string): string | null {
  if (!prompt) return null;
  const clean = prompt
    .replace(/[#*`_~]/g, "")
    .replace(/^【.*?】/, "")
    .trim();
  if (!clean) return null;
  return clean.length > 20 ? `${clean.slice(0, 20)}...` : clean;
}

/**
 * 活看板字段的合并语义（upsert/update 共用）：
 * - 显式空数组/空对象 = 清空；queries 显式提供时 bindings 缺省随之清空
 *   （收藏覆盖链路同请求总是成对提供；防止旧绑定残留指向已清除的查询）
 * - 引用完整性按**合并后**记录判定（validateDashboardFields 只校验同请求一致）
 * - dataUpdatedAt：合并后仍有查询时取 max(显式值, 缺省值)；无查询则清除
 */
export function mergeLiveFields(
  existing: DashboardRecord | null,
  fields: ValidFields,
  fallbackDataUpdatedAt: number,
):
  | {
      ok: true;
      queries?: DashboardQuery[];
      bindings?: Record<string, string>;
      transforms?: Record<string, TransformSpec>;
      dataUpdatedAt?: number;
    }
  | { ok: false; errors: string[] } {
  const queries = fields.queries !== undefined ? fields.queries : existing?.queries;
  const bindings =
    fields.bindings !== undefined
      ? fields.bindings
      : fields.queries !== undefined
        ? undefined
        : existing?.bindings;
  // transforms 跟随 bindings 生命周期：重新捕获（显式提供 queries/bindings）
  // 而未提供 transforms 时旧变换即过期清除
  const transforms =
    fields.transforms !== undefined
      ? fields.transforms
      : fields.queries !== undefined || fields.bindings !== undefined
        ? undefined
        : existing?.transforms;

  if (bindings) {
    if (!queries || queries.length === 0) {
      return { ok: false, errors: ["存在 bindings 但无对应 queries"] };
    }
    const ids = new Set(queries.map((q) => q.id));
    for (const [key, value] of Object.entries(bindings)) {
      if (!ids.has(value)) {
        return {
          ok: false,
          errors: [`bindings["${key}"] 引用了不存在的 query: "${value}"`],
        };
      }
    }
  }

  if (transforms && Object.keys(transforms).length > 0) {
    if (!bindings || Object.keys(bindings).length === 0) {
      return { ok: false, errors: ["存在 transforms 但无对应 bindings"] };
    }
    for (const key of Object.keys(transforms)) {
      if (!bindings[key]) {
        return {
          ok: false,
          errors: [`transforms["${key}"] 没有对应的 bindings 绑定`],
        };
      }
    }
  }

  return {
    ok: true,
    ...(queries && queries.length > 0 ? { queries } : {}),
    ...(bindings && Object.keys(bindings).length > 0 ? { bindings } : {}),
    ...(transforms && Object.keys(transforms).length > 0 ? { transforms } : {}),
    ...(queries && queries.length > 0
      ? {
          dataUpdatedAt:
            fields.dataUpdatedAt ?? Math.max(fallbackDataUpdatedAt, existing?.dataUpdatedAt ?? 0),
        }
      : {}),
  };
}
