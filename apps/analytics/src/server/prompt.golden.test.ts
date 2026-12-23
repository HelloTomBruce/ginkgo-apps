// @vitest-environment node
/**
 * 三模式 system prompt 黄金基线（架构重构 Phase 0 / T0.1c）。
 *
 * 目的：server 分层与 prompt 段落化（plan-analytics-refactor.md Phase 1/2）期间，
 * 任何 prompt 重组都必须与本基线逐字节一致——差异要么是 bug，要么经评审后
 * 显式刷新基线（`UPDATE_GOLDEN=1 pnpm test prompt.golden`）。
 *
 * 覆盖三模式 × 三种典型注入面（代表组合，不求穷举）：
 * - build（默认）：双源激活 + schema 摘要 + 认证口径 + 布局范例
 * - plan：双源激活 + schema 摘要
 * - confirmed：双源 + 方法卡注入 + 布局范例
 *
 * 基线文件：./__golden__/prompt.golden.md（源码内，随包演进）。
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getUiSpecSystemPrompt, getUiSpecPlanPrompt, getConfirmedExecutionPrompt } from "./prompt";
import { selectLayoutExamples } from "./layoutRouter";
import { dashboardToolsSection } from "./prompt/sections";
import { renderMethodDetailsByIds } from "./methodSelector";
import { createMethodLibrary, builtinMethodCards } from "../methodology";
import type { ActiveSourceSummary } from "@ginkgolab/datasources";

const GOLDEN_PATH = path.join(__dirname, "__golden__", "prompt.golden.md");

const ACTIVE: ActiveSourceSummary[] = [
  {
    id: "mysql-orders",
    name: "订单库",
    kind: "db",
    dbType: "mysql",
    tools: ["mysql-orders_execute_sql", "mysql-orders_list_tables"],
  },
  {
    id: "zentao-cli",
    name: "禅道",
    kind: "db",
    dbType: "postgres",
    tools: ["zentao-cli_zentao_bug"],
  },
];

const SCHEMA_DIGEST = [
  "### mysql-orders",
  "- orders(id, user_id, amount, status, created_at)",
  "- users(id, nickname, registered_at)",
  "### zentao-cli",
  "- zt_bug(id, product, status, openedDate)",
].join("\n");

const LAYOUT_EXAMPLES = selectLayoutExamples("月度复盘报告");

const METHOD_DETAILS = renderMethodDetailsByIds(
  createMethodLibrary({ builtin: builtinMethodCards }).library,
  ["funnel-analysis"],
);

/** 认证口径命中夹具（结构对齐 certifiedPrompt.test.ts 的 mockMatch，源归属改为 orders） */
const CERTIFIED_MATCH: import("@ginkgolab/datasources").CertifiedQueryMatch = {
  query: {
    id: "cq_gmv",
    sourceId: "mysql-orders",
    title: "GMV 官方口径",
    description: "按支付成功订单统计商品交易总额",
    businessMetricFormula: "GMV = SUM(amount) WHERE status = 'paid'",
    sqlTemplate:
      "SELECT DATE(created_at) AS day, SUM(amount) AS gmv FROM orders WHERE status = 'paid' GROUP BY day",
    tags: ["gmv", "成交"],
  },
  score: 0.91,
  confidence: "exact",
  matchedTerms: ["gmv", "成交额"],
};

function buildAllPrompts(): Record<string, string> {
  return {
    // 工具段启用态（M2）：有沙箱会话的 build 档变体（无沙箱时段落缺席 = 既有 golden）
    "build+dashTools": getUiSpecSystemPrompt(
      ACTIVE,
      SCHEMA_DIGEST,
      undefined,
      [CERTIFIED_MATCH],
      LAYOUT_EXAMPLES,
      dashboardToolsSection(),
    ),
    build: getUiSpecSystemPrompt(ACTIVE, SCHEMA_DIGEST, undefined, [CERTIFIED_MATCH], LAYOUT_EXAMPLES),
    plan: getUiSpecPlanPrompt(ACTIVE, SCHEMA_DIGEST),
    confirmed: getConfirmedExecutionPrompt(
      ACTIVE,
      SCHEMA_DIGEST,
      METHOD_DETAILS,
      [CERTIFIED_MATCH],
      LAYOUT_EXAMPLES,
    ),
  };
}

describe("prompt 黄金基线（Phase 0 T0.1c）", () => {
  it("三模式 prompt 与基线逐字节一致", () => {
    const prompts = buildAllPrompts();
    const rendered = Object.entries(prompts)
      .map(([mode, text]) => `<!-- mode: ${mode} -->\n${text}`)
      .join("\n\n=====\n\n");

    // 评审 F1：精确匹配 "1"（=0/=false 不触发，防环境残留静默降级为写入器）+
    // 写后回读校验 + 提交提醒
    if (process.env.UPDATE_GOLDEN === "1") {
      fs.mkdirSync(path.dirname(GOLDEN_PATH), { recursive: true });
      fs.writeFileSync(GOLDEN_PATH, rendered, "utf-8");
      const written = fs.readFileSync(GOLDEN_PATH, "utf-8");
      expect(written, "基线写盘失败（回读不一致）").toBe(rendered);
      console.warn(
        `[prompt.golden] 基线已刷新并写入 ${GOLDEN_PATH}（${rendered.length} 字符）——` +
          "该文件必须随本改动一起提交，否则 CI 上的守卫将失败",
      );
      return;
    }

    expect(
      fs.existsSync(GOLDEN_PATH),
      `基线文件缺失，先执行 UPDATE_GOLDEN=1 生成: ${GOLDEN_PATH}`,
    ).toBe(true);
    const golden = fs.readFileSync(GOLDEN_PATH, "utf-8");
    expect(rendered).toBe(golden);
  });
});
