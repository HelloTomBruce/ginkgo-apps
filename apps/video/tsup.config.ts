import { defineConfig } from "tsup";
import { serverInstallBuild, clientRuntimeBuild } from "@ginkgolab/app-build/presets";

/**
 * 双入口构建（@ginkgolab/app-build 预设）：
 * - dist/install.js：npm 安装根出口（宿主从 plugins 目录 resolve 加载）
 * - dist/client-runtime.global.js：客户端 IIFE（manifest.clientEntry 指向），
 *   react 走宿主运行时 shim，UI 运行时与组件内联（浏览器端自包含）
 *
 * 本地开发：`pnpm dev`（watch）+ `ginkgo dev apps/video`。
 * hyperframes 为真实运行时依赖（CLI spawn，经 package-resolution 解析）。
 */
export default defineConfig([
  serverInstallBuild({
    entry: {
      definition: "src/index.ts",
      server: "src/server/index.ts",
      manifestMeta: "src/manifestMeta.ts",
      install: "src/install.ts",
    },
  }),
  clientRuntimeBuild(),
]);
