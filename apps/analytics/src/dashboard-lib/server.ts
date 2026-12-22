/**
 * analytics 自持服务端安全出口（v2 归账 Slice 1，自基座 components/src/server.ts
 * 权威迁入）：serverLibrary（组件 kit schema 面）、DSL 解析器/序列化、kit 文档
 * 生成器——全部 isomorphic 纯实现，无 "use client"。
 *
 * 过桥引用（留守 base 的件）：
 *   - `@ginkgolab/components/server`：slideThumbnails primitives（原语留守 base）
 *   - `@ginkgolab/components`：ErrorBoundary（React 面留守 base）
 * UiSpecDslValidator / docGenerator 随本库迁入（相对引用）。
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
export { serverSlideThumbnails } from "@ginkgolab/components/server";
export {
  slideThumbnailsProps,
  SLIDE_THUMBNAILS_COMPONENT_NAME,
  SLIDE_THUMBNAILS_DESCRIPTION,
} from "@ginkgolab/components/server";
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
export { ErrorBoundary } from "@ginkgolab/components";
