# @ginkgolab/app-ppt

## 0.4.6

### Patch Changes

- 32a201d: 移除 dashboardToolbar title-only 声明：声明存在即参与看板 REST 宿主解析（artifactHost），与 analytics 双声明导致收藏动作被路由到未实现 httpHandlers 的 ppt，报"未声明 HTTP 路由面"。analytics 成为唯一声明者，收藏路由恢复正确解析。工具条标题定制（"版式预览"）随移除回落默认；恢复前提 = 实现 httpHandlers。

  同时声明 `manifest.bundledDeps: []`（基座 0.4.3 安装态供给契约：dependencies（sharp）全部为产物外部导入面，无内联 dependencies）。
