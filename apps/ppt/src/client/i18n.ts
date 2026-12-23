"use client";

/**
 * ppt 客户端自持字典（架构对齐 P4，analytics i18n 同款机制）：
 * 插件自绘组件的文案留在应用包内，经宿主 `window.__GINKGO_RUNTIME__.useT`
 * 读取当前界面语言并随切换重渲染；旧宿主/测试环境回落中文静态字典。
 *
 * 字典按组件域拆分：./i18n/<locale>.<domain>.ts——聚合出口（DICTS /
 * usePptT）唯一。
 */
import { zh_CN_workspace } from "./i18n/zh-CN.workspace";
import { zh_CN_artifacts } from "./i18n/zh-CN.artifacts";
import { zh_CN_styleLibrary } from "./i18n/zh-CN.styleLibrary";
import { zh_CN_common } from "./i18n/zh-CN.common";
import { en_US_workspace } from "./i18n/en-US.workspace";
import { en_US_artifacts } from "./i18n/en-US.artifacts";
import { en_US_styleLibrary } from "./i18n/en-US.styleLibrary";
import { en_US_common } from "./i18n/en-US.common";

const DICTS: Record<string, Record<string, string>> = {
  "zh-CN": {
    ...zh_CN_workspace,
    ...zh_CN_artifacts,
    ...zh_CN_styleLibrary,
    ...zh_CN_common,
  },
  "en-US": {
    ...en_US_workspace,
    ...en_US_artifacts,
    ...en_US_styleLibrary,
    ...en_US_common,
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
export function usePptT(): (key: string, vars?: Record<string, string | number>) => string {
  const runtime =
    typeof window !== "undefined"
      ? (window as unknown as { __GINKGO_RUNTIME__?: RuntimeI18n }).__GINKGO_RUNTIME__
      : undefined;
  if (typeof runtime?.useT === "function") {
    const raw = runtime.useT(DICTS);
    return (key, vars) => {
      // 两级回落（评审 C-4）：宿主缺键/空串 → zh 字典 → key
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
