// @vitest-environment node
/**
 * Tier B：真实模型行为评估（手动 / 夜间，需要真实 API Key）。
 *
 * 运行方式：环境变量提供 OPENAI_API_KEY（/ LLM_API_KEY）后执行
 *   pnpm --filter @ginkgolab/app-video eval:tier-b
 * 无 Key 时整组自动跳过（CI 默认不跑）。
 *
 * 评测面（plan 档方案卡格式合规率）：固定简报集 → 模型在 plan 档输出方案卡——
 * 硬断言只锁结构成功：```ginkgo 围栏存在、内容可通过 videoLibrary schema 解析、
 * StorylineCard 与 StyleBoardCard 均出现（方案前置段的核心输出契约）。
 *
 * 【G4 效率度量】轨迹指标（LLM 轮次数 / 工具调用 / token / 耗时 / 三条故事线率）
 * 按模型落盘 src/evals/baselines/<model>.json；与既有基线差异仅打印对比（人工
 * 审阅）。「把不确定的交给 LLM 提高效率」的哲学需要可验证的度量——prompt/模型
 * 变更前后各跑一次，对比轮次数与成本漂移。
 *
 * 渲染排除：render 为 CPU 重活（本仓 v2 评审定案不进自动验证），效率基线的
 * 终点 = plan 档方案卡产出，成片链路由用户手动验收。
 *
 * T1 扩展（plan-video.md）：build 档工程搭建评测（见下方 BUILD_BRIEFS 处
 * 详细说明）——链路 plan→build 全走，硬断言 check 全绿 + 风格帧产出；
 * 写盘经 GINKGO_DATA_DIR 重定向隔离。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAnalyzeHandler } from "@ginkgolab/llm";
import { createParser } from "@openuidev/react-lang";
import { buildVideoSystemPrompt } from "../prompt";
import { videoDeliverable } from "../deliverable";
import { getVideoTools } from "../server";
import { runHyperframes } from "../cliBridge";
import { videoLibrary } from "../client/videoLibrary";
import type { HarnessEvent, TelemetrySink } from "@ginkgolab/harness-core";

/** 模型名与基线路径（plan/build 两档共用） */
const modelName = process.env.OPENAI_MODEL ?? process.env.LLM_MODEL ?? "gpt-4o-mini";
const safeModel = modelName.replace(/[^a-zA-Z0-9._-]/g, "_");
const baselineDir = path.join(path.dirname(new URL(import.meta.url).pathname), "baselines");

const hasApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.LLM_API_KEY);

/** 固定简报集：信息量足够一次出方案卡（时长/画幅/受众/主题全给足） */
const BRIEFS = [
  "帮我做一条 60 秒的产品介绍视频，16:9 横屏，给开发者看，主题是「dsh-browser-view：给 AI Agent 用的浏览器自动化插件（39 个 browser 工具 + 语义定位 + 选择器自愈）」",
];

interface PlanCardMetric {
  brief: string;
  passed: boolean;
  /** LLM 轮次数（step_finish 事件数） */
  steps: number;
  toolCalls: number;
  totalPromptTokens?: number;
  totalCompletionTokens?: number;
  termination?: string;
  status?: string;
  durationMs?: number;
  /** 方案卡结构合规面 */
  hasGinkgoFence: boolean;
  parsesClean: boolean;
  storylineCards: number;
  styleBoardCards: number;
  /** 方案前置段要求一次三条彼此不同的故事线 */
  threeStorylines: boolean;
  parseErrors: string[];
}

/** 从 Data Stream 文本中提取 0: 文本分块拼接（报告正文） */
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

describe.skipIf(!hasApiKey)("Tier B plan 档方案卡评测（需 OPENAI_API_KEY）", () => {
  const parser = createParser(videoLibrary.toJSONSchema() as never, "Root");

  for (const brief of BRIEFS) {
    it(`方案卡评估：${brief.slice(0, 16)}…`, { timeout: 300_000 }, async () => {
      const events: HarnessEvent[] = [];
      const sink: TelemetrySink = { emit: (e) => events.push(e) };
      // 与宿主组合根同构装配：video 静态契约即运行时全量（工具随定义自带）。
      // getVideoTools 的宽返回类型（Record<string, unknown>）在此收窄为
      // handler 的 CoreTool 面（工具实现由 zodTool 保证形状，cast 安全）
      const evalHandler = createAnalyzeHandler({
        defaultAppId: "video",
        deliverable: videoDeliverable,
        noApiKeyMessage: "⚠️ 请先配置 API Key。",
        resolveAppPrompt: (_appId, ctx) => buildVideoSystemPrompt(ctx),
        resolveAppTools: (_appId, ctx) => getVideoTools(ctx) as never,
        telemetry: sink,
      });

      const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), "tier-b-video-"));
      try {
        const res = await evalHandler(
          makeRequest({
            messages: [{ role: "user", content: brief }],
            apiKey: process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY,
            sessionId: `tierb_video_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            mode: "plan",
            maxSteps: 12,
          }),
        );
        const raw = await res.text();
        const report = extractText(raw);

        const stepEvents = events.filter((e) => e.type === "step_finish");
        const toolEvents = events.filter((e) => e.type === "tool_result");
        const finish = events.find((e) => e.type === "task_finish") as
          Extract<HarnessEvent, { type: "task_finish" }> | undefined;

        const fence = /```ginkgo\n([\s\S]*?)```/.exec(report);
        const hasGinkgoFence = Boolean(fence);
        let parsesClean = false;
        let parseErrors: string[] = ["未产出 ```ginkgo 方案卡围栏"];
        if (fence) {
          const parsed = parser.parse(fence[1]);
          parsesClean = parsed.root !== null && parsed.meta.errors.length === 0;
          parseErrors = parsed.meta.errors.map((e) => String(e));
        }
        const storylineCards = (report.match(/StorylineCard\(/g) ?? []).length;
        const styleBoardCards = (report.match(/StyleBoardCard\(/g) ?? []).length;

        const metric: PlanCardMetric = {
          brief,
          passed: hasGinkgoFence && parsesClean && storylineCards > 0 && styleBoardCards > 0,
          steps: stepEvents.length,
          toolCalls: toolEvents.length,
          totalPromptTokens: finish?.totalPromptTokens,
          totalCompletionTokens: finish?.totalCompletionTokens,
          termination: finish?.termination,
          status: finish?.status,
          durationMs: finish?.durationMs,
          hasGinkgoFence,
          parsesClean,
          storylineCards,
          styleBoardCards,
          threeStorylines: storylineCards >= 3,
          parseErrors,
        };

        // 结构硬断言（方案前置段的核心输出契约）
        expect(metric.hasGinkgoFence, `未产出方案卡围栏:${report.slice(0, 300)}`).toBe(true);
        expect(metric.parsesClean, `方案卡解析失败:${JSON.stringify(parseErrors)}`).toBe(true);
        expect(metric.storylineCards, "未输出 StorylineCard").toBeGreaterThan(0);
        expect(metric.styleBoardCards, "未输出 StyleBoardCard").toBeGreaterThan(0);

        // 基线落盘 + 差异打印（人工审阅；首跑只记录，不设硬阈值）
        fs.mkdirSync(baselineDir, { recursive: true });
        const baselinePath = path.join(baselineDir, `${safeModel}.json`);
        type BaselineEntry = {
          model: string;
          evaluatedAt: string;
          brief: string;
          metric: PlanCardMetric;
        };
        let baseline: { runs?: BaselineEntry[] } = {};
        if (fs.existsSync(baselinePath)) {
          baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as typeof baseline;
        }
        baseline.runs = baseline.runs ?? [];
        const prev = [...baseline.runs].reverse().find((r) => r.brief === brief);
        if (prev) {
          const drift = {
            steps: `${prev.metric.steps} → ${metric.steps}`,
            promptTokens: `${prev.metric.totalPromptTokens ?? "?"} → ${metric.totalPromptTokens ?? "?"}`,
            completionTokens: `${prev.metric.totalCompletionTokens ?? "?"} → ${metric.totalCompletionTokens ?? "?"}`,
            compliance: `${prev.metric.passed} → ${metric.passed}`,
            threeStorylines: `${prev.metric.threeStorylines} → ${metric.threeStorylines}`,
          };
          console.log("[tier-b] 与上次基线对比（人工审阅）:", JSON.stringify(drift, null, 2));
        }
        baseline.runs.push({
          model: modelName,
          evaluatedAt: new Date().toISOString(),
          brief,
          metric,
        });
        baseline.runs = baseline.runs.slice(-20); // 环形保留最近 20 次
        fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));

        console.log(
          `[tier-b 效率度量] steps=${metric.steps} toolCalls=${metric.toolCalls} ` +
            `prompt=${metric.totalPromptTokens ?? "?"} completion=${metric.totalCompletionTokens ?? "?"} ` +
            `duration=${metric.durationMs ?? "?"}ms 三条故事线=${metric.threeStorylines}`,
        );
      } finally {
        fs.rmSync(sandboxDir, { recursive: true, force: true });
      }
    });
  }
});

/**
 * T1（plan-video.md）build 档工程搭建评测：视频质量的真正载体是工程搭建，
 * prompt/模型变更对「工程能否 check 全绿 / 风格帧能否产出」的影响此前无基线。
 *
 * 夹具选取（3 个少而精，成本预算：单夹具 maxSteps 40 / timeout 10min，
 * token 量级约为 plan 档方案卡的 5-10 倍——工程搭建是多轮工具调用重活）：
 * 1. 产品发布（复用 plan 档简报，验证「确认→搭建」续接最常见路径）
 * 2. 数据动画（结构化数据叙事，覆盖 SpecChart 式信息组织）
 * 3. 知识科普（概念解释类，覆盖非数据型工程形态）
 *
 * 链路：plan 轮出方案卡 → 构造 build 轮（mode build + confirm true + 完整
 * 对话历史）→ LLM 驱动沙箱工具搭建工程 → 确定性后断言（不经 LLM）：
 * video_check 全绿（0 error）+ ≥1 张风格帧快照落盘。
 * render 维持排除（v2 评审定案：CPU 重活不进自动验证）。
 *
 * 环境要求：hyperframes CLI 可用（含浏览器内核）；写盘经 GINKGO_DATA_DIR
 * 重定向到临时目录（测试零污染）。
 */
const BUILD_BRIEFS = [
  BRIEFS[0],
  "做一条 45 秒的数据动画短片，16:9 横屏，给管理层看：主题是「季度经营大盘」——营收、成本、利润率三个核心指标的趋势与环比，数据自拟但要符合业务常识",
  "做一条 60 秒知识科普动画，16:9 横屏，面向普通用户：主题是「什么是 API」——用生活化比喻讲清楚请求与响应，风格轻松不枯燥",
];

describe.skipIf(!hasApiKey)("Tier B build 档工程搭建评测（需 OPENAI_API_KEY）", () => {
  let dataRoot = "";

  beforeAll(() => {
    // 写盘重定向：沙箱工作区/遥测落盘全部隔离到临时目录（测试零污染）
    dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tier-b-video-build-"));
    process.env.GINKGO_DATA_DIR = dataRoot;
  });

  afterAll(() => {
    delete process.env.GINKGO_DATA_DIR;
    fs.rmSync(dataRoot, { recursive: true, force: true });
  });

  /** 定位工程目录：沙箱根含 index.html 用根；否则找含 index.html 的子目录 */
  function findProjectDir(sandboxDir: string): string | null {
    const hasIndex = (dir: string) => fs.existsSync(path.join(dir, "index.html"));
    if (hasIndex(sandboxDir)) return sandboxDir;
    for (const name of fs.readdirSync(sandboxDir)) {
      const sub = path.join(sandboxDir, name);
      if (fs.statSync(sub).isDirectory() && hasIndex(sub)) return sub;
    }
    return null;
  }

  /** 递归收集目录下的 .png 数量（快照产物） */
  function countPngs(dir: string): number {
    let count = 0;
    try {
      for (const name of fs.readdirSync(dir)) {
        const p = path.join(dir, name);
        if (fs.statSync(p).isDirectory()) count += countPngs(p);
        else if (name.endsWith(".png")) count += 1;
      }
    } catch {
      /* 目录不存在 → 0 */
    }
    return count;
  }

  for (const brief of BUILD_BRIEFS) {
    it(`build 档工程搭建：${brief.slice(0, 16)}…`, { timeout: 600_000 }, async () => {
      const events: HarnessEvent[] = [];
      const sink: TelemetrySink = { emit: (e) => events.push(e) };
      const sessionId = `tierb_build_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const evalHandler = createAnalyzeHandler({
        defaultAppId: "video",
        deliverable: videoDeliverable,
        noApiKeyMessage: "⚠️ 请先配置 API Key。",
        resolveAppPrompt: (_appId, ctx) => buildVideoSystemPrompt(ctx),
        resolveAppTools: (_appId, ctx) => getVideoTools(ctx) as never,
        telemetry: sink,
      });

      // Phase A：plan 轮出方案卡（与既有 plan 档评测同构）
      const planRes = await evalHandler(
        makeRequest({
          messages: [{ role: "user", content: brief }],
          apiKey: process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY,
          sessionId,
          mode: "plan",
          maxSteps: 12,
        }),
      );
      const planReport = extractText(await planRes.text());
      expect(planReport, "plan 轮未产出方案卡").toContain("StorylineCard");

      // Phase B：build 轮（确认语义 + 完整对话历史——与真实确认续接同构）
      const buildRes = await evalHandler(
        makeRequest({
          messages: [
            { role: "user", content: brief },
            { role: "assistant", content: planReport },
            {
              role: "user",
              content:
                "确认方案：按第一条故事线开始搭建工程。要求：完成 index.html 后调用 video_register_project 登记；" +
                "跑 video_check 并修掉全部 error；然后 video_snapshot 出至少 1 张风格帧供确认。",
            },
          ],
          apiKey: process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY,
          sessionId,
          mode: "build",
          confirm: true,
          maxSteps: 40,
        }),
      );
      const buildReport = extractText(await buildRes.text());

      const stepEvents = events.filter((e) => e.type === "step_finish");
      const toolEvents = events.filter((e) => e.type === "tool_result");
      const finish = events.find((e) => e.type === "task_finish") as
        Extract<HarnessEvent, { type: "task_finish" }> | undefined;

      // 确定性后断言（不经 LLM）：工程落盘 + check 全绿 + 风格帧产出
      const sandboxDir = path.join(
        path.resolve(process.env.GINKGO_DATA_DIR as string),
        "data",
        "workspaces",
        "video",
        sessionId,
      );
      const projectDir = findProjectDir(sandboxDir);
      expect(
        projectDir,
        `工程未落盘（沙箱：${sandboxDir}））。build 轮输出片段：${buildReport.slice(0, 300)}`,
      ).toBeTruthy();
      const project = projectDir as string;

      const check = await runHyperframes(["check", "--json"], { cwd: project, timeoutMs: 180_000 });
      let errorCount = -1;
      try {
        const parsed = JSON.parse(check.stdout) as { violations?: Array<{ severity?: string }> };
        errorCount = (parsed.violations ?? []).filter((v) => v.severity === "error").length;
      } catch {
        errorCount = -1; // stdout 非 JSON（CLI 异常输出）
      }
      expect(errorCount, `video_check 未全绿（${errorCount} 个 error）`).toBe(0);

      const snapshotCount =
        countPngs(path.join(project, "snapshots")) + countPngs(path.join(sandboxDir, "snapshots"));
      expect(snapshotCount, "风格帧快照未产出（snapshots/ 无 PNG）").toBeGreaterThan(0);

      // 轨迹基线落盘（人工审阅漂移；硬断言只锁结构成功）
      const metric = {
        brief,
        steps: stepEvents.length,
        toolCalls: toolEvents.length,
        totalPromptTokens: finish?.totalPromptTokens,
        totalCompletionTokens: finish?.totalCompletionTokens,
        durationMs: finish?.durationMs,
        checkGreen: errorCount === 0,
        snapshotCount,
      };
      fs.mkdirSync(baselineDir, { recursive: true });
      const baselinePath = path.join(baselineDir, `${safeModel}-build.json`);
      type BuildBaseline = {
        runs?: Array<{ model: string; evaluatedAt: string; brief: string; metric: typeof metric }>;
      };
      let baseline: BuildBaseline = {};
      if (fs.existsSync(baselinePath)) {
        baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as BuildBaseline;
      }
      baseline.runs = baseline.runs ?? [];
      const prev = [...baseline.runs].reverse().find((r) => r.brief === brief);
      if (prev) {
        console.log(
          `[tier-b build 对比（人工审阅）] steps ${prev.metric.steps} → ${metric.steps}; ` +
            `prompt ${prev.metric.totalPromptTokens ?? "?"} → ${metric.totalPromptTokens ?? "?"}; ` +
            `snapshots ${prev.metric.snapshotCount} → ${metric.snapshotCount}`,
        );
      }
      baseline.runs.push({ model: modelName, evaluatedAt: new Date().toISOString(), brief, metric });
      baseline.runs = baseline.runs.slice(-20);
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));

      console.log(
        `[tier-b build 效率度量] steps=${metric.steps} toolCalls=${metric.toolCalls} ` +
          `prompt=${metric.totalPromptTokens ?? "?"} completion=${metric.totalCompletionTokens ?? "?"} ` +
          `duration=${metric.durationMs ?? "?"}ms 快照=${metric.snapshotCount}`,
      );
    });
  }
});
