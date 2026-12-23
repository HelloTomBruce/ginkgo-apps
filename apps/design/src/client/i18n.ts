"use client";

/**
 * design 客户端自持字典（ppt/analytics i18n 同款机制）：
 * 插件自绘组件的文案留在应用包内，经宿主 `window.__GINKGO_RUNTIME__.useT`
 * 读取当前界面语言并随切换重渲染；旧宿主/测试环境回落中文静态字典。
 *
 * 字典按组件域拆分：./i18n/<locale>.<domain>.ts——聚合出口（DICTS /
 * useDesignT）唯一。
 */
import { zh_CN_common } from "./i18n/zh-CN.common";
import { zh_CN_canvas } from "./i18n/zh-CN.canvas";
import { zh_CN_data } from "./i18n/zh-CN.data";
import { zh_CN_system } from "./i18n/zh-CN.system";
import { zh_CN_files } from "./i18n/zh-CN.files";
import { en_US_common } from "./i18n/en-US.common";
import { en_US_canvas } from "./i18n/en-US.canvas";
import { en_US_data } from "./i18n/en-US.data";
import { en_US_system } from "./i18n/en-US.system";
import { en_US_files } from "./i18n/en-US.files";

const DICTS: Record<string, Record<string, string>> = {
  "zh-CN": {
    ...zh_CN_common,
    ...zh_CN_canvas,
    ...zh_CN_data,
    ...zh_CN_system,
    ...zh_CN_files,
  },
  "en-US": {
    ...en_US_common,
    ...en_US_canvas,
    ...en_US_data,
    ...en_US_system,
    ...en_US_files,
  },
};

type RuntimeI18n = {
  useT?: (
    dicts: Record<string, Record<string, string>>,
  ) => (key: string, vars?: Record<string, string | number>) => string;
};

function fallbackT(key: string, vars?: Record<string, string | number>): string {
  let text = DICTS["zh-CN"][key] || key;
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
export function useDesignT(): (key: string, vars?: Record<string, string | number>) => string {
  const runtime =
    typeof window !== "undefined"
      ? (window as unknown as { __GINKGO_RUNTIME__?: RuntimeI18n }).__GINKGO_RUNTIME__
      : undefined;
  if (typeof runtime?.useT === "function") {
    const raw = runtime.useT(DICTS);
    return (key, vars) => {
      // 两级回落（ppt 评审 C-4 同款）：宿主缺键/空串 → zh 字典 → key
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
