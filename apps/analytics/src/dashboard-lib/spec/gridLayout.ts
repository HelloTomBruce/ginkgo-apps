import type { DashboardLayout, LayoutGridItem, WidgetSpec } from "@ginkgolab/chart-spec";

/**
 * Grid 降级纯计算（Grid 布局原语 P1，docs/grid-layout-plan.md §3.2）。
 *
 * 零 React / 零 Node 依赖（isomorphic）——serverLibrary 校验面与浏览器渲染面
 * 共用同一份实现（出口分层纪律）。降级五规则 + 第 0 步（首帧保守假设）：
 *
 *   0. containerPx 未测得（首帧/SSR）→ 保守单列堆叠（结构上不可能破版）；
 *   1. 列宽收缩：`colPx = (containerPx - gapPx*(cols-1)) / cols`，列数不变列变窄；
 *   2. min 侵犯：预估渲染宽 < 组件有效 minPx → 该件独占整行，同行后续顺延换行；
 *   3. span 溢出：行内累计 span 超 columns → 自动换行；
 *   4. 连锁降级：多件同时 min 侵犯 → 各自独占整行堆叠 = 单列保底；
 *   5. 专家逃逸：`minPxOverride` 允许低于注册表默认，但不可低于可读极限
 *      MIN_ABSOLUTE_PX（保底不可逃逸）。
 */

/** 可读极限（规则 5 的不可逃逸保底） */
export const MIN_ABSOLUTE_PX = 120;

/** 未标定组件的保守兜底 */
export const DEFAULT_MIN_PX = 240;

/** 单件预估渲染宽的保守估算：未提供列配置时按 4 列估 */
const DEFAULT_TABLE_COLUMNS = 4;
const TABLE_COLUMN_PX = 90;
const TABLE_MIN_PX = 480;

export interface MinFootprintEntry {
  minPx: number;
  /** 按内容推导有效最小宽（如 DataTable 列数）；返回值同样受 MIN_ABSOLUTE_PX 约束 */
  derive?: (widget: WidgetSpec) => number;
}

type WidgetTypeName = WidgetSpec["type"];

/**
 * 组件最小占用注册表（**统一管理**，拍板 #3）：组件内不散逻辑。
 * 未标定的类型由 DEFAULT_MIN_PX 兜底。
 */
export const componentMinFootprint: Record<WidgetTypeName, MinFootprintEntry> = {
  MetricCard: { minPx: 160 },
  AnalyticsChart: { minPx: 320 },
  ComboChart: { minPx: 320 },
  FunnelChart: { minPx: 320 },
  DataTable: {
    minPx: TABLE_MIN_PX,
    derive: (widget) => {
      const config = (widget.chartConfig ?? {}) as {
        columns?: Array<unknown>;
      };
      const columns =
        Array.isArray(config.columns) && config.columns.length > 0
          ? config.columns.length
          : Array.isArray(widget.staticData) && widget.staticData[0]
            ? Object.keys(widget.staticData[0] as Record<string, unknown>).length
            : DEFAULT_TABLE_COLUMNS;
      return Math.max(320, columns * TABLE_COLUMN_PX);
    },
  },
  RankingList: { minPx: 240 },
  InsightBox: { minPx: 280 },
  GaugeProgress: { minPx: 200 },
  SpecChart: { minPx: 320 },
};

/** 有效最小宽：derive（或静态 minPx）与 minPxOverride 取大后再压可读极限保底 */
export function resolveMinPx(widget: WidgetSpec, item: Pick<LayoutGridItem, "minPxOverride">): number {
  const entry = componentMinFootprint[widget.type] ?? { minPx: DEFAULT_MIN_PX };
  const derived = entry.derive ? entry.derive(widget) : entry.minPx;
  return Math.max(item.minPxOverride ?? derived, MIN_ABSOLUTE_PX);
}

/** 降级后的单行布局：line 内各件按有效 span 排布（保证不超 columns） */
export interface EffectiveLine {
  id: string;
  /** fullRow 行（min 侵犯）整行独占 */
  items: Array<{ id: string; span: number; fullRow: boolean; sourceRowId: string }>;
}

export interface EffectiveLayout {
  columns: number;
  lines: EffectiveLine[];
  /** true = 发生了降级（min 侵犯/换行），与声明布局不同 */
  degraded: boolean;
  /**
   * measured = 容器已实测，降级规则生效；
   * passthrough = 无测量环境（jsdom/极旧宿主）→ 按声明布局渲染（旧行为零破坏，
   * 不做保守单列——避免测试与弱环境的行为突变）。浏览器内由 useLayoutEffect +
   * ResizeObserver 保证首帧绘制前测得，无未测帧闪屏。
   */
  mode: "measured" | "passthrough";
}

/**
 * 降级布局计算（纯函数，规则 1–4；无测量时 passthrough）。
 * widget 缺引用的 item 跳过（校验面另行告警）。
 */
export function computeEffectiveRows(
  layout: DashboardLayout,
  widgets: Record<string, WidgetSpec>,
  containerPx: number | null,
): EffectiveLayout {
  const columns = layout.columns;
  const lines: EffectiveLine[] = [];
  let degraded = false;

  // 无测量环境：按声明布局 passthrough（colSpan 封顶列数 + CSS 自动换行 = 旧行为）
  if (containerPx === null || !Number.isFinite(containerPx) || containerPx <= 0) {
    for (const row of layout.rows) {
      const items = row.widgets
        .filter((item) => widgets[item.id])
        .map((item) => ({
          id: item.id,
          span: Math.min(item.colSpan || columns, columns),
          fullRow: false,
          sourceRowId: row.id,
        }));
      lines.push({ id: row.id, items });
    }
    return { columns, lines, degraded: false, mode: "passthrough" };
  }

  const gapPx = layout.gap;
  const colPx = (containerPx - gapPx * (columns - 1)) / columns;

  let currentLine: EffectiveLine | null = null;
  let usedCols = 0;
  const closeLine = () => {
    if (currentLine && currentLine.items.length > 0) lines.push(currentLine);
    currentLine = null;
    usedCols = 0;
  };

  for (const row of layout.rows) {
    // 声明行 = 硬边界：新 Row 从新线开始（不与上一声明行续流）
    closeLine();
    for (const item of row.widgets) {
      const widget = widgets[item.id];
      if (!widget) continue;

      const minPx = resolveMinPx(widget, item);
      // 规则 1：列宽收缩（列数不变）；意图 span 封顶列数
      const wanted = Math.min(item.colSpan || columns, columns);
      // 规则 2：min 侵犯 → 独占整行
      const minViolated = wanted * colPx < minPx;

      if (minViolated) {
        closeLine();
        lines.push({
          id: `${row.id}:${item.id}`,
          items: [{ id: item.id, span: columns, fullRow: true, sourceRowId: row.id }],
        });
        degraded = true;
        continue;
      }

      // 规则 3：行内累计 span 溢出 → 顺延换行（换行 = 相对声明布局的降级）
      if (currentLine === null || usedCols + wanted > columns) {
        if (currentLine && currentLine.items.length > 0) degraded = true;
        closeLine();
      }
      if (currentLine === null) {
        currentLine = { id: `${row.id}:line`, items: [] };
      }
      currentLine.items.push({ id: item.id, span: wanted, fullRow: false, sourceRowId: row.id });
      usedCols += wanted;
    }
  }
  closeLine();

  return { columns, lines, degraded, mode: "measured" };
}

// ---------- 校验面（layoutWarnings）：与渲染期兜底并行，教育 AI ----------

export interface LayoutWarning {
  /** 引用的 widget id（或行 id） */
  id: string;
  widgetType?: WidgetTypeName;
  reason: string;
  suggestion: string;
}

/** 校验参考宽度（缺省 1200px 标准桌面视口） */
export const LAYOUT_REFERENCE_PX = 1200;

/**
 * 校验期布局警告（零 LLM 语义）：min 侵犯 / span 溢出 / 缺失引用。
 * 与渲染期降级并行——渲染兜底保证不破版，警告教育下一轮自修。
 */
export function computeLayoutWarnings(
  layout: DashboardLayout,
  widgets: Record<string, WidgetSpec>,
  opts?: { containerPx?: number },
): LayoutWarning[] {
  const containerPx = opts?.containerPx ?? LAYOUT_REFERENCE_PX;
  const warnings: LayoutWarning[] = [];
  const gapPx = layout.gap;
  const colPx = (containerPx - gapPx * (layout.columns - 1)) / layout.columns;

  for (const row of layout.rows) {
    for (const item of row.widgets) {
      const widget = widgets[item.id];
      if (!widget) {
        warnings.push({
          id: item.id,
          reason: "layout 引用了 widgets 中不存在的部件 id",
          suggestion: "移除该引用或在 widgets 中补齐定义",
        });
        continue;
      }
      const span = Math.min(item.colSpan || layout.columns, layout.columns);
      if (item.colSpan > layout.columns) {
        warnings.push({
          id: item.id,
          widgetType: widget.type,
          reason: `colSpan ${item.colSpan} 超出栅格列数 ${layout.columns}（已按 ${layout.columns} 渲染）`,
          suggestion: `colSpan 不应超过 columns（当前 ${layout.columns}）`,
        });
      }
      const minPx = resolveMinPx(widget, item);
      const estimated = span * colPx;
      if (minPx > estimated) {
        warnings.push({
          id: item.id,
          widgetType: widget.type,
          reason: `${widget.type} 最小宽 ${minPx}px > 当前 span ${span} 预估 ${Math.round(estimated)}px`,
          suggestion: `建议 colSpan 提升至 ${Math.ceil(minPx / colPx)} 或拆分为独立整行`,
        });
      }
    }
  }
  return warnings;
}
