// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AuditPanel } from "./AuditPanel";
import { parseAuditReport } from "../server/auditReport";

const FAIL_RAW = [
  "发现 3 处硬编码样式 (涉及 2 个文件)",
  "",
  "src/App.tsx",
  "  第 2 行: 硬编码 #ff0000 → return <div>hello</div>;",
  "  第 3 行: 硬编码 rgb(255, 0, 0) → background: rgb(255, 0, 0);",
  "",
  "src/helpers.ts",
  '  第 1 行: 硬编码 #00ff00 → const c = "#00ff00";',
  "",
  "--------------------------------------------------",
  "Token 使用率: 0.0% (0 处引用 Token / 3 处硬编码)",
  "建议使用 var(--primary) 等设计系统令牌替代硬编码色值。",
].join("\n");

const PASS_RAW = "✔ 审查通过！未发现硬编码颜色 (发现 12 处 Design Token 引用)。";

describe("AuditPanel 审计面板", () => {
  it("结构化三段渲染：指标段 / 违规分布表 / 建议段，原文默认折叠", () => {
    const structured = parseAuditReport(FAIL_RAW);
    expect(structured).not.toBeNull();
    render(<AuditPanel rawReport={FAIL_RAW} structured={structured} passed={false} />);

    expect(screen.getByTestId("gk-ds-audit-summary").textContent).toContain("发现硬编码样式违规");
    expect(screen.getByTestId("gk-ds-audit-usage").textContent).toContain("0.0%");
    // 高危置顶：违规多的文件先出现
    const table = screen.getByTestId("gk-ds-audit-table");
    expect(table.textContent.indexOf("src/App.tsx")).toBeLessThan(
      table.textContent.indexOf("src/helpers.ts"),
    );
    expect(screen.getByText("#ff0000")).toBeDefined();
    expect(screen.getByText(/var\(--primary\)/)).toBeDefined();
    expect(screen.queryByText(/正在扫描目录/)).toBeNull(); // 原文折叠

    // 行为断言：rowSpan 组内后续行不渲染文件格（否则槽位右移，行/值/片段错列）
    const rows = screen.getAllByTestId("gk-ds-audit-row");
    expect(rows).toHaveLength(3);
    // 首行 4 个 td（文件/行/值/片段）；同组第二行 3 个（rowSpan 占位）；
    // 单行组首行恢复 4 个
    const tdCounts = rows.map((row) => row.querySelectorAll("td").length);
    expect(tdCounts).toEqual([4, 3, 4]);
  });

  it("原文兜底切换：解析失败（structured=null）时默认显示原文", () => {
    render(<AuditPanel rawReport={"不可识别输出"} structured={null} passed={false} />);
    expect(screen.getByText("不可识别输出")).toBeDefined();
    // 切回结构化视图后无表格数据（structured null），原文消失
    fireEvent.click(screen.getByTestId("gk-ds-audit-raw-toggle"));
    expect(screen.queryByText("不可识别输出")).toBeNull();
  });

  it("通过形态：绿色指标段且无违规表", () => {
    const structured = parseAuditReport(PASS_RAW);
    render(<AuditPanel rawReport={PASS_RAW} structured={structured} passed={true} />);
    expect(screen.getByTestId("gk-ds-audit-summary").textContent).toContain("审计通过");
    expect(screen.queryByTestId("gk-ds-audit-table")).toBeNull();
  });
});
