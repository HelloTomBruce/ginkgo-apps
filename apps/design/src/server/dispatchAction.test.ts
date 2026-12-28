import { describe, it, expect, vi, beforeEach } from "vitest";
import { dispatchDesignAction } from "./dispatchAction";
import { DesignService } from "./designService";

vi.mock("./designService", () => ({
  DesignService: {
    getStatus: vi.fn(async () => ({ hasCanvas: true })),
    listArtifacts: vi.fn(async () => []),
    serve: vi.fn(async () => ({ url: "http://127.0.0.1:4791/design/mock/" })),
    stop: vi.fn(async () => ({ stopped: true })),
    serveSystem: vi.fn(async () => ({ url: "http://127.0.0.1:4792/system/mock/" })),
    stopSystem: vi.fn(async () => ({ stopped: true })),
    audit: vi.fn(async () => ({ report: "审查通过", passed: true })),
  },
}));

const ctx = { appId: "design", sessionId: "sess-1", workspaceDir: "/tmp/sandbox" };

describe("dispatchDesignAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("status / artifacts / serve / stop 委托 DesignService 并传入网关解析的可信沙箱路径", async () => {
    await dispatchDesignAction("status", {}, ctx);
    expect(DesignService.getStatus).toHaveBeenCalledWith("/tmp/sandbox");

    await dispatchDesignAction("artifacts", {}, ctx);
    expect(DesignService.listArtifacts).toHaveBeenCalledWith("/tmp/sandbox");

    await dispatchDesignAction("serve", {}, ctx);
    expect(DesignService.serve).toHaveBeenCalledWith("/tmp/sandbox");

    await dispatchDesignAction("stop", {}, ctx);
    expect(DesignService.stop).toHaveBeenCalledWith("/tmp/sandbox");

    await dispatchDesignAction("serve_system", {}, ctx);
    expect(DesignService.serveSystem).toHaveBeenCalledWith("/tmp/sandbox");

    await dispatchDesignAction("stop_system", {}, ctx);
    expect(DesignService.stopSystem).toHaveBeenCalledWith("/tmp/sandbox");
  });

  it("audit 忽略 payload 中客户端透传的 targetDir，恒用可信沙箱路径（防路径注入）", async () => {
    await dispatchDesignAction("audit", { targetDir: "/Users/zhangbei/evil" }, ctx);
    expect(DesignService.audit).toHaveBeenCalledTimes(1);
    expect(DesignService.audit).toHaveBeenCalledWith("/tmp/sandbox");
    expect(DesignService.audit).not.toHaveBeenCalledWith("/Users/zhangbei/evil");
  });

  it("未知动作抛错（网关映射为 500）", async () => {
    await expect(dispatchDesignAction("hack", {}, ctx)).rejects.toThrow("Unknown design action: hack");
  });

  describe("token_diff（演进治理动作）", () => {
    it("缺 baseline / baseline 传路径或数组一律结构化拒绝（防路径注入，负例）", async () => {
      // 动作面惯例（对齐 toolFailure 语义）：缺必需参数/非法形态返回结构化
      // { ok:false, error } 而非抛异常——conformance 端到端冒烟以空 payload
      // 调用全部只读动作，抛异常会被判为动作缺陷。安全属性不变：路径串 /
      // 数组形态（注入负例）与缺席同样拒绝，均不触达 DesignService。
      for (const bad of ["/etc/passwd", ["/etc/passwd"]] as unknown[]) {
        const r = (await dispatchDesignAction(
          "token_diff",
          { baseline: bad },
          ctx,
        )) as { ok?: boolean; error?: string };
        expect(r.ok).toBe(false);
        expect(r.error).toContain("baseline");
      }
      // 缺 baseline（空 payload）同样结构化拒绝
      const r = (await dispatchDesignAction("token_diff", {}, ctx)) as {
        ok?: boolean;
        error?: string;
      };
      expect(r.ok).toBe(false);
      expect(r.error).toContain("baseline");
    });
  });
});
