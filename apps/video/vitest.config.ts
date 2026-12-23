import { defineConfig } from "vitest/config";
import path from "node:path";

// dev-link 形态：@ginkgolab/* 指向基座仓（../ginkgo/packages/*），其依赖链
// （组件库 / radix / openuidev / lucide-react）各自解析 react，可能产生双
// React 实例 → Hook 组件报 "Cannot read properties of null"（T2 引入
// PlainDialog 后实测踩中，StyleTemplateModal/VideoWorkspace 6 例红）。
// 两手收敛（ppt vitest.config 同款配置）：
// 1) resolve.dedupe 强制 react 家族与 DSL 引擎单一实例；
// 2) react 全家族与基座链 UI 依赖显式 alias 到本仓副本——它们内部再 import
//    react 时解析到本仓实例，从源头消灭双 React（前缀匹配，子路径自动跟随）。
const RM = path.resolve(import.meta.dirname, "../../node_modules");

export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "react-is", "scheduler", "@openuidev/react-lang", "@openuidev/lang-core"],
    alias: [
      { find: "react/jsx-runtime", replacement: `${RM}/react/jsx-runtime` },
      { find: "react/jsx-dev-runtime", replacement: `${RM}/react/jsx-dev-runtime` },
      { find: /^react$/, replacement: `${RM}/react/index.js` },
      { find: /^react-dom$/, replacement: `${RM}/react-dom/index.js` },
      { find: "react-dom/client", replacement: `${RM}/react-dom/client.js` },
      { find: "react-dom/server", replacement: `${RM}/react-dom/server.node.js` },
      { find: /^react-is$/, replacement: `${RM}/react-is/index.js` },
      { find: /^scheduler$/, replacement: `${RM}/scheduler/index.js` },
      { find: "lucide-react", replacement: `${RM}/lucide-react` },
      { find: "recharts", replacement: `${RM}/recharts` },
      { find: "@openuidev", replacement: `${RM}/@openuidev` },
      { find: "react-remove-scroll", replacement: `${RM}/react-remove-scroll` },
      { find: "react-style-singleton", replacement: `${RM}/react-style-singleton` },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // 组件测试文件（.test.tsx）用文件内 docblock `@vitest-environment jsdom`
    // 逐文件声明 DOM 环境：默认环境保持 node（服务端工具测试零开销）。
  },
});
