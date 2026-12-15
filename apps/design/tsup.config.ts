import { defineConfig } from "tsup";
import { serverInstallBuild, clientRuntimeBuild } from "@ginkgolab/app-build/presets";

/**
 * 双入口构建（@ginkgolab/app-build 预设）：
 * - dist/install.js：npm 安装根出口（宿主从 plugins 目录 resolve 加载）
 * - dist/client-runtime.global.js：客户端 IIFE（manifest.clientEntry 指向），
 *   WorkspaceComponent 经 shim 与宿主共用同一 React 实例
 *
 * 本地开发：`pnpm dev`（watch）+ `ginkgo dev apps/design` —— 产物变化平台自动重启。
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
