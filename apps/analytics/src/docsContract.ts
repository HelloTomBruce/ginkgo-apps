import { analyticsManifest } from "./manifestMeta.ts";

/**
 * docsContract：README manifest 契约区块的单一事实源投影。
 *
 * README 区块从 manifestMeta 常量生成（代码 → 文档单向），防双处手抄漂移
 * （ppt 布局契约同款模式：历史事故 = README chart 行漏同步 11 型扩展）。
 *
 * 消费方：docsContract.test.ts（防漂移门禁）、scripts/gen-docs.ts（重写区块）。
 */
export const MANIFEST_CONTRACT_BEGIN =
  "<!-- BEGIN:auto:manifest-contract（scripts/gen-docs.ts 从 manifestMeta 常量生成；手工编辑会红 docsContract.test） -->";
export const MANIFEST_CONTRACT_END = "<!-- END:auto:manifest-contract -->";

/** manifest 契约区块（四项平台门值全部从常量派生） */
export function buildManifestContractSection(): string {
  const m = analyticsManifest;
  if (!m.package) {
    throw new Error("manifestMeta 缺 package 声明（install 通道 client-entry 路由双字段门禁必需）");
  }
  if (!m.engines?.platform) {
    throw new Error("manifestMeta 缺 engines.platform 声明（平台兼容门必需）");
  }
  if (!m.clientEntry) {
    throw new Error("manifestMeta 缺 clientEntry 声明（IIFE 通道装载必需）");
  }
  return [
    "### manifest 契约（自动生成区块）",
    "",
    "| 字段 | 值 |",
    "| --- | --- |",
    "| engines.platform | `" +
      m.engines.platform +
      "`（基准 = PLATFORM_APP_API_VERSION 0.3.0，不是平台 npm 版本） |",
    "| clientAbi | " + m.clientAbi + " |",
    "| clientEntry | `" + m.clientEntry + "` |",
    "| package | `" + m.package + "` |",
  ].join("\n");
}

/** 用生成内容重写 README 区块（gen-docs 脚本逻辑，纯函数化便于测试） */
export function applyManifestContractSection(readme: string): string {
  const begin = readme.indexOf(MANIFEST_CONTRACT_BEGIN);
  const end = readme.indexOf(MANIFEST_CONTRACT_END);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error("README 缺少 manifest-contract 标记对（BEGIN/END），无法定位生成区块");
  }
  const before = readme.slice(0, begin + MANIFEST_CONTRACT_BEGIN.length);
  const after = readme.slice(end);
  return before + "\n" + buildManifestContractSection() + "\n" + after;
}
