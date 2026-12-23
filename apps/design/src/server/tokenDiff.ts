/**
 * Token 变更 diff / changelog（演进治理，纯函数无 IO）：
 * 两份 tokens.json（v3 列表格式）结构化对比，四类变更分类：
 * 新增 / 删除 / 值变更（value 不同）/ 语义变更（value 相同但 usage/theme/name
 * 语义字段变化）。产出 markdown changelog（人话描述 + 影响面提示）。
 *
 * diff 工具与 v3 格式字段演进的对齐用四类变更分类夹具锁语义（tokenDiff.test.ts）。
 */

/** tokens.json 行（color / spacing / radius 共用形态） */
export interface TokenRowLike {
  name?: unknown;
  value?: unknown;
  usage?: unknown;
  theme?: unknown;
}

export type TokenCategory = "color" | "spacing" | "radius";

export interface TokenChange {
  category: TokenCategory;
  name: string;
}

export interface TokenAdded extends TokenChange {
  value: string;
}

export interface TokenRemoved extends TokenChange {
  value: string;
}

export interface TokenValueChanged extends TokenChange {
  from: string;
  to: string;
  /** 值变更同时 usage 也变了时携带（O5：语义信息不因值变更被吞） */
  usageFrom?: string;
  usageTo?: string;
}

export interface TokenSemanticChanged extends TokenChange {
  /** value 保持不变 */
  value: string;
  usageFrom?: string;
  usageTo?: string;
  themeFrom?: string;
  themeTo?: string;
}

export interface TokenDiffResult {
  added: TokenAdded[];
  removed: TokenRemoved[];
  valueChanged: TokenValueChanged[];
  semanticChanged: TokenSemanticChanged[];
}

interface FlattenedRow {
  category: TokenCategory;
  name: string;
  value: string;
  usage?: string;
  theme?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * 值规范化：字符串原样；对象（主题对象 value，prompt 契约允许形态）做
 * 稳定键序紧凑序列化——同一形状不同键序不误报 diff，changelog 展示紧凑。
 */
function canonicalValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (isRecord(value)) return JSON.stringify(value, Object.keys(value).sort());
  return JSON.stringify(value ?? null);
}

/** 把 tokens.json 的列表格式展平为 (category:name) → 行 的键值视图 */
export function flattenTokens(raw: unknown): Map<string, FlattenedRow> {
  const map = new Map<string, FlattenedRow>();
  if (!isRecord(raw)) return map;

  const categories: Array<[TokenCategory, unknown]> = [
    ["color", isRecord(raw.color) ? raw.color.tokens : undefined],
    ["spacing", isRecord(raw.spacing) ? raw.spacing.tokens : undefined],
    ["radius", isRecord(raw.radius) ? raw.radius.tokens : undefined],
  ];
  for (const [category, tokens] of categories) {
    if (!Array.isArray(tokens)) continue;
    for (const row of tokens) {
      if (!isRecord(row) || typeof row.name !== "string") continue;
      const key = `${category}:${row.name}`;
      // 同名重复（非法形态）以后者为准，diff 仍可工作
      map.set(key, {
        category,
        name: row.name,
        value: canonicalValue(row.value),
        usage: asString(row.usage),
        theme: asString(row.theme),
      });
    }
  }
  return map;
}

/** 结构化 diff：四类变更分类（新增 / 删除 / 值变更 / 语义变更） */
export function diffTokens(oldRaw: unknown, newRaw: unknown): TokenDiffResult {
  const oldMap = flattenTokens(oldRaw);
  const newMap = flattenTokens(newRaw);
  const result: TokenDiffResult = { added: [], removed: [], valueChanged: [], semanticChanged: [] };

  for (const [key, newRow] of newMap) {
    const oldRow = oldMap.get(key);
    if (!oldRow) {
      result.added.push({ category: newRow.category, name: newRow.name, value: newRow.value });
      continue;
    }
    if (oldRow.value !== newRow.value) {
      // 值变更：usage 同时也变时随条目携带（语义信息不因值变更被吞）
      result.valueChanged.push({
        category: newRow.category,
        name: newRow.name,
        from: oldRow.value,
        to: newRow.value,
        ...(oldRow.usage !== newRow.usage ? { usageFrom: oldRow.usage, usageTo: newRow.usage } : {}),
      });
      continue;
    }
    if (oldRow.usage !== newRow.usage || oldRow.theme !== newRow.theme) {
      result.semanticChanged.push({
        category: newRow.category,
        name: newRow.name,
        value: newRow.value,
        usageFrom: oldRow.usage,
        usageTo: newRow.usage,
        themeFrom: oldRow.theme,
        themeTo: newRow.theme,
      });
    }
  }
  for (const [key, oldRow] of oldMap) {
    if (!newMap.has(key)) {
      result.removed.push({ category: oldRow.category, name: oldRow.name, value: oldRow.value });
    }
  }
  return result;
}

const CATEGORY_LABELS: Record<TokenCategory, string> = {
  color: "颜色",
  spacing: "间距",
  radius: "圆角",
};

export interface ChangelogImpactHint {
  /** 引用了变更 token 的画板文件（如 project/Main.dc.html） */
  boards: string[];
  /** 下游组件规格等自有影响面提示（可选，调用方补充） */
  extraNotes?: string[];
}

/**
 * 生成 markdown changelog（人话描述 + 影响面提示）。
 * 空 diff 返回「无变更」段；机器可读面（Open Question 3）由 TokenDiffResult
 * 本身承担，changelog 只做人读。
 */
export function buildChangelog(
  diff: TokenDiffResult,
  title = "Design Tokens",
  impact?: ChangelogImpactHint,
): string {
  const lines: string[] = [`# ${title} 变更记录`, ""];

  const total =
    diff.added.length + diff.removed.length + diff.valueChanged.length + diff.semanticChanged.length;
  if (total === 0) {
    lines.push("本次对比未发现 Token 变更。", "");
    return lines.join("\n");
  }

  lines.push(
    `共 ${total} 处变更：新增 ${diff.added.length}、删除 ${diff.removed.length}、值变更 ${diff.valueChanged.length}、语义变更 ${diff.semanticChanged.length}。`,
    "",
  );

  if (diff.added.length > 0) {
    lines.push("## 新增", "");
    for (const a of diff.added)
      lines.push(`- \`${CATEGORY_LABELS[a.category]}\` \`${a.name}\` = \`${a.value}\``);
    lines.push("");
  }
  if (diff.removed.length > 0) {
    lines.push("## 删除", "");
    for (const r of diff.removed)
      lines.push(`- \`${CATEGORY_LABELS[r.category]}\` \`${r.name}\`（原值 \`${r.value}\`）`);
    lines.push("");
  }
  if (diff.valueChanged.length > 0) {
    lines.push("## 值变更", "");
    for (const c of diff.valueChanged) {
      const usageNote =
        c.usageFrom !== undefined || c.usageTo !== undefined
          ? `（usage 同步变更：\`${c.usageFrom ?? "（空）"}\` → \`${c.usageTo ?? "（空）"}\`）`
          : "";
      lines.push(
        `- \`${CATEGORY_LABELS[c.category]}\` \`${c.name}\`：\`${c.from}\` → \`${c.to}\`${usageNote}`,
      );
    }
    lines.push("");
  }
  if (diff.semanticChanged.length > 0) {
    lines.push("## 语义变更（值不变）", "");
    for (const s of diff.semanticChanged) {
      const parts: string[] = [];
      if (s.usageFrom !== s.usageTo)
        parts.push(`usage：\`${s.usageFrom ?? "（空）"}\` → \`${s.usageTo ?? "（空）"}\``);
      if (s.themeFrom !== s.themeTo)
        parts.push(`theme：\`${s.themeFrom ?? "（空）"}\` → \`${s.themeTo ?? "（空）"}\``);
      lines.push(`- \`${CATEGORY_LABELS[s.category]}\` \`${s.name}\`（\`${s.value}\`）：${parts.join("；")}`);
    }
    lines.push("");
  }

  // 影响面提示
  const changedNames = [
    ...diff.valueChanged.map((c) => c.name),
    ...diff.removed.map((c) => c.name),
    ...diff.semanticChanged.map((c) => c.name),
  ];
  lines.push("## 影响面", "");
  if (impact?.boards.length) {
    lines.push(`以下画板引用了变更 token，请同步检查：${impact.boards.map((b) => `\`${b}\``).join("、")}。`);
  }
  if (changedNames.length > 0) {
    lines.push(
      `变更 token（${changedNames.length} 个）：${changedNames.map((n) => `\`${n}\``).join("、")}——删除与值变更会影响所有引用它们的组件规格与画板。`,
    );
  }
  if (impact?.extraNotes?.length) {
    for (const note of impact.extraNotes) lines.push(`- ${note}`);
  }
  if (!impact?.boards.length && changedNames.length === 0) {
    lines.push("无值级影响面（仅新增 token，可安全采用）。");
  }
  lines.push("");
  return lines.join("\n");
}
