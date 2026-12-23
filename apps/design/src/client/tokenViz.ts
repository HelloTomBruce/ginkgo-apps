/**
 * Token 可视化解析层（纯函数，无 React / 无 IO）：
 * 把 claude-design-system v3 列表格式 tokens.json 解析为可视化三视图
 * （色板墙 / 字阶尺 / 间距刻度）与组件预览所需的结构化数据面。
 *
 * 数据面纪律：只读渲染既有 tokens.json 结构，不引入自有数据面；
 * 解析失败返回空集（上层显示引导态，不吞错误——原文视图兜底）。
 */

/** tokens.json 的 color token 行（列表格式） */
export interface ColorTokenRow {
  name: string;
  value: string;
  theme?: string | null;
}

/** tokens.json 的尺寸类 token 行（spacing / radius） */
export interface DimensionTokenRow {
  name: string;
  value: string;
}

/** 解析警告码（i18n：文案在渲染层经 viz.warn.<code> 字典翻译，解析层不带语言） */
export type TokenVizWarningCode =
  | "tokens-not-object"
  | "missing-name"
  | "missing-value"
  | "empty-theme-object"
  | "theme-value-not-string"
  | "bad-color-string"
  | "bad-color-theme";

export interface TokenVizWarning {
  code: TokenVizWarningCode;
  name?: string;
  themeId?: string;
}

export interface ParsedTokens {
  /** 主题 id 列表（light/dark 双档；缺省时回退单档 undefined） */
  themes: Array<{ id: string; name: string }>;
  /** 色板墙：按主题分组的颜色 token */
  colors: Array<ColorTokenRow & { theme: string | null }>;
  /** 间距刻度 */
  spacing: DimensionTokenRow[];
  /** 圆角刻度 */
  radius: DimensionTokenRow[];
  /** 字阶尺（type.groups 里的字号阶梯；空则空集） */
  typeScale: Array<{ name: string; size?: string; weight?: string; family?: string }>;
  /** 解析警告（结构化码 + 定位参数，文案渲染层翻译） */
  warnings: TokenVizWarning[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRows(raw: unknown): Array<{ name?: unknown; value?: unknown; theme?: unknown }> {
  return Array.isArray(raw) ? raw.filter(isRecord) : [];
}

/** 常见颜色形态粗判（hex / rgb() / hsl() / 命名色兜底交给 CSS 渲染） */
export function looksLikeColorValue(value: string): boolean {
  const v = value.trim();
  return /^#([0-9a-f]{3,8})$/i.test(v) || /^(rgb|rgba|hsl|hsla)\(/i.test(v);
}

export function parseTokens(raw: unknown): ParsedTokens {
  const warnings: TokenVizWarning[] = [];
  const parsed: ParsedTokens = { themes: [], colors: [], spacing: [], radius: [], typeScale: [], warnings };

  if (!isRecord(raw)) {
    warnings.push({ code: "tokens-not-object" });
    return parsed;
  }

  // 主题双档
  const color = isRecord(raw.color) ? raw.color : undefined;
  if (color && Array.isArray(color.themes)) {
    for (const t of color.themes) {
      if (isRecord(t) && typeof t.id === "string") {
        parsed.themes.push({ id: t.id, name: typeof t.name === "string" ? t.name : t.id });
      }
    }
  }

  // 色板墙：列表格式，每行 {name, value, theme?}
  if (color) {
    for (const row of parseRows(color.tokens)) {
      const { name, value } = row;
      if (typeof name !== "string") {
        warnings.push({ code: "missing-name" });
        continue;
      }
      // 主题对象形态（prompt 契约允许 {"light": "#..", "dark": "#.."}，CLI check
      // 接受）：按对象键展开为每主题一行，归一化到统一的 (name, value, theme) 数据面
      if (isRecord(value)) {
        const entries = Object.entries(value);
        if (entries.length === 0) {
          warnings.push({ code: "empty-theme-object", name });
          continue;
        }
        for (const [themeId, themeValue] of entries) {
          if (typeof themeValue !== "string") {
            warnings.push({ code: "theme-value-not-string", name, themeId });
            continue;
          }
          if (!looksLikeColorValue(themeValue)) {
            warnings.push({ code: "bad-color-theme", name, themeId });
          }
          parsed.colors.push({ name, value: themeValue, theme: themeId });
        }
        continue;
      }
      if (typeof value !== "string") {
        warnings.push({ code: "missing-value", name });
        continue;
      }
      if (!looksLikeColorValue(value)) {
        warnings.push({ code: "bad-color-string", name });
      }
      parsed.colors.push({
        name,
        value,
        theme: typeof row.theme === "string" ? row.theme : null,
      });
    }
  }

  // 间距 / 圆角刻度
  for (const row of parseRows(isRecord(raw.spacing) ? raw.spacing.tokens : undefined)) {
    if (typeof row.name === "string" && typeof row.value === "string") {
      parsed.spacing.push({ name: row.name, value: row.value });
    }
  }
  for (const row of parseRows(isRecord(raw.radius) ? raw.radius.tokens : undefined)) {
    if (typeof row.name === "string" && typeof row.value === "string") {
      parsed.radius.push({ name: row.name, value: row.value });
    }
  }

  // 字阶尺：type.groups 列表（每行 name + size/weight/family 任选）
  const type = isRecord(raw.type) ? raw.type : undefined;
  if (type && Array.isArray(type.groups)) {
    for (const g of type.groups) {
      if (!isRecord(g) || typeof g.name !== "string") continue;
      parsed.typeScale.push({
        name: g.name,
        size: typeof g.size === "string" ? g.size : undefined,
        weight: typeof g.weight === "string" ? g.weight : undefined,
        family: typeof g.family === "string" ? g.family : undefined,
      });
    }
  }

  return parsed;
}

/** 按当前选中主题过滤色板（无主题字段或未选主题时全量展示） */
export function filterColorsByTheme(
  colors: ParsedTokens["colors"],
  themeId: string | null,
): ParsedTokens["colors"] {
  if (!themeId) return colors;
  return colors.filter((c) => c.theme === null || c.theme === themeId);
}
