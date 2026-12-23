"use client";

/**
 * video 客户端自持字典（四应用同构机制，design 模板照抄）：
 * 插件自绘组件的文案留在应用包内，经宿主 `window.__GINKGO_RUNTIME__.useT`
 * 读取当前界面语言并随切换重渲染；旧宿主/测试环境回落中文静态字典。
 *
 * 字典按组件域拆分：./i18n/<locale>.<domain>.ts——聚合出口（DICTS /
 * useVideoT）唯一。纯函数构造器（方案卡选择 prompt / parseTimeline）不走
 * hook，经 videoFallbackT 显式传入 t（组件调用处传 useVideoT 结果，
 * 直测/旧宿主走 zh 回落）。
 */
import { zh_CN_common } from "./i18n/zh-CN.common";
import { zh_CN_workspace } from "./i18n/zh-CN.workspace";
import { zh_CN_cards } from "./i18n/zh-CN.cards";
import { en_US_common } from "./i18n/en-US.common";
import { en_US_workspace } from "./i18n/en-US.workspace";
import { en_US_cards } from "./i18n/en-US.cards";

const DICTS: Record<string, Record<string, string>> = {
  "zh-CN": {
    ...zh_CN_common,
    ...zh_CN_workspace,
    ...zh_CN_cards,
  },
  "en-US": {
    ...en_US_common,
    ...en_US_workspace,
    ...en_US_cards,
  },
};

type RuntimeI18n = {
  useT?: (
    dicts: Record<string, Record<string, string>>,
  ) => (key: string, vars?: Record<string, string | number>) => string;
};

export type VideoT = (key: string, vars?: Record<string, string | number>) => string;

function fallbackT(key: string, vars?: Record<string, string | number>): string {
  let text = DICTS["zh-CN"][key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/** zh 静态回落翻译器：纯函数构造器（prompt 生成器 / parseTimeline）的默认 t */
export const videoFallbackT: VideoT = fallbackT;

/**
 * 插件自持翻译 hook：优先用宿主 shim 的 useT（切换语言即重渲染），
 * 旧宿主/测试环境回落中文静态字典。返回的 t 支持 {name} 变量替换。
 */
export function useVideoT(): VideoT {
  const runtime =
    typeof window !== "undefined"
      ? (window as unknown as { __GINKGO_RUNTIME__?: RuntimeI18n }).__GINKGO_RUNTIME__
      : undefined;
  if (typeof runtime?.useT === "function") {
    const raw = runtime.useT(DICTS);
    return (key, vars) => {
      // 两级回落（design 评审 C-4 同款）：宿主缺键/空串 → zh 字典 → key
      const template = raw(key) || DICTS["zh-CN"][key] || key;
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
