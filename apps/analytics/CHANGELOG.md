# @ginkgolab/app-analytics

## 0.4.6

### Patch Changes

- 32a201d: manifest 契约内联与双通道对齐：manifestMeta 补 clientEntry/package 内联（对齐 ppt/video 规范形态，install.ts 简化为直接引用）；install 通道 server 补 requiredCapabilities（与 dev 通道能力面对齐）。安装产物依赖闭包不变——ai 维持内联态（产物零外部 ai 导入，registry dependencies 无 ai），满足基座 R2 供给语义与白名单过渡条目摘除条件。

  **依赖闭包收敛到产物导入面（bundledDeps 断言驱动）**：manifest 声明 `bundledDeps: []`（dependencies 全部为产物外部导入面：契约包白名单供给 / registry 私有树）。移除 5 个数据/文件驱动（@clickhouse/client、@duckdb/node-api、exceljs、mysql2、pg——经 datasources 间接消费，其自带依赖闭包，R2 下驱动供给与解析责任移交 datasources 侧）与 react-dom（产物无导入面）；新增声明 react / lucide-react / @openuidev/react-lang（同构 dashboardCapture 模块图依赖，白名单供给版本对齐）。构建挂 assertBundledDeps 断言（基座 0.4.3）。

- b8c827a: 客户端契约补 `workspaceMount: true`，并配齐完整能力链：`needsWorkspace: true` + `requiredCapabilities` 增加 `workspace_sandbox` / `filesystem` / `bash`（install 通道工厂同源声明，parity 守卫锁定）。挂载本地文件夹为工作区后，可直接分析其中的 CSV/Excel 等文件数据源（侧栏「选择文件夹」开关，与 ppt/video/design 三应用对齐）。
