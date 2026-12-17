#!/usr/bin/env node
/**
 * verify-client-runtime：client-runtime.global.js 产物形态冒烟（构建链守卫）。
 *
 * 为什么需要：clientRuntime 的两个历史事故都只能在**运行期**暴露——
 * 1. 双层嵌套导出（`const __GINKGO_PLUGIN__ = {...}` 再导出）→ 宿主读取落空，
 *    工作台退化文件树（design 首发实测，见 apps/design/src/clientRuntime.ts 注释）；
 * 2. 服务端模块误入 bundle（缺 `platform: "browser"`）→ 浏览器抛
 *    `process is not defined`（README 契约速查 3）。
 *
 * 本脚本在 jsdom + node:vm 沙箱中**真实求值**产物：
 * - 沙箱模拟浏览器：预置宿主运行时 shim 所需的 `__GINKGO_RUNTIME__`（松散
 *   代理对象，任意属性访问返回可调用值），且**不提供 process**——求值期引用
 *   process 即抛错（对齐宿主浏览器环境）；
 * - 断言插件形态：`__GINKGO_PLUGIN__` 顶层 `WorkspaceComponent` 必须是函数，
 *   且不得出现 `default` / `__GINKGO_PLUGIN__` 嵌套键（双层嵌套签名）。
 *
 * 用法（各应用 build 链收尾调用，cwd = 应用目录）：
 *   "build": "tsup && node ../../scripts/write-dist-manifest.mjs && node ../../scripts/verify-client-runtime.mjs"
 *
 * 可选：`--require dashboardLibrary,SourcePicker` 追加必导出断言。
 * 测试通道：`GINKGO_VERIFY_BUNDLE=<path>` 覆盖产物路径（负例实验用）。
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import vm from "node:vm";
import { JSDOM } from "jsdom";

const args = process.argv.slice(2);
const requireFlagIdx = args.indexOf("--require");
const extraRequired =
  requireFlagIdx !== -1 ? (args[requireFlagIdx + 1] ?? "").split(",").filter(Boolean) : [];

const appDir = process.cwd();
const bundlePath = process.env.GINKGO_VERIFY_BUNDLE
  ? path.resolve(process.env.GINKGO_VERIFY_BUNDLE)
  : path.join(appDir, "dist", "client-runtime.global.js");
const pkgName = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf-8")).name;
  } catch {
    return path.basename(appDir);
  }
})();

if (!fs.existsSync(bundlePath)) {
  console.error(`[client-runtime] ${pkgName}: 产物缺失 ${bundlePath}——先跑 tsup（clientRuntimeBuild）`);
  process.exit(1);
}
const code = fs.readFileSync(bundlePath, "utf-8");

/** 松散函数：任意属性访问 / 调用都返回自身形态（模拟 React API 面的未知用法） */
function makeLooseFn() {
  const fn = function loose() {};
  return new Proxy(fn, {
    get(_t, key) {
      if (key === Symbol.toPrimitive) return () => "";
      if (key === "prototype" || key === "name") return Reflect.get(fn, key);
      return makeLooseFn();
    },
    apply() {
      return makeLooseFn();
    },
  });
}
const looseApi = new Proxy({}, { get: (_t, key) => (typeof key === "symbol" ? undefined : makeLooseFn()) });

// 模拟浏览器宿主：jsdom 全局 + 假 ginkgo 运行时 + 无 process
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://ginkgo.local/",
  pretendToBeVisual: true,
});
const sandbox = { console };
for (const key of Object.getOwnPropertyNames(dom.window)) {
  if (key === "window" || key === "self" || key === "globalThis") continue;
  let value;
  try {
    value = dom.window[key];
  } catch {
    continue; // 跨域守卫等访问即抛的属性跳过
  }
  try {
    sandbox[key] = value;
  } catch {
    /* 只读属性跳过 */
  }
}
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.globalThis = sandbox;
// 假宿主运行时：整个 __GINKGO_RUNTIME__ 用松散代理——react 系 shim 读
// { React, jsxRuntime }，UI 运行时 shim（@openuidev/react-lang）另读
// { createLibrary, defineComponent, Renderer }；任意属性访问都返回可调用值，
// 覆盖 shim 面的全部键而无需逐一枚举。
sandbox.__GINKGO_RUNTIME__ = looseApi;

const context = vm.createContext(sandbox);
let plugin;
try {
  vm.runInContext(code, context, { filename: path.basename(bundlePath) });
  plugin = sandbox.__GINKGO_PLUGIN__;
} catch (error) {
  console.error(
    `[client-runtime] ${pkgName}: 产物求值失败——浏览器环境（无 process）下抛错：\n  ${error?.message}`,
  );
  process.exit(1);
}

const keys = plugin && typeof plugin === "object" ? Object.keys(plugin) : [];
const fail = (message) => {
  console.error(`[client-runtime] ${pkgName}: ${message}\n  实际顶层导出: [${keys.join(", ")}]`);
  process.exit(1);
};

if (!plugin || typeof plugin !== "object") {
  fail("插件全局缺失或非对象——tsup globalName 未按预期挂载 __GINKGO_PLUGIN__");
}
if (typeof plugin.WorkspaceComponent !== "function") {
  fail("顶层 WorkspaceComponent 必须是函数（export { X as WorkspaceComponent } 契约）");
}
if ("default" in plugin) {
  fail("出现 default 键——双层嵌套导出签名（宿主读取落空，工作台退化为文件树）");
}
if ("__GINKGO_PLUGIN__" in plugin) {
  fail("出现嵌套 __GINKGO_PLUGIN__ 键——双层嵌套导出签名（design 首发事故形态）");
}
for (const name of extraRequired) {
  if (!(name in plugin)) fail(`缺少必导出: ${name}（--require 断言）`);
}

console.log(
  `[client-runtime] ${pkgName}: 产物冒烟通过（顶层导出 [${keys.join(", ")}]，浏览器沙箱求值无 process 泄漏）`,
);
