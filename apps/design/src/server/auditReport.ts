/**
 * audit 报告结构化解析层（纯函数，无 IO）：
 * 把 claude-design-system audit 的 ANSI 着色文本报告解析为结构化数据面
 * （通过状态 / 违规按文件分组 / Token 使用率），工作台渲染审计面板消费。
 *
 * 解析纪律：对齐 Task 1 语料惯例——每条解析规则配夹具；**解析失败返回
 * null，调用方回落原文显示，不吞**（外部 CLI 升级破坏文本形态时 UI 不静默）。
 */

/** 单条硬编码违规 */
export interface AuditViolation {
  file: string;
  line: number;
  /** 硬编码的颜色值（如 #ff0000 / rgb(...)） */
  value: string;
  /** 违规所在行原文片段（CLI 提供 → 之后的内容） */
  snippet?: string;
}

export interface StructuredAuditReport {
  passed: boolean;
  totalViolations: number;
  fileCount: number;
  /** Token 使用率（0-1；报告未提供时 null） */
  tokenUsageRate: number | null;
  /** 引用 Token 的处数（报告未提供时 null） */
  tokenRefs: number | null;
  /** 违规按文件分组（高危文件按违规数降序置顶） */
  violationsByFile: Array<{ file: string; violations: AuditViolation[] }>;
  /** 建议段（如「建议使用 var(--primary)…」） */
  advice?: string;
}

/** 剥离 ANSI 转义序列（CLI 输出带 36m/32m 等着色） */
export function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001B\[[0-9;]*m/g, "");
}

export function parseAuditReport(raw: string): StructuredAuditReport | null {
  const text = stripAnsi(raw);
  const lines = text.split("\n").map((l) => l.trimEnd());

  // 通过形态：✔ 审查通过！未发现硬编码颜色 (发现 N 处 Design Token 引用)。
  const passLine = lines.find((l) => l.includes("审查通过"));
  if (passLine) {
    const refs = passLine.match(/发现\s*(\d+)\s*处 Design Token 引用/);
    return {
      passed: true,
      totalViolations: 0,
      fileCount: 0,
      tokenUsageRate: null,
      tokenRefs: refs ? Number(refs[1]) : null,
      violationsByFile: [],
    };
  }

  // 违规形态：发现 N 处硬编码样式 (涉及 M 个文件)
  const summaryLine = lines.find((l) => /发现\s*\d+\s*处硬编码样式/.test(l));
  if (!summaryLine) return null; // 形态不识别 → 上层回落原文

  const summary = summaryLine.match(/发现\s*(\d+)\s*处硬编码样式\s*\(涉及\s*(\d+)\s*个文件\)/);
  if (!summary) return null;
  const totalViolations = Number(summary[1]);
  const fileCount = Number(summary[2]);

  // 逐文件分组：文件标题行（非缩进、含路径分隔符或文件后缀）+ 缩进的「第 N 行: 硬编码 VALUE → snippet」
  const violationsByFile: StructuredAuditReport["violationsByFile"] = [];
  let currentFile: string | null = null;
  for (const line of lines) {
    // 值用懒匹配到箭头（rgb() 等形态值内含空格，\S+ 会截断）
    const violationMatch = line.match(/^\s*第\s*(\d+)\s*行:\s*硬编码\s+(.+?)\s*(?:→\s*(.*))?$/);
    if (violationMatch && currentFile) {
      let group = violationsByFile.find((g) => g.file === currentFile);
      if (!group) {
        group = { file: currentFile, violations: [] };
        violationsByFile.push(group);
      }
      group.violations.push({
        file: currentFile,
        line: Number(violationMatch[1]),
        value: violationMatch[2],
        snippet: violationMatch[3]?.trim() || undefined,
      });
      continue;
    }
    // 文件标题行：非空、非分隔线、非摘要/建议、非缩进行
    if (
      line &&
      !line.startsWith(" ") &&
      !line.startsWith("-") &&
      !/发现\s*\d+\s*处/.test(line) &&
      !/Token 使用率/.test(line) &&
      !/建议使用/.test(line) &&
      !/^\[audit\]/.test(line) &&
      /\.(tsx?|jsx?|vue|css|scss|less|svelte|astro|html)$/i.test(line)
    ) {
      currentFile = line.trim();
    }
  }

  // Token 使用率：Token 使用率: 0.0% (0 处引用 Token / 3 处硬编码)
  const usage = text.match(/Token 使用率:\s*([\d.]+)%\s*\((\d+)\s*处引用 Token/);
  const tokenUsageRate = usage ? Number(usage[1]) / 100 : null;
  const tokenRefs = usage ? Number(usage[2]) : null;

  const adviceLine = lines.find((l) => l.startsWith("建议使用"));

  // 一致性守卫：解析出的违规数应与摘要一致（不一致视为形态漂移，回落原文）
  const parsedTotal = violationsByFile.reduce((sum, g) => sum + g.violations.length, 0);
  if (parsedTotal !== totalViolations || violationsByFile.length !== fileCount) return null;

  // 高危置顶：违规多的文件排前
  violationsByFile.sort((a, b) => b.violations.length - a.violations.length);

  return {
    passed: totalViolations === 0,
    totalViolations,
    fileCount,
    tokenUsageRate,
    tokenRefs,
    violationsByFile,
    advice: adviceLine || undefined,
  };
}
