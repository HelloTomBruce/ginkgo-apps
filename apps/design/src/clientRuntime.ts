import type { AppClientRuntimeExports } from "@ginkgolab/app-sdk";
import { DesignStudioViewer } from "./client/DesignStudioViewer";

/**
 * 客户端 IIFE 入口（globalName __GINKGO_PLUGIN__）。
 *
 * react 经构建期 shim 指向 window.__GINKGO_RUNTIME__（宿主注入的同一实例），
 * 与基础纯数据契约（clientContract）在浏览器由宿主 clientRuntimeMerge 合并。
 */
const __GINKGO_PLUGIN__ = {
  WorkspaceComponent: DesignStudioViewer,
} satisfies Partial<AppClientRuntimeExports>;

export { __GINKGO_PLUGIN__ };
