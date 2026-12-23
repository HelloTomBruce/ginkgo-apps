// @vitest-environment node
/**
 * Tier B：真实模型行为评估（手动 / 夜间，需要真实 API Key）——design 版。
 *
 * 运行方式：环境变量提供 OPENAI_API_KEY（/ LLM_API_KEY）后执行
 *   pnpm --filter @ginkgolab/app-design exec vitest run src/evals/tier-b.real-model.test.ts
 * 无 Key 时整组自动跳过（CI 默认不跑；判定逻辑回归在 tierBGates.test.ts 无 Key 常跑）。
 *
 * 评测面（3 个设计需求夹具：轻量单画板 / 带设计系统 / 带多画板）：
 * 每夹具走 build 档直出（跳过方案确认循环的合法入口）→ 生成完成后
 * **确定性后断言**：直接对沙箱工作区跑 CliBridge.checkCanvas +
 * CliBridge.checkDesignSystem，硬断言全绿（problems === 0）——校验是本地
 * 毫秒级，eval 成本主要在生成侧。
 *
 * 轨迹（轮次 / 工具调用 / token / 自愈重试次数 / 耗时）按模型落盘
 * baselines/<model>.json（环形 20）与 <model>-summary.json（黄金锚点棘轮）。
 * 自愈重试口径见 tierBGates.ts（首个 check 是初始校验，其后均为修复再验）。
 *
 * 环境要求：@hl/claude-design 与 @hl/claude-design-system CLI 可用
 * （health 检查覆盖）；写盘经 GINKGO_DATA_DIR 重定向到临时目录（测试零污染）。
 *
 * 【基线更新流程】刻意模型切换 / prompt 经评审的有意变更（对齐快照 -u 纪律）
 * / 供应商波动（同模型同 prompt 连续两轮超阈且人工确认质量未降）——三种情形
 * 删 baselines/<model>*.json 重跑；其余红了先查原因，不重录基线。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAnalyzeHandler } from "@ginkgolab/llm";
import { buildDesignPrompt } from "../prompt";
import { getDesignTools, CliBridge } from "../server";
import {
  countHealRetries,
  findTrajectoryViolation,
  failureQuotaOf,
  nextGoldenSummary,
  type DesignGateMetric,
  type DesignRunSummary,
} from "./tierBGates";
import { resolveWorkspaceRoot } from "../server/tools";
import { fileURLToPath } from "node:url";
import type { HarnessEvent, TelemetrySink } from "@ginkgolab/harness-core";

const hasApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.LLM_API_KEY);

const modelName = process.env.OPENAI_MODEL ?? process.env.LLM_MODEL ?? "gpt-4o-mini";
const safeModel = modelName.replace(/[^a-zA-Z0-9._-]/g, "_");
const baselineDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "baselines");

/** 设计需求夹具：单画板 / 画板+设计系统 / 多画板 */
const FIXTURES = [
  {
    key: "single-board",
    label: "轻量单画板",
    brief:
      "制作一张「移动端登录页」视觉设计画板：单个画板 880×560，含品牌标题、账号/密码输入区示意与主操作按钮，深色背景。完成后确保 design_canvas_check 全绿。",
    needDesignSystem: false,
    minBoards: 1,
  },
  {
    key: "with-design-system",
    label: "带设计系统",
    brief:
      "建立一套名为「Acme Design System」的设计系统（design_system_init），在 project/tokens.json 写入至少 4 个颜色 token（含 primary 与中性背景，注意 token 名必须全局唯一）与 2 个间距 token，完成后 design_canvas_check 与 design_system_check 都要全绿。",
    needDesignSystem: true,
    minBoards: 0,
  },
  {
    key: "multi-board",
    label: "带多画板",
    brief:
      "制作一组 2 个画板的产品展示画布：「首页」与「设置页」各一块，视觉风格统一（同为深色主题）。完成后确保 design_canvas_check 全绿。",
    needDesignSystem: false,
    minBoards: 2,
  },
] as const;

/** 从 Data Stream 文本中提取 0: 文本分块拼接（模型可见正文） */
function extractText(dataStreamText: string): string {
  const parts: string[] = [];
  for (const line of dataStreamText.split("\n")) {
    if (!line.startsWith("0:")) continue;
    try {
      parts.push(JSON.parse(line.slice(2)) as string);
    } catch {
      // 非文本分块忽略
    }
  }
  return parts.join("");
}

function makeRequest(body: Record<string, unknown>): Request {
  return new Request("http://localhost:3006/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/**
 * eval 侧沙箱目录：单源复用 tools.ts 的 resolveWorkspaceRoot（M7）。
 * 禁止手推同式——GINKGO_HOME 优先级高于 GINKGO_DATA_DIR，手推会在宿主环境
 * 设了 GINKGO_HOME 时写穿真实工作区。beforeAll 同时清掉这两个宿主残留变量。
 */
function sandboxDirFor(sessionId: string): string {
  return path.join(resolveWorkspaceRoot("design"), sessionId);
}

describe.skipIf(!hasApiKey)("Tier B 真实模型行为评估（需 OPENAI_API_KEY）", () => {
  let dataRoot = "";
  let savedHome: string | undefined;
  let savedResolvedHome: string | undefined;
  const runMetrics: Array<DesignGateMetric & { key: string; passed: boolean }> = [];
  let prevSummary: DesignRunSummary | undefined;

  beforeAll(() => {
    dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tier-b-design-"));
    // 中和宿主环境残留（M7）：GINKGO_HOME / GINKGO_RESOLVED_HOME 优先级高于
    // GINKGO_DATA_DIR，任一存在都会让重定向失效、eval 写穿真实工作区
    savedHome = process.env.GINKGO_HOME;
    savedResolvedHome = process.env.GINKGO_RESOLVED_HOME;
    delete process.env.GINKGO_HOME;
    delete process.env.GINKGO_RESOLVED_HOME;
    process.env.GINKGO_DATA_DIR = dataRoot;
  });

  afterAll(() => {
    let violationText: string | null = null;
    try {
      if (runMetrics.length === 0) return; // 全 skip（无 Key）时无事可判
      const passedCount = runMetrics.filter((m) => m.passed).length;
      const passRate = passedCount / runMetrics.length;
      const failedCount = runMetrics.length - passedCount;
      const totalTokens = runMetrics.reduce(
        (sum, m) => sum + (m.totalPromptTokens ?? 0) + (m.totalCompletionTokens ?? 0),
        0,
      );
      const budget = Number(process.env.LLM_TIER_B_BUDGET);
      if (Number.isFinite(budget) && budget > 0 && totalTokens > budget) {
        violationText = `本轮总 token ${totalTokens} 超出 LLM_TIER_B_BUDGET=${budget}`;
      } else {
        const summaryPath = path.join(baselineDir, `${safeModel}-summary.json`);
        if (fs.existsSync(summaryPath)) {
          try {
            prevSummary = JSON.parse(fs.readFileSync(summaryPath, "utf-8")) as DesignRunSummary;
          } catch {
            prevSummary = undefined;
          }
        }
        if (prevSummary) {
          // L2 合规率闸门（失败配额语义，O1）：黄金锚点锚定历史最优，
          // 失败数超配额即红——比例容差在 3 夹具下会被量化吞掉
          const quota = failureQuotaOf(runMetrics.length);
          if (failedCount > quota) {
            violationText =
              `失败 ${failedCount}/${runMetrics.length} 超过失败配额 ${quota}` +
              `（锚点通过率 ${(prevSummary.bestPassRate ?? prevSummary.passRate).toFixed(3)}）。` +
              `若为模型正常波动或刻意模型切换，请人工更新基线`;
          }
        }
        if (!violationText) {
          fs.mkdirSync(baselineDir, { recursive: true });
          fs.writeFileSync(
            summaryPath,
            JSON.stringify(
              {
                model: modelName,
                evaluatedAt: new Date().toISOString(),
                totalTokens,
                ...nextGoldenSummary(prevSummary, passRate),
              },
              null,
              2,
            ),
          );
          console.log(`[tier-b design 闸门] 通过率 ${passRate.toFixed(3)}；总 token ${totalTokens}；违规 0`);
        }
      }
    } finally {
      delete process.env.GINKGO_DATA_DIR;
      if (savedHome !== undefined) process.env.GINKGO_HOME = savedHome;
      if (savedResolvedHome !== undefined) process.env.GINKGO_RESOLVED_HOME = savedResolvedHome;
      fs.rmSync(dataRoot, { recursive: true, force: true });
    }
    if (violationText) throw new Error(violationText);
  });

  for (const fixture of FIXTURES) {
    it(`设计需求评估：${fixture.label}`, { timeout: 900_000 }, async () => {
      const events: HarnessEvent[] = [];
      const sink: TelemetrySink = { emit: (e) => events.push(e) };
      const sessionId = `tierb_design_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const evalHandler = createAnalyzeHandler({
        defaultAppId: "design",
        noApiKeyMessage: "⚠️ 请先配置 API Key。",
        resolveAppPrompt: (_appId, ctx) => buildDesignPrompt(ctx),
        resolveAppTools: (_appId, ctx) => getDesignTools(ctx) as never,
        telemetry: sink,
      });

      const res = await evalHandler(
        makeRequest({
          messages: [{ role: "user", content: `${fixture.brief}。用户已明确要求直接制作，跳过方案确认。` }],
          apiKey: process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY,
          sessionId,
          mode: "build",
          confirm: true,
          maxSteps: 40,
        }),
      );
      const report = extractText(await res.text());

      const stepEvents = events.filter((e) => e.type === "step_finish");
      const toolEvents = events.filter((e) => e.type === "tool_result");
      const finish = events.find((e) => e.type === "task_finish") as
        Extract<HarnessEvent, { type: "task_finish" }> | undefined;
      const canvasCheckCalls = toolEvents.filter(
        (e) => e.type === "tool_result" && e.tool === "design_canvas_check",
      ).length;
      const systemCheckCalls = toolEvents.filter(
        (e) => e.type === "tool_result" && e.tool === "design_system_check",
      ).length;

      // 确定性后断言：直接对沙箱工作区做本地校验（毫秒级）
      const sandboxDir = sandboxDirFor(sessionId);
      const canvas = await CliBridge.checkCanvas(sandboxDir);
      const failures: string[] = [];
      if (fixture.minBoards > 0) {
        const boardCount = canvas.boardCount ?? 0;
        if (boardCount < fixture.minBoards) failures.push(`画板数 ${boardCount} < ${fixture.minBoards}`);
      }
      if (canvas.problems !== 0) {
        failures.push(
          `design_canvas_check 红（problems=${canvas.problems}）：${JSON.stringify(canvas.issues ?? canvas.rawOutput ?? "").slice(0, 300)}`,
        );
      }
      if (fixture.needDesignSystem) {
        const ds = await CliBridge.checkDesignSystem(sandboxDir);
        if (ds.problems !== 0) {
          failures.push(
            `design_system_check 红（problems=${ds.problems}）：${JSON.stringify(ds.issues ?? ds.error ?? "").slice(0, 300)}`,
          );
        }
      }
      const passed = failures.length === 0;

      // 轨迹指标先入列再硬断言（M4）：失败夹具也进 runMetrics，
      // 否则 afterAll 的 passRate 恒为 1.0、L2 合规率闸门成死代码
      const metric: DesignGateMetric & {
        key: string;
        passed: boolean;
        healRetries: number;
        durationMs?: number;
      } = {
        key: fixture.key,
        passed,
        steps: stepEvents.length,
        toolCalls: toolEvents.length,
        totalPromptTokens: finish?.totalPromptTokens,
        totalCompletionTokens: finish?.totalCompletionTokens,
        canvasCheckCalls,
        systemCheckCalls,
        healRetries: countHealRetries({ canvasCheckCalls, systemCheckCalls }),
        durationMs: finish?.durationMs,
      };
      runMetrics.push(metric);

      // L1 结构硬断言（失败即中止本用例，metric 已入列供 L2 闸门消费）
      expect(
        passed,
        `夹具失败（${fixture.label}）：${failures.join("；")}。输出片段:${report.slice(0, 300)}`,
      ).toBe(true);

      // 轨迹基线落盘（环形 20）+ L3 尖峰对比
      fs.mkdirSync(baselineDir, { recursive: true });
      const baselinePath = path.join(baselineDir, `${safeModel}.json`);
      type BaselineFile = {
        runs?: Array<{
          model: string;
          evaluatedAt: string;
          key: string;
          metric: DesignGateMetric & { passed?: boolean };
        }>;
      };
      let baseline: BaselineFile = {};
      if (fs.existsSync(baselinePath)) {
        try {
          baseline = JSON.parse(fs.readFileSync(baselinePath, "utf-8")) as BaselineFile;
        } catch {
          baseline = {};
        }
      }
      // L3 锚取「上一次通过 run」（M5）：失败 run 步数天然虚高，混入锚点会
      // 系统性放宽尖峰判定（与 analytics 口径、tierBGates 注释一致）
      const prev = [...(baseline.runs ?? [])]
        .reverse()
        .find((r) => r.key === fixture.key && r.metric.passed !== false);
      if (prev) {
        const violation = findTrajectoryViolation(metric, prev.metric);
        expect(
          violation,
          `轨迹尖峰（${fixture.label}）：${violation ?? ""}。若为刻意变更请人工更新基线`,
        ).toBeNull();
        console.log(
          `[tier-b design 对比] ${fixture.key}: steps ${prev.metric.steps}→${metric.steps}; ` +
            `自愈 ${countHealRetries(prev.metric)}→${metric.healRetries}`,
        );
      }
      baseline.runs = [
        ...(baseline.runs ?? []),
        { model: modelName, evaluatedAt: new Date().toISOString(), key: fixture.key, metric },
      ];
      baseline.runs = baseline.runs.slice(-20);
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));

      console.log(
        `[tier-b design 效率] ${fixture.key}: steps=${metric.steps} toolCalls=${metric.toolCalls} healRetries=${metric.healRetries} ` +
          `prompt=${metric.totalPromptTokens ?? "?"} completion=${metric.totalCompletionTokens ?? "?"} duration=${metric.durationMs ?? "?"}ms`,
      );
    });
  }
});
