# dashboard-lib 公共出口消费方盘点（Phase 0 / T0.2）

> 2026-12-22 全仓扫描（apps/ + packages/，排除 dist/publish/node_modules）。
> 用途：Phase 3 T3.2（出口收窄）的安全依据。

## 核心结论

1. **`@ginkgolab/app-analytics` 根出口在包外零消费**——apps 与 packages 无任何文件
   import 本包。出口收窄是纯包内改动，不涉及跨包协商。
2. 包内消费 dashboard-lib 的文件共 20 个：client/ 5 个、server/ 11 个、
   isomorphic/ 2 个、manifest 与 clientRuntime 各 1 个。
3. **`serverLibrary` 是被引最多的出口（5 处消费）**——印证 T3.1（迁出
   serverLibrary/docGenerator）是 Phase 3 优先项；迁出后这 5 处改 import 路径即可。

## 允许保留在公共出口的名字（T3.2 白名单基线）

按"实际被包内非 dashboard-lib 代码消费"盘点（含类型）：

| 名字 | 消费处数 | 去向建议 |
| --- | --- | --- |
| serverLibrary | 5 | T3.1 迁出至 server 域，出口移除 |
| jsonToUiSpec | 2 | 保留（渲染引擎接缝） |
| analyticsLibrary | 5 | 保留（核心交付物） |
| createParser | 5 | 保留（解析接缝） |
| extractQueryRows | 3 | 保留（isomorphic 消费） |
| useDashboardLibrary | 2 | 保留（client 契约） |
| downloadDashboardSnapshot | 2 | 保留 |
| captureDashboardQueries | 2 | 保留 |
| setPreviewQueryUrl | 1 | 保留（端点注入接缝） |
| componentCatalog / componentDemos | 2 | 保留（目录模态数据） |
| DashboardScopeProvider | 1 | 保留（作用域入口）；**emitFilterChange / DashboardScopeContext 等总线原语零外部消费 → 全部收回深引** |
| rowPropFor / isValidTransformSpec / applyTransform / evaluateTimeMacros / parseDashboardSnapshot / renderComponentKitDocumentation | 各 1-2 | 属机制面，随消费方迁移评估（多为 server 侧 → 跟随 T3.1） |
| DashboardRecord / DashboardSummary / TransformSpec（类型） | 5 | 保留或改从 isomorphic 深引（类型唯一事实源已在 isomorphic） |
| parseProp（parseArrayProp） | 0 外部消费 | 收回 internal |
| CSV 工具（toCsvContent 等，from components 过桥） | 0 外部消费 | 移除过桥导出，消费方直引 @ginkgolab/components |

## 执行注记（供 Phase 3）

- 收窄动作 = ①index.ts 删除白名单外导出 ②零消费项直接删 ③有消费项改深引
- 每步跑 `pnpm --filter @ginkgolab/app-analytics build`（verify-client-runtime 冒烟
  会立刻暴露 clientRuntime 通道断链）+ 全量测试
