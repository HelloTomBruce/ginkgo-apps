import path from "node:path";
import { defineConfig } from "tsup";
import { serverInstallBuild, clientRuntimeBuild } from "@ginkgolab/app-build/presets";

// app-sdk 新契约本地联调别名（与 vitest.config 的 SDK_SRC 同源注释——平台发版
// 后三处一并移除）：构建期把新契约内联进产物，运行时零裸依赖
const SDK_SRC = path.resolve(import.meta.dirname, "../../../ginkgo/packages/ginkgo-app-sdk/src/index.ts");

/**
 * 双入口构建（@ginkgolab/app-build 预设）：
 * - dist/install.js：npm 安装根出口（宿主从 plugins 目录 resolve 加载）
 * - dist/client-runtime.global.js：客户端 IIFE（manifest.clientEntry 指向），
 *   react 走宿主运行时 shim，UI 运行时与组件内联（浏览器端自包含）
 *
 * 本地开发：`pnpm dev`（watch）+ `ginkgo dev apps/ppt`。
 */
export default defineConfig([
  {
    ...serverInstallBuild({
      entry: {
        definition: "src/index.ts",
        server: "src/server/index.ts",
        manifestMeta: "src/manifestMeta.ts",
        install: "src/install.ts",
      },
      // pptxgenjs/sharp 由 dependencies 供真实运行时解析（sharp 为原生绑定；
      // diagram 资产目录不可内联）——保持 external，不在预设 noExternal 内
    }),
    alias: { "@ginkgolab/app-sdk": SDK_SRC },
  },
  {
    ...clientRuntimeBuild(),
    alias: { "@ginkgolab/app-sdk": SDK_SRC },
  },
]);
