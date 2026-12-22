/**
 * 品牌定制派生风格（plan-ppt.md Task 3 第一步：派生 + 带入；沙箱保存复用为下半）。
 *
 * 零 prompt 改动方案：派生出的调色板组装为规范消息（对齐 prompt 规则 186
 * 「粘贴风格提示词解析」——9 键完整 hex + 明暗 + typeScale 沿用声明），由模型
 * 解析为 deck 级 palette（Plan 阶段落 token、执行阶段原值写 deck.spec.json）。
 * 规则 186 已覆盖解析语义，本模块只产出合规的风格提示词——prompt/快照零漂移。
 */
import { STYLE_PROMPT_PREFIX, STYLE_PRESETS, type StyleColorSet, type StylePreset } from "./stylePresets";

export interface BrandStyleInput {
  /** 基底预设 key（12 套之一）：气质（字体/装饰/版式纪律）继承基底 */
  baseKey: string;
  /** 品牌主色（hex，#RGB 或 #RRGGBB）——落到 brand 槽位原值采用 */
  brand: string;
  /** 品牌辅色（可选，缺省沿用基底 gold 槽）——落到 gold 槽位 */
  accent?: string;
}

export interface DerivedBrandStyle {
  key: string;
  name: string;
  baseKey: string;
  baseLabel: string;
  baseStyle: StylePreset["baseStyle"];
  forceDark: boolean;
  paletteLight: StyleColorSet;
  paletteDark: StyleColorSet;
  /** 一键带入输入框的规范消息（对齐 prompt 规则 186 解析格式） */
  promptSnippet: string;
}

/** #RGB → #RRGGBB；非法输入抛错（UI 侧已校验，此处为最后防线） */
export function normalizeHex(hex: string): string {
  const h = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(h)) return h.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(h)) {
    const [r, g, b] = h.slice(1).split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  throw new Error(`非法色值: ${hex}（须为 #RGB 或 #RRGGBB）`);
}

function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase()}`;
}

/** 线性插值混色：t=0 全 a，t=1 全 b */
export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex([r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t]);
}

/**
 * 品牌派生（确定性）：
 * - brand 原值落 brand 槽（明暗两档同色——品牌识别跨明暗一致）
 * - brandSoft = brand 向底色混 85%（软底不刺眼，明暗各自对底）
 * - accent 缺省沿用基底 gold 槽；提供时落 gold 槽
 * - 其余五槽（bg/card/fg/subtle/border/muted）继承基底对应明暗档（气质继承）
 */
export function deriveBrandStyle(input: BrandStyleInput): DerivedBrandStyle {
  const base = STYLE_PRESETS.find((p) => p.key === input.baseKey);
  if (!base) throw new Error(`未知基底风格: ${input.baseKey}`);
  const brand = normalizeHex(input.brand);
  const gold = input.accent ? normalizeHex(input.accent) : base.palettes.light.gold;
  const brandSoftLight = mixHex(brand, base.palettes.light.bg, 0.85);
  const brandSoftDark = mixHex(brand, base.palettes.dark.bg, 0.75);

  const paletteLight: StyleColorSet = {
    ...base.palettes.light,
    brand,
    gold,
    brandSoft: brandSoftLight,
  };
  const paletteDark: StyleColorSet = {
    ...base.palettes.dark,
    brand,
    gold,
    brandSoft: brandSoftDark,
  };

  const darkNote = base.forceDark ? "深色" : "浅色";
  const promptSnippet =
    `${STYLE_PROMPT_PREFIX}品牌定制 · 基于「${base.label}」】` +
    `调色板（9 键完整 hex，${darkNote}档）：bg ${paletteLight.bg} / card ${paletteLight.card} / fg ${paletteLight.fg} / ` +
    `subtle ${paletteLight.subtle} / brand ${paletteLight.brand} / brandSoft ${paletteLight.brandSoft} / ` +
    `gold ${paletteLight.gold} / border ${paletteLight.border} / muted ${paletteLight.muted}；` +
    `typeScale 与圆角/装饰纪律沿用「${base.label}」预设。`;

  return {
    key: `brand-${base.key}`,
    name: `品牌定制（基于「${base.label}」）`,
    baseKey: base.key,
    baseLabel: base.label,
    baseStyle: base.baseStyle,
    forceDark: base.forceDark,
    paletteLight,
    paletteDark,
    promptSnippet,
  };
}
