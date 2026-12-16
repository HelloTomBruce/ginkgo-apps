/**
 * 客户端 IIFE 入口（globalName __GINKGO_PLUGIN__，analytics/video 同款命名
 * 导出形态）。
 *
 * react 经构建期 shim 指向 window.__GINKGO_RUNTIME__（宿主注入的同一实例），
 * 与基础纯数据契约（clientContract）在浏览器由宿主 clientRuntimeMerge 合并。
 *
 * 注意：必须用具名导出（export { X as WorkspaceComponent }），不得声明
 * `const __GINKGO_PLUGIN__ = {...}` 再导出自身——tsup 会把它包进 exports
 * 命名空间，宿主全局取到的形状变成 { __GINKGO_PLUGIN__: {...} } 嵌套一层，
 * WorkspaceComponent 读取落空 → 工作台退化为文件树兜底（design dev-link 实测）。
 */
export { DesignStudioViewer as WorkspaceComponent } from "./client/DesignStudioViewer";
