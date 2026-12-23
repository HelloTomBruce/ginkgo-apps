// @vitest-environment node
/**
 * prompt 段落级快照守卫（Phase 2 / T2.2 守卫降本）：
 * 每个注入面段落独立 snapshot——调整单段落只需更新对应快照，
 * 不再需要全量 prompt 快照对齐（整段一致性由 prompt.golden.test.ts 锁定）。
 */
import { describe, it, expect } from "vitest";
import type { ActiveSourceSummary, CertifiedQueryMatch } from "@ginkgolab/datasources";
import {
  dataAccessSection,
  schemaDigestSection,
  methodIndexSection,
  methodNamingSection,
  methodSelectionSection,
  methodDetailsSection,
  crossSourceSection,
  untrustedDataSection,
  certifiedQueriesSection,
  contrastiveExamplesSection,
} from "./sections";
import { promptExample } from "./examples";

const SOURCES: ActiveSourceSummary[] = [
  {
    id: "mysql-orders",
    name: "订单库",
    kind: "db",
    dbType: "mysql",
    tools: ["mysql-orders_execute_sql", "mysql-orders_list_tables"],
  },
];

const MATCH: CertifiedQueryMatch = {
  query: {
    id: "cq_gmv",
    sourceId: "mysql-orders",
    title: "GMV 官方口径",
    description: "按支付成功订单统计商品交易总额",
    businessMetricFormula: "GMV = SUM(amount) WHERE status = 'paid'",
    sqlTemplate: "SELECT SUM(amount) FROM orders WHERE status = 'paid'",
    tags: ["gmv"],
  },
  score: 0.91,
  confidence: "exact",
  matchedTerms: ["gmv"],
};

describe("prompt 段落级快照（T2.2）", () => {
  it("dataAccessSection", () => {
    expect(dataAccessSection(SOURCES)).toMatchSnapshot();
  });
  it("schemaDigestSection 有/无", () => {
    expect(schemaDigestSection("### mysql-orders\n- orders(id, amount)")).toMatchSnapshot();
    expect(schemaDigestSection(undefined)).toBe("");
  });
  it("methodIndexSection / methodNamingSection / methodSelectionSection 空守卫", () => {
    expect(methodIndexSection(undefined)).toBe("");
    expect(methodNamingSection(undefined)).toBe("");
    expect(methodSelectionSection(undefined)).toBe("");
    expect(methodDetailsSection(undefined)).toBe("");
  });
  it("crossSourceSection 无配对为空", () => {
    expect(crossSourceSection(SOURCES)).toBe("");
  });
  it("untrustedDataSection", () => {
    expect(untrustedDataSection()).toMatchSnapshot();
  });
  it("certifiedQueriesSection exact 档", () => {
    expect(certifiedQueriesSection([MATCH])).toMatchSnapshot();
    expect(certifiedQueriesSection(undefined)).toBe("");
  });
  it("contrastiveExamplesSection 与示例常量稳定性", () => {
    expect(contrastiveExamplesSection()).toMatchSnapshot();
    expect(promptExample).toMatchSnapshot();
  });
});

import { dashboardToolsSection } from "./sections";

describe("dashboard 工具段快照（M2）", () => {
  it("dashboardToolsSection", () => {
    expect(dashboardToolsSection()).toMatchSnapshot();
  });
});
