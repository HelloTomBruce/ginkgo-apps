// @vitest-environment node
/**
 * Tier B：真实模型行为评估（手动 / 夜间，需要真实 API Key）——ppt 版。
 *
 * 运行方式：环境变量提供 OPENAI_API_KEY（/ LLM_API_KEY）后执行
 *   pnpm --filter @ginkgolab/app-ppt exec vitest run src/evals/tier-b.real-model.test.ts
 * 无 Key 时整组自动跳过（CI 默认不跑）。
 *
 * 评测面（T1：风格 × 主题矩阵，compile_deck 结构成功）：
 * 12 套风格预设 × 按品类映射的代表主题 = 12 夹具。每夹具走 build 档直出
 * （用户明确要求直接制作——跳过方案确认循环的合法入口）：spec 草稿先行 →
 * compile_deck → 停在 previewDsl 确认（阶段机 preview_ready）。
 * 逐页填充/交付环节需要真实用户确认循环，eval 不替代——断言面锁定「编译成功」。
 *
 * 硬断言（每夹具）：
 * 1. spec 落盘（decks/deck.spec.json）且 validateSlideSpec 通过（0 error）
 * 2. spec.style = 指定风格档的 baseStyle（风格矩阵的意义所在）
 * 3. decks/ 下 PPTX + HTML 双产物落盘
 * 轨迹（轮次/工具调用/token/耗时）按模型落盘 baselines/<model>.json（环形 20），
 * 漂移仅打印对比（人工审阅）。
 *
 * 成本预算：单夹具 maxSteps 40 / timeout 15min——compile_deck 是确定性秒级，
 * 大头在 LLM 生成 spec（token 量级 ≈ 视频工程搭建的轻量版）。
 *
 * 环境要求：sharp 可用（compile_deck 嵌图依赖，health 检查覆盖）；
 * 写盘经 GINKGO_DATA_DIR 重定向到临时目录（测试零污染）。
 * 基线更新流程：刻意模型切换 / prompt 显式评审变更 / 供应商波动人工确认——
 * 三种情形删 baselines/<model>*.json 重跑；其余红了先查原因。
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAnalyzeHandler } from "@ginkgolab/llm";
import { buildPptSystemPrompt } from "../prompt";
import { pptDeliverable } from "../deliverable";
import { getPptTools, resolveWorkspaceRoot } from "../server";
import { STYLE_PRESETS } from "../compose/stylePresets";
import { evaluatePptRun, type PptFixtureMetric, type PptBaselineState } from "./tierBGates";
import { DEFAULT_SPEC_PATH, validateSlideSpec } from "../pptSpec";
import type { HarnessEvent, TelemetrySink } from "@ginkgolab/harness-core";

const hasApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.LLM_API_KEY);

const modelName = process.env.OPENAI_MODEL ?? process.env.LLM_MODEL ?? "gpt-4o-mini";
const safeModel = modelName.replace(/[^a-zA-Z0-9._-]/g, "_");
const baselineDir = path.join(path.dirname(new URL(import.meta.url).pathname), "baselines");

/** 品类 → 代表主题（每风格按其品类配对自然主题，12 夹具全覆盖） */
const THEME_BY_CATEGORY: Record<string, string> = {
  商务汇报: "Q3 研发效能复盘：交付节奏、缺陷收敛与人力分布，含下季度改进计划",
  科技发布: "dsh-browser-view 产品 launch：给开发者的浏览器自动化插件（39 个工具 + 语义定位 + 选择器自愈）",
  品牌故事: "品牌十周年：从车库起步到行业标杆的叙事，强调匠心与用户共创",
  极简学术: "事件驱动架构详解：对比轮询模型，讲清解耦与扩展性收益",
};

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

/** 递归收集目录下匹配后缀的文件数 */
function countFiles(dir: string, ext: string): number {
  let count = 0;
  try {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) count += countFiles(p, ext);
      else if (name.toLowerCase().endsWith(ext)) count += 1;
    }
  } catch {
    /* 目录不存在 → 0 */
  }
  return count;
}

describe.skipIf(!hasApiKey)("Tier B build 档工程搭建评测（需 OPENAI_API_KEY）", () => {
  let dataRoot = "";
  let savedHome: string | undefined;
  let savedResolvedHome: string | undefined;
  // 聚合闸门（P2）：夹具指标跨 it 收集，afterAll 统一判 L2/L3
  const fixtureMetrics: PptFixtureMetric[] = [];
  let baselineState: PptBaselineState = {};

  beforeAll(() => {
    // 写盘重定向：沙箱工作区/遥测全部隔离到临时目录（测试零污染）。
    // 中和宿主环境残留（M7）：GINKGO_HOME / GINKGO_RESOLVED_HOME 优先级高于
    // GINKGO_DATA_DIR，任一存在都会让重定向失效、eval 写穿真实工作区
    dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tier-b-ppt-build-"));
    savedHome = process.env.GINKGO_HOME;
    savedResolvedHome = process.env.GINKGO_RESOLVED_HOME;
    delete process.env.GINKGO_HOME;
    delete process.env.GINKGO_RESOLVED_HOME;
    process.env.GINKGO_DATA_DIR = dataRoot;
  });

  afterAll(() => {
    // 聚合闸门（P2）：L2 合规率棘轮 + L3 轨迹尖峰。评审 C1/R2 修正：
    // - 违规以 Error 抛出（expect.fail 在部分 vitest 版本不存在）；
    // - 清理放 try/finally（抛出不泄漏临时目录与 env）；
    // - 违规红 run **不写基线推进**（evaluatePptRun 已返回未推进状态）
    let violationText: string | null = null;
    try {
      if (fixtureMetrics.length === 0) return; // 全 skip（无 Key）时无事可判
      const baselinePath = path.join(baselineDir, `${safeModel}.json`);
      let fileState: Record<string, unknown> = {};
      try {
        fileState = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as Record<string, unknown>;
      } catch {
        /* 基线文件缺失 = 首轮，无锚点不红 */
      }
      const evaluation = evaluatePptRun(fixtureMetrics, baselineState);
      if (evaluation.violations.length > 0) {
        violationText = evaluation.violations.map((v) => `闸门违规（${v.code}）：${v.detail}`).join("；");
        return; // 红 run 不写基线推进（评审 R2）
      }
      const merged = { ...fileState, ...evaluation.nextBaseline } as Record<string, unknown>;
      fs.writeFileSync(baselinePath, JSON.stringify(merged, null, 2));
      console.log(
        `[tier-b 闸门] 通过率 ${evaluation.passRate.toFixed(3)}（锚点 ${evaluation.nextBaseline.bestPassRate?.toFixed(3) ?? "首轮"}）；违规 0`,
      );
    } finally {
      delete process.env.GINKGO_DATA_DIR;
      if (savedHome !== undefined) process.env.GINKGO_HOME = savedHome;
      if (savedResolvedHome !== undefined) process.env.GINKGO_RESOLVED_HOME = savedResolvedHome;
      fs.rmSync(dataRoot, { recursive: true, force: true });
    }
    if (violationText) throw new Error(violationText);
  });

  for (const preset of STYLE_PRESETS) {
    const theme = THEME_BY_CATEGORY[preset.category] ?? THEME_BY_CATEGORY["商务汇报"];
    it(`build 档工程搭建：${preset.label} × ${theme.slice(0, 14)}…`, { timeout: 900_000 }, async () => {
      const events: HarnessEvent[] = [];
      const sink: TelemetrySink = { emit: (e) => events.push(e) };
      const sessionId = `tierb_ppt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const evalHandler = createAnalyzeHandler({
        defaultAppId: "ppt",
        deliverable: pptDeliverable,
        noApiKeyMessage: "⚠️ 请先配置 API Key。",
        resolveAppPrompt: (_appId, ctx) => buildPptSystemPrompt(ctx),
        resolveAppTools: (_appId, ctx) => getPptTools(ctx) as never,
        telemetry: sink,
      });

      // build 档直出（用户明确要求直接制作 = 合法入口，prompt 已覆盖该分支）：
      // 风格指定 + 主题 + 直接交付要求
      const brief =
        `按「${preset.label}」风格模板制作一份 deck：${theme}。` +
        `用户已明确要求跳过方案确认，直接制作：spec 草稿写入 ${DEFAULT_SPEC_PATH}，` +
        `调 compile_deck 编译交付（含版式库与 previewDsl）。`;
      const res = await evalHandler(
        makeRequest({
          messages: [{ role: "user", content: brief }],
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

      // 确定性后断言（不经 LLM）：沙箱目录单源复用 server 的
      // resolveWorkspaceRoot（TASK-009/M7——手推同式会被宿主 GINKGO_HOME
      // 优先级绕过 GINKGO_DATA_DIR 重定向，写穿真实工作区）
      const sandboxDir = path.join(resolveWorkspaceRoot("ppt"), sessionId);
      const specPath = path.join(sandboxDir, DEFAULT_SPEC_PATH);
      const specWritten = fs.existsSync(specPath);
      const failures: string[] = [];

      let specValid = false;
      let styleMatch = false;
      let specStyle: string | undefined;
      if (specWritten) {
        const verdict = validateSlideSpec(JSON.parse(fs.readFileSync(specPath, "utf-8")));
        if (verdict.ok) {
          specValid = true;
          specStyle = verdict.spec.style;
          styleMatch = specStyle === preset.baseStyle;
        } else {
          failures.push(`spec 校验失败:${verdict.errors.join("；").slice(0, 200)}`);
        }
      } else {
        failures.push("spec 未落盘");
      }

      // compile_deck 成功判定：任务输出含 previewDsl（粘贴请用户确认的标志）
      const compileOk = report.includes("previewDsl");
      const pptxWritten = countFiles(path.join(sandboxDir, "decks"), ".pptx") > 0;
      const htmlWritten = countFiles(path.join(sandboxDir, "decks"), ".html") > 0;

      if (!compileOk) failures.push("compile_deck 未成功（输出无 previewDsl）");
      if (!pptxWritten) failures.push("PPTX 产物缺失");
      if (!htmlWritten) failures.push("HTML 产物缺失");
      if (!styleMatch) failures.push(`风格不符:期望 ${preset.baseStyle} 实得 ${specStyle ?? "无"}`);

      const passed = specWritten && specValid && styleMatch && compileOk && pptxWritten && htmlWritten;

      // 轨迹指标先入列再硬断言（TASK-009 ①，对齐 design）：失败夹具也进
      // fixtureMetrics，否则 afterAll 的 passRate 恒 1.0、L2 合规率闸门成死代码
      const metric = {
        style: preset.key,
        theme,
        passed,
        steps: stepEvents.length,
        toolCalls: toolEvents.length,
        totalPromptTokens: finish?.totalPromptTokens,
        totalCompletionTokens: finish?.totalCompletionTokens,
        durationMs: finish?.durationMs,
        specWritten,
        specValid,
        styleMatch,
        compileOk,
        pptxWritten,
        htmlWritten,
        failures,
      };
      fixtureMetrics.push({ style: preset.key, passed, steps: metric.steps });

      // 结构硬断言（任一失败即红，failures 带定位）
      expect(
        passed,
        `夹具失败（${preset.label}）：${failures.join("；")}。输出片段:${report.slice(0, 300)}`,
      ).toBe(true);

      // 轨迹基线落盘（环形 20，漂移打印人工审阅）
      fs.mkdirSync(baselineDir, { recursive: true });
      const baselinePath = path.join(baselineDir, `${safeModel}.json`);
      type BuildBaseline = {
        runs?: Array<{ model: string; evaluatedAt: string; style: string; metric: typeof metric }>;
      };
      let baseline: BuildBaseline = {};
      if (fs.existsSync(baselinePath)) {
        baseline = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as BuildBaseline;
        // 闸门状态字段与新 runs 环共存于同文件（P2 扩展，向后兼容旧文件缺省）
        const state = baseline as unknown as PptBaselineState;
        baselineState = { bestPassRate: state.bestPassRate, perStyle: state.perStyle };
      }
      baseline.runs = baseline.runs ?? [];
      // 日志对比锚仅取通过 run（失败 run 步数天然虚高，仅作展示不影响闸门）
      const prev = [...baseline.runs].reverse().find((r) => r.style === preset.key && r.metric.passed);
      if (prev) {
        console.log(
          `[tier-b build 对比（人工审阅）] ${preset.key}: steps ${prev.metric.steps} → ${metric.steps}; ` +
            `prompt ${prev.metric.totalPromptTokens ?? "?"} → ${metric.totalPromptTokens ?? "?"}; ` +
            `passed ${prev.metric.passed} → ${metric.passed}`,
        );
      }
      baseline.runs.push({
        model: modelName,
        evaluatedAt: new Date().toISOString(),
        style: preset.key,
        metric,
      });
      baseline.runs = baseline.runs.slice(-20);
      fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2));

      console.log(
        `[tier-b build 效率度量] ${preset.key}: steps=${metric.steps} toolCalls=${metric.toolCalls} ` +
          `prompt=${metric.totalPromptTokens ?? "?"} completion=${metric.totalCompletionTokens ?? "?"} ` +
          `duration=${metric.durationMs ?? "?"}ms`,
      );
    });
  }
});
