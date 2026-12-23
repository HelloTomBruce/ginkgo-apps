// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useDesignWorkspace } from "./useDesignWorkspace";

/**
 * handleRunAudit 结构化结果生命周期：成功装填 → 失败清空（旧违规数据
 * 不得冒充本轮结果）。走 hook 直测（比经 Viewer 更聚焦取数逻辑）。
 */

const STRUCTURED = {
  passed: false,
  totalViolations: 1,
  fileCount: 1,
  tokenUsageRate: 0,
  tokenRefs: 0,
  violationsByFile: [{ file: "src/App.tsx", violations: [{ file: "src/App.tsx", line: 2, value: "#f00" }] }],
};

function mockFetchOnce(responses: Array<Record<string, unknown> | "reject">) {
  const queue = [...responses];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      const next = queue.shift() ?? {};
      if (next === "reject") throw new Error("network down");
      return { ok: true, json: async () => next };
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useDesignWorkspace handleRunAudit 结构化结果生命周期", () => {
  it("成功装填 structured；随后审查失败时 structured 被清空（不残留旧数据）", async () => {
    mockFetchOnce([
      // 初始 status / files / 首次 audit 成功 / 二次 audit 失败
      { hasCanvas: false, hasDesignSystem: false },
      { files: [] },
      { report: "发现 1 处硬编码样式 (涉及 1 个文件)", passed: false, structured: STRUCTURED },
      "reject",
    ]);

    const { result } = renderHook(() =>
      useDesignWorkspace({ sessionId: "sess-audit-test", appId: "design", activeTab: "system" }),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.handleRunAudit();
    });
    expect(result.current.auditStructured).toEqual(STRUCTURED);
    expect(result.current.auditPassed).toBe(false);

    // 二次审查网络失败 → structured 清空，回落原文态
    await act(async () => {
      await result.current.handleRunAudit();
    });
    expect(result.current.auditStructured).toBeNull();
    expect(result.current.auditReport).toContain("审查失败");
    expect(result.current.auditPassed).toBe(false);
  });
});
