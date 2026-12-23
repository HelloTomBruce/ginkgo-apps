// @vitest-environment node
/**
 * ppt 系统 prompt 黄金基线（架构对齐 P2，照搬 analytics prompt.golden 模式）：
 * buildPptSystemPrompt 三档输出（plan / build 直出 / build+confirm）逐字节锁定。
 *
 * 与语义断言（prompt.test.ts）互补：语义锚点防结构回归，golden 防任何字符级
 * 漂移。差异要么是 bug，要么经评审后显式刷新基线：
 *   UPDATE_GOLDEN=1 pnpm --filter @ginkgolab/app-ppt exec vitest run src/prompt.golden.test.ts
 * （精确匹配 "1"；写后回读断言；基线文件必须随改动一起提交）
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { AppServerContext } from "@ginkgolab/app-sdk";
import { buildPptSystemPrompt } from "./prompt";

const GOLDEN_PATH = path.join(__dirname, "__golden__", "ppt.prompt.golden.md");

function ctxOf(mode: AppServerContext["mode"], confirm?: boolean): AppServerContext {
  return { appId: "ppt", sessionId: "golden-sess", mode, ...(confirm ? { confirm } : {}) };
}

// 评审 C-1：locale 分叉入基线（outputLanguageInstruction 依赖 ctx.locale）——
// 锁定 en 界面语言下的输出指令字符面
const ctxEn = (): AppServerContext => ({
  appId: "ppt",
  sessionId: "golden-sess",
  mode: "build",
  confirm: true,
  locale: "en-US",
});

function buildAllPrompts(): Record<string, string> {
  return {
    plan: buildPptSystemPrompt(ctxOf("plan")),
    "build-direct": buildPptSystemPrompt(ctxOf("build")),
    "build-confirm": buildPptSystemPrompt(ctxOf("build", true)),
    "build-confirm-en": buildPptSystemPrompt(ctxEn()),
  };
}

describe("ppt prompt 黄金基线（P2）", () => {
  it("三档 prompt 与基线逐字节一致", () => {
    const prompts = buildAllPrompts();
    const rendered = Object.entries(prompts)
      .map(([mode, text]) => `<!-- mode: ${mode} -->\n${text}`)
      .join("\n\n=====\n\n");

    // 评审 F1 同款：精确匹配 "1"（=0/=false 不触发）+ 写后回读断言 + 提交提醒
    if (process.env.UPDATE_GOLDEN === "1") {
      fs.mkdirSync(path.dirname(GOLDEN_PATH), { recursive: true });
      fs.writeFileSync(GOLDEN_PATH, rendered, "utf-8");
      const written = fs.readFileSync(GOLDEN_PATH, "utf-8");
      expect(written, "基线写盘失败（回读不一致）").toBe(rendered);
      console.warn(
        `[ppt.prompt.golden] 基线已刷新并写入 ${GOLDEN_PATH}（${rendered.length} 字符）——` +
          "该文件必须随本改动一起提交，否则 CI 上的守卫将失败",
      );
      return;
    }

    expect(fs.existsSync(GOLDEN_PATH), `基线文件缺失，先执行 UPDATE_GOLDEN=1 生成: ${GOLDEN_PATH}`).toBe(
      true,
    );
    const golden = fs.readFileSync(GOLDEN_PATH, "utf-8");
    expect(rendered).toBe(golden);
  });
});
