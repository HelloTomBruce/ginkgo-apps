/**
 * prompt 域出口（Phase 2 / T2.1）：与 prompt.ts 时代完全一致的导出面——
 * 消费方（layoutRouter / composition / 测试）import 路径零变化。
 * 段落级快照测试请深引 ./sections 与 ./examples。
 */
export {
  promptExample,
  reportLayoutExample,
  focusLayoutExample,
  comparisonLayoutExample,
  planExample,
} from "./examples";
export {
  untrustedDataSection,
  certifiedQueriesSection,
  contrastiveExamplesSection,
} from "./sections";
export {
  getUiSpecSystemPrompt,
  getUiSpecPlanPrompt,
  getConfirmedExecutionPrompt,
} from "./assembler";
