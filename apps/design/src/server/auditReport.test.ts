import { describe, it, expect } from "vitest";
import { parseAuditReport, stripAnsi } from "./auditReport";

/**
 * audit 报告解析层夹具（对齐 Task 1 语料惯例）：
 * 夹具形态与真实 @hl/claude-design-system audit 输出同构（ANSI 已剥离 /
 * 保留两态各一），CLI 升级破坏文本形态时解析返回 null → UI 回落原文不静默。
 */

/** 通过形态（审查通过，0 违规） */
const PASS_RAW = `
[audit] 正在扫描目录: /tmp/demo
[audit] 共找到 3 个前端源码文件

✔ 审查通过！未发现硬编码颜色 (发现 12 处 Design Token 引用)。
`;

/** 违规形态（3 处违规 / 2 个文件，含 ANSI 着色变体） */
const FAIL_RAW_ANSI = [
  "\u001B[36m[audit]\u001B[0m 正在扫描目录: /tmp/demo",
  "\u001B[36m[audit]\u001B[0m 共找到 2 个前端源码文件",
  "",
  "\u001B[33m发现 3 处硬编码样式 (涉及 2 个文件)\u001B[0m",
  "",
  "\u001B[1msrc/App.tsx\u001B[0m",
  "  \u001B[31m第 2 行\u001B[0m: 硬编码 \u001B[33m#ff0000\u001B[0m → return <div style={{ color: \"#ff0000\" }}>hello</div>;",
  "  \u001B[31m第 3 行\u001B[0m: 硬编码 \u001B[33mrgb(255, 0, 0)\u001B[0m → background: rgb(255, 0, 0);",
  "",
  "\u001B[1msrc/helpers.ts\u001B[0m",
  "  \u001B[31m第 1 行\u001B[0m: 硬编码 \u001B[33m#00ff00\u001B[0m → const c = \"#00ff00\";",
  "",
  "--------------------------------------------------",
  "Token 使用率: \u001B[36m0.0%\u001B[0m (0 处引用 Token / 3 处硬编码)",
  "建议使用 \u001B[32mvar(--primary)\u001B[0m、\u001B[32mvar(--surface)\u001B[0m 等设计系统令牌替代硬编码色值。",
].join("\n");

describe("stripAnsi", () => {
  it("剥离 ANSI 着色序列，保留正文", () => {
    expect(stripAnsi("\u001B[32m✔ 审查通过\u001B[0m")).toBe("✔ 审查通过");
  });
});

describe("parseAuditReport", () => {
  it("通过形态：passed / 零违规 / Token 引用数", () => {
    const r = parseAuditReport(PASS_RAW);
    expect(r).not.toBeNull();
    expect(r?.passed).toBe(true);
    expect(r?.totalViolations).toBe(0);
    expect(r?.tokenRefs).toBe(12);
  });

  it("违规形态：分组 / 逐条行号与值 / 使用率 / 建议段（ANSI 输入）", () => {
    const r = parseAuditReport(FAIL_RAW_ANSI);
    expect(r).not.toBeNull();
    expect(r?.passed).toBe(false);
    expect(r?.totalViolations).toBe(3);
    expect(r?.fileCount).toBe(2);
    expect(r?.tokenUsageRate).toBe(0);
    expect(r?.tokenRefs).toBe(0);
    expect(r?.advice).toContain("var(--primary)");
    // 高危置顶：违规多的文件排前
    expect(r?.violationsByFile[0]?.file).toBe("src/App.tsx");
    expect(r?.violationsByFile[0]?.violations).toHaveLength(2);
    expect(r?.violationsByFile[0]?.violations[0]).toMatchObject({
      file: "src/App.tsx",
      line: 2,
      value: "#ff0000",
    });
    expect(r?.violationsByFile[0]?.violations[0]?.snippet).toContain("hello");
  });

  it("坏例：形态不识别返回 null（上层回落原文，不吞）", () => {
    expect(parseAuditReport("任意不可识别输出")).toBeNull();
    expect(parseAuditReport("")).toBeNull();
  });

  it("坏例：摘要计数与正文解析不一致返回 null（形态漂移守卫）", () => {
    const drifted = FAIL_RAW_ANSI.replace("发现 3 处硬编码样式", "发现 5 处硬编码样式");
    expect(parseAuditReport(drifted)).toBeNull();
  });
});
