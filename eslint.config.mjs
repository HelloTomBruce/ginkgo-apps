/**
 * ginkgo-apps ESLint 基线（flat config）。
 *
 * 自定义守卫：ginkgo/named-client-runtime——clientRuntime.ts 禁止声明
 * `__GINKGO_PLUGIN__` 常量（含 export const）。历史事故：`const
 * __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 包成双层嵌套，宿主读取落空、
 * 工作台退化文件树（design 首发实测）。正确形态：具名导出
 * `export { X as WorkspaceComponent }`。产物层兜底 =
 * scripts/verify-client-runtime.mjs（双层嵌套签名冒烟），本规则在源码层
 * 提前拦截。
 */
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

const namedClientRuntime = {
  meta: {
    type: "problem",
    docs: {
      description: "clientRuntime.ts 必须具名导出插件插槽，禁止声明 __GINKGO_PLUGIN__ 常量",
    },
    schema: [],
    messages: {
      noPluginConst:
        "禁止声明 __GINKGO_PLUGIN__ 常量——`const __GINKGO_PLUGIN__ = {...}` 再导出会被 tsup 包成双层嵌套，宿主读取落空。请用具名导出：export { X as WorkspaceComponent }",
    },
  },
  create(context) {
    return {
      "VariableDeclarator[id.name='__GINKGO_PLUGIN__']"(node) {
        context.report({ node, messageId: "noPluginConst" });
      },
    };
  },
};

export default [
  { ignores: ["node_modules/**", "**/dist/**", "**/publish/**", "tasks/**"] },
  js.configs.recommended,
  // Node 脚本（根与应用级 scripts/*.mjs）：Node 全局
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  // TS/TSX（isomorphic 代码，浏览器+Node 双面）：全局并集；仅用 tseslint
  // parser（不启用类型感知规则，基线轻量）；no-undef 关闭（tsc --noEmit 管）
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tseslint.parser,
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      "no-undef": "off",
      // unused-vars 为 warn 级存量债（约 70 处：解构未用字段 / 测试 mock 回调
      // 参数），收敛为 error 列入后续小任务；`_` 前缀豁免为既定惯例。
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", args: "after-used" }],
    },
  },
  {
    files: ["apps/*/src/clientRuntime.ts"],
    plugins: { ginkgo: { rules: { "named-client-runtime": namedClientRuntime } } },
    rules: { "ginkgo/named-client-runtime": "error" },
  },
];
