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
import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";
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

/**
 * ginkgo/no-phantom-deps——apps 下各应用 src 运行时 import 的裸包名必须声明在
 * 最近 package.json 的**任意**依赖字段（dependencies / devDependencies /
 * optionalDependencies / peerDependencies），或等于包自身 name（contract 测试
 * 惯例：自我引用校验）。本仓形态：devDep 会被 tsup 打进 IIFE 产物（external
 * ↔ dependencies 一致性由 scripts/write-dist-manifest.mjs 把守），因此只拦
 * 「任何字段都没声明、仅靠 workspace 提升才能解析」的纯幻影导入。相对路径 /
 * node: 内建 / #subpath 豁免；`import type` / `export type` 构建期擦除，豁免。
 */
const depFields = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const pkgJsonCache = new Map();

function declaredDepsFor(startDir) {
  let dir = path.resolve(startDir);
  while (true) {
    if (pkgJsonCache.has(dir)) return pkgJsonCache.get(dir);
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      const deps = new Set();
      for (const field of depFields) {
        for (const name of Object.keys(pkg[field] ?? {})) deps.add(name);
      }
      if (typeof pkg.name === "string") deps.add(pkg.name);
      pkgJsonCache.set(dir, { deps, pkgPath });
      return pkgJsonCache.get(dir);
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      pkgJsonCache.set(dir, { deps: new Set(), pkgPath: "<none>" });
      return pkgJsonCache.get(dir);
    }
    dir = parent;
  }
}

function barePackageName(source) {
  if (source.startsWith("@")) {
    const parts = source.split("/");
    return parts.length >= 2 ? parts.slice(0, 2).join("/") : source;
  }
  return source.split("/")[0];
}

const noPhantomDeps = {
  meta: {
    type: "problem",
    docs: { description: "运行时 import 的裸包必须声明在最近 package.json 的运行时依赖字段" },
    schema: [],
    messages: {
      undeclared:
        "幻影依赖：'{{name}}' 未声明在 {{pkgPath}} 的任何依赖字段——仅靠 workspace 提升才能解析，换环境安装即断。请加入最近 package.json 的 dependencies 或 devDependencies",
    },
  },
  create(context) {
    const builtins = new Set(builtinModules);
    const fileDir = path.dirname(path.resolve(context.filename));
    const checkSource = (node, source) => {
      if (typeof source !== "string" || source === "") return;
      if (source.startsWith(".") || source.startsWith("/") || source.startsWith("#")) return;
      const name = barePackageName(source);
      if (name.startsWith("node:") || builtins.has(name)) return;
      const { deps, pkgPath } = declaredDepsFor(fileDir);
      if (!deps.has(name)) {
        context.report({ node, messageId: "undeclared", data: { name, pkgPath } });
      }
    };
    return {
      ImportDeclaration(node) {
        if (node.importKind === "type") return;
        checkSource(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.exportKind === "type" || !node.source) return;
        checkSource(node, node.source.value);
      },
      ExportAllDeclaration(node) {
        if (node.exportKind === "type") return;
        checkSource(node, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal") checkSource(node, node.source.value);
      },
    };
  },
};

const ginkgoPlugin = {
  rules: { "named-client-runtime": namedClientRuntime, "no-phantom-deps": noPhantomDeps },
};

export default [
  { ignores: ["node_modules/**", "**/dist/**", "**/publish/**"] },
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
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "no-undef": "off",
      // 核心规则不理解 TS 类型声明（interface 方法签名 / 类型别名的参数被
      // 误报 unused，历史 52 处 warning 大半是这类噪音）。TS 文件统一改用
      // @typescript-eslint/no-unused-vars：类型声明零噪音，实现面未用变量
      // 即 error；`_` 前缀豁免为既定惯例。
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", args: "after-used" },
      ],
    },
  },
  // apps/*/src 与根级 *.mjs（scripts、本配置）共用两道守卫：幻影依赖拦截
  // （全源码面）+ clientRuntime 导出形态（仅 clientRuntime.ts）。负例实验
  // 记录见各规则注释。
  {
    files: ["apps/*/src/**", "**/*.mjs"],
    plugins: { ginkgo: ginkgoPlugin },
    rules: { "ginkgo/no-phantom-deps": "error" },
  },
  {
    files: ["apps/*/src/clientRuntime.ts"],
    plugins: { ginkgo: ginkgoPlugin },
    rules: { "ginkgo/named-client-runtime": "error" },
  },
  // 领域组件库边界（架构重构 Phase 3 / T3.1）：apps/*/src/*-lib/** 回归纯
  // client 组件库——禁 import node: 内建（server 能力一律放 src/server/**，
  // 参考实现 apps/analytics：dashboard-lib ↔ server/dsl 的分界）。
  {
    files: ["apps/*/src/*-lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:*", "node:"],
              message: "领域组件库必须保持 client 纯净：node: 内建属于 server 域（src/server/**）",
            },
          ],
        },
      ],
    },
  },
];
