/**
 * analytics DSL 服务面域（Phase 3 / T3.1：自 dashboard-lib 迁入，原
 * dashboard-lib/server.ts 的出口面逐项保留）——serverLibrary（组件 kit schema
 * 面）、解析器/序列化、kit 文档生成器、DSL 校验器。全部 isomorphic 纯实现，
 * 无 "use client"、无 React 运行时、无 node: 内置依赖。
 *
 * 机制件留守基座（v2 归账 §6）：createServerLibrary/serverRoot/文档生成器原语
 * 归 @ginkgolab/components/server（ppt 同样消费），此处仅绑定 analytics 域组件。
 */
export {
  serverLibrary,
  serverRoot,
  serverReportLayout,
  serverFocusLayout,
  serverComparisonLayout,
  serverMonitoringLayout,
  serverCohortRetentionLayout,
  serverMetricCard,
  serverAnalyticsChart,
  serverSpecChart,
  serverComboChart,
  serverDataTable,
  serverRankingList,
  serverInsightBox,
  serverMetricGrid,
  serverAnalyticsFilterBar,
  serverFunnelChart,
  serverGaugeProgress,
  serverActionPlanCard,
  serverActivityTimeline,
  serverRadarChart,
  serverContributionHeatmap,
  serverActionButton,
  serverReactiveSimulator,
  serverPlanReviewCard,
} from "./serverLibrary";
export {
  createParser,
  createLibrary as createServerLibrary,
  jsonToOpenUI as jsonToUiSpec,
} from "@openuidev/lang-core";
export {
  renderComponentKitDocumentation,
  extractPropsSignature,
  DEFAULT_COMPONENT_PROMPT_GUIDES,
} from "./docGenerator";
export {
  UiSpecDslValidator,
  createUiSpecDslValidator,
  type ValidationResult as DslValidationResult,
  type StructureValidator as DslStructureValidator,
} from "./uiSpecDslValidator";
