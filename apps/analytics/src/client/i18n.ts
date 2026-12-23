"use client";

/**
 * analytics 客户端自持字典（i18n-plan §4.3）：
 * 插件自绘组件的文案留在应用包内，经宿主 `window.__GINKGO_RUNTIME__.useT`
 * 读取当前界面语言并随切换重渲染；旧宿主未暴露 shim 时回落中文。
 *
 * 字典按组件域拆分（Phase 4 / T4.3）：./i18n/<locale>.<domain>.ts——
 * 聚合出口（DICTS / useAnalyticsT / formatRelativeTime）不变。
 */
import { zh_CN_dashboards } from "./i18n/zh-CN.dashboards";
import { zh_CN_crossSource } from "./i18n/zh-CN.crossSource";
import { zh_CN_canvas } from "./i18n/zh-CN.canvas";
import { zh_CN_methodology } from "./i18n/zh-CN.methodology";
import { zh_CN_common } from "./i18n/zh-CN.common";
import { en_US_dashboards } from "./i18n/en-US.dashboards";
import { en_US_crossSource } from "./i18n/en-US.crossSource";
import { en_US_canvas } from "./i18n/en-US.canvas";
import { en_US_methodology } from "./i18n/en-US.methodology";
import { en_US_common } from "./i18n/en-US.common";

const DICTS: Record<string, Record<string, string>> = {
  "zh-CN": {
    ...zh_CN_dashboards,
    ...zh_CN_crossSource,
    ...zh_CN_canvas,
    ...zh_CN_methodology,
    ...zh_CN_common,
  },
  "en-US": {
    ...en_US_dashboards,
    ...en_US_crossSource,
    ...en_US_canvas,
    ...en_US_methodology,
    ...en_US_common,
  },
};

type RuntimeI18n = {
  useT?: (
    dicts: Record<string, Record<string, string>>,
  ) => (key: string, vars?: Record<string, string | number>) => string;
};

function fallbackT(key: string, vars?: Record<string, string | number>): string {
  let text = DICTS["zh-CN"][key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * 插件自持翻译 hook：优先用宿主 shim 的 useT（切换语言即重渲染），
 * 旧宿主/测试环境回落中文静态字典。返回的 t 支持 {name} 变量替换。
 */
export function useAnalyticsT(): (key: string, vars?: Record<string, string | number>) => string {
  const runtime =
    typeof window !== "undefined"
      ? (window as unknown as { __GINKGO_RUNTIME__?: RuntimeI18n }).__GINKGO_RUNTIME__
      : undefined;
  if (typeof runtime?.useT === "function") {
    const raw = runtime.useT(DICTS);
    return (key, vars) => {
      const template = raw(key) ?? key;
      if (!vars) return template;
      let text = template;
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
      return text;
    };
  }
  return fallbackT;
}

/** 相对时间格式化（侧栏收藏列表与预览头部共用） */
export function formatRelativeTime(
  timestamp: number,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffMinutes < 1) return t("time.justNow");
  if (diffMinutes < 60) return t("time.minutesAgo", { count: diffMinutes });
  if (diffHours < 24) return t("time.hoursAgo", { count: diffHours });
  if (diffDays === 1) return t("time.yesterday");
  if (diffDays < 7) return t("time.daysAgo", { count: diffDays });
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}
