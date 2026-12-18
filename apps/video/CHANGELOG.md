# @ginkgolab/app-video

## 0.4.6

### Patch Changes

- 14d7d2a: cliBridge 补 hyperframes 外部依赖标记：运行时 package-resolution 依赖（CLI spawn）无静态导入面，bundledDeps 断言会误判为「已内联零安装」而跳过安装。标记经 `hyperframes/api` 纯函数入口副作用导入实现（package.json 路径不可导入——esbuild 外发的 JSON 导入缺 import attribute，Node ESM 载入即抛错）。
