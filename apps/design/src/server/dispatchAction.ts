import type { AppActionContext } from "@ginkgolab/app-sdk";
import { DesignService } from "./designService";

/**
 * 体验设计工坊自治动作分发器（RPC 处理入口）
 * 供平台通用网关 POST /api/apps/design/action 消费
 *
 * 安全线约束：所有动作的工作目录一律取 ctx.workspaceDir
 * （由网关经 sessionId 归一化解析的可信沙箱路径），
 * 不接受任何客户端透传的文件系统路径（防 Path Traversal）。
 */
export async function dispatchDesignAction(
  action: string,
  payload: Record<string, unknown>,
  ctx: AppActionContext,
): Promise<unknown> {
  const workspaceDir = ctx.workspaceDir;

  switch (action) {
    case "status": {
      return await DesignService.getStatus(workspaceDir);
    }
    case "artifacts": {
      return await DesignService.listArtifacts(workspaceDir);
    }
    case "serve": {
      return await DesignService.serve(workspaceDir);
    }
    case "stop": {
      return await DesignService.stop(workspaceDir);
    }
    case "serve_system": {
      return await DesignService.serveSystem(workspaceDir);
    }
    case "stop_system": {
      return await DesignService.stopSystem(workspaceDir);
    }
    case "audit": {
      return await DesignService.audit(workspaceDir);
    }
    /**
     * Token 变更 diff / changelog（演进治理）：baseline 只收对象（客户端
     * 透传路径一律拒绝——安全线约束同 ctx 解析纪律），域逻辑在 DesignService。
     */
    case "token_diff": {
      const baseline = payload.baseline;
      if (!baseline || typeof baseline !== "object" || Array.isArray(baseline)) {
        // 结构化拒绝而非抛异常（动作面惯例，对齐 toolFailure 语义）：conformance
        // 端到端冒烟以空 payload 调用全部只读动作——缺必需参数属可预期调用错误，
        // 抛异常会被 verifier 判为动作缺陷
        return {
          ok: false,
          error: "token_diff 需要在 payload.baseline 提供基线 tokens.json 对象",
        };
      }
      return await DesignService.tokenDiff(workspaceDir, baseline as Record<string, unknown>);
    }
    default: {
      throw new Error(`Unknown design action: ${action}`);
    }
  }
}
