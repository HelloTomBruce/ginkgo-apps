import { defineConfig } from "vitest/config";
import path from "node:path";

// dev-link 形态：@ginkgolab/* 指向基座仓（../ginkgo/packages/*），其依赖链
// （组件库 / radix / openuidev / recharts）各自解析 react，可能产生双 React
// 实例 → Hook 组件报 "Cannot read properties of null"。两手收敛：
// 1) server.deps.inline 把基座链上的包交给 Vite 处理（external 依赖走 Node
//    原生解析，dedupe/alias 不生效）；
// 2) resolve.dedupe 强制 react 家族与 DSL 引擎单一实例。
const RM = path.resolve(import.meta.dirname, "../../node_modules");

// 本地契约联调：新契约（权限模型 v2 ExecutionPolicy/actionPolicies、
// EXECUTION_POLICY_VERSION、AppToolsContext）尚未发版，npm @ginkgolab/app-sdk
// 0.5.0 无这些导出——类型与常量指向基座仓 app-sdk 源码。构建时 tsup 同步 alias
// 把新契约内联进产物；平台发版（app-sdk 含 execution 契约）后移除本条与
// tsup/tsconfig 的对应别名，回退 registry 版本。
const SDK_SRC = path.resolve(import.meta.dirname, "../../../ginkgo/packages/ginkgo-app-sdk/src/index.ts");

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "react-is", "scheduler", "@openuidev/react-lang", "@openuidev/lang-core"],
    alias: [
      // react 全家族显式枚举（Vite alias replacement 仅支持字符串；基座链 inline
      // 后其内部 react 导入经此处收敛到本仓单实例）
      { find: "react/jsx-runtime", replacement: `${RM}/react/jsx-runtime` },
      { find: "react/jsx-dev-runtime", replacement: `${RM}/react/jsx-dev-runtime` },
      { find: /^react$/, replacement: `${RM}/react/index.js` },
      { find: /^react-dom$/, replacement: `${RM}/react-dom/index.js` },
      { find: "react-dom/client", replacement: `${RM}/react-dom/client.js` },
      { find: "react-dom/server", replacement: `${RM}/react-dom/server.node.js` },
      { find: /^react-is$/, replacement: `${RM}/react-is/index.js` },
      { find: /^scheduler$/, replacement: `${RM}/scheduler/index.js` },
      // 基座链上的 UI 依赖整体重定向到本仓副本——它们内部再 import react 时
      // 解析到本仓实例，从源头消灭双 React（前缀匹配，子路径自动跟随）
      { find: "lucide-react", replacement: `${RM}/lucide-react` },
      { find: "recharts", replacement: `${RM}/recharts` },
      { find: "@openuidev", replacement: `${RM}/@openuidev` },
      { find: "react-remove-scroll", replacement: `${RM}/react-remove-scroll` },
      { find: "react-style-singleton", replacement: `${RM}/react-style-singleton` },
      // app-sdk 新契约（见 SDK_SRC 注释）
      { find: /^@ginkgolab\/app-sdk$/, replacement: SDK_SRC },
    ],
  },
  test: {
    environment: "jsdom",
    // jsdom 每 worker 复用（此前每测试文件重建一次，app-ppt 达 23 次/14.5s）；
    // vmThreads 保持文件级隔离，仅共享同一 jsdom 实例与 worker 进程
    pool: "vmThreads",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["src/test/setup.ts"],
  },
});
