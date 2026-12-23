import fs from "node:fs/promises";
import path from "node:path";
import type { AppArtifactItem } from "@ginkgolab/app-sdk";
import { CliBridge, type BoardDetail, type DashboardArtifact } from "./cliBridge";
import { getHealStats, type HealStats } from "./selfHeal";
import { diffTokens, buildChangelog } from "./tokenDiff";

export interface DesignStatusResponse {
  hasCanvas: boolean;
  canvasTitle?: string;
  boardCount: number;
  boards: string[];
  boardsDetail?: BoardDetail[];
  dashboards?: DashboardArtifact[];
  hasClaudeData?: boolean;
  previewUrl?: string;
  systemPreviewUrl?: string;
  workspacePath?: string;
  hasDesignSystem: boolean;
  designSystem?: Record<string, unknown>;
  /** project/tokens.json 结构化内容（列表格式 Token 数据面，可视化消费；缺失即 undefined） */
  tokens?: Record<string, unknown>;
  /** 自愈闭环遥测（只记次数不记内容；status 动作投影） */
  heal?: HealStats;
  checkResult?: {
    problems: number;
    issues?: Array<{ file: string; message: string }>;
  };
}

export class DesignService {
  /**
   * 获取工作区设计资产状态（供 API 路由与 dispatchAction 消费）
   */
  static async getStatus(workspaceDir: string): Promise<DesignStatusResponse> {
    const meta = await CliBridge.getWorkspaceDesignMeta(workspaceDir);
    let checkResult: DesignStatusResponse["checkResult"] = undefined;
    let previewUrl: string | undefined;
    let tokens: Record<string, unknown> | undefined;

    // Token 数据面：designSystemJson 可能就是 tokens.json（候选路径优先读
    // design-system.json 索引），可视化需要真正的 tokens 内容——显式再读一次
    // project/tokens.json（只读，不存在即 undefined，不吞解析错误到静默）。
    try {
      const tokensPath = path.join(workspaceDir, "project", "tokens.json");
      const parsed: unknown = JSON.parse(await fs.readFile(tokensPath, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        tokens = parsed as Record<string, unknown>;
      }
    } catch {
      // tokens.json 缺失或未生成：可视化走引导态
    }

    if (meta.hasCanvas) {
      const check = await CliBridge.checkCanvas(workspaceDir);
      checkResult = {
        problems: check.problems,
        issues: check.issues,
      };

      // 尝试启动或获取现有服务的 url
      const serveRes = await CliBridge.serveCanvas(workspaceDir);
      if (serveRes.url) {
        previewUrl = serveRes.url;
      }
    }

    let systemPreviewUrl: string | undefined;
    if (meta.hasDesignSystem) {
      // 尝试启动或获取现有 Design System 编辑器服务的 url
      const serveDsRes = await CliBridge.serveDesignSystem(workspaceDir);
      if (serveDsRes.url) {
        systemPreviewUrl = serveDsRes.url;
      }
    }

    return {
      hasCanvas: meta.hasCanvas,
      canvasTitle: typeof meta.canvasJson?.title === "string" ? meta.canvasJson.title : undefined,
      boardCount: meta.boards.length,
      boards: meta.boards,
      boardsDetail: meta.boardsDetail,
      dashboards: meta.dashboards,
      hasClaudeData: meta.dashboards.length > 0,
      previewUrl,
      systemPreviewUrl,
      workspacePath: workspaceDir,
      hasDesignSystem: meta.hasDesignSystem,
      designSystem: meta.designSystemJson,
      tokens,
      heal: getHealStats(workspaceDir),
      checkResult,
    };
  }

  /**
   * 平台产物枚举契约（listArtifacts）实现：
   * 聚合画板 boards、Claude Data 看板与 Design System 规范文件
   */
  static async listArtifacts(workspaceDir: string): Promise<AppArtifactItem[]> {
    const meta = await CliBridge.getWorkspaceDesignMeta(workspaceDir);
    const artifacts: AppArtifactItem[] = [];

    // 1. 视觉画板产物（单板维度与整体画布）
    if (meta.hasCanvas) {
      artifacts.push({
        id: "canvas:index",
        name: typeof meta.canvasJson?.title === "string" ? meta.canvasJson.title : "视觉设计画板总引",
        type: "canvas",
        path: "project/canvas.json",
        updatedAt: Date.now(),
      });

      for (const board of meta.boardsDetail) {
        artifacts.push({
          id: `board:${board.key}`,
          name: `${board.title} (${board.width}×${board.height})`,
          type: "board",
          path: `project/${board.key}`,
          updatedAt: Date.now(),
        });
      }
    }

    // 2. Claude Data 数据看板产物
    for (const d of meta.dashboards) {
      artifacts.push({
        id: d.id,
        name: d.title,
        type: "dashboard",
        path: d.relativePath,
        sizeBytes: d.sizeBytes,
        updatedAt: d.updatedAt || Date.now(),
      });
    }

    // 3. 设计系统规范
    if (meta.hasDesignSystem) {
      artifacts.push({
        id: "design-system:tokens",
        name: "Design System Tokens",
        type: "system",
        path: "project/design-system.json",
        updatedAt: Date.now(),
      });
    }

    return artifacts;
  }

  /**
   * 手动控制画板服务
   */
  static async serve(workspaceDir: string) {
    return CliBridge.serveCanvas(workspaceDir);
  }

  static async stop(workspaceDir: string) {
    return CliBridge.stopCanvas(workspaceDir);
  }

  /**
   * 手动控制设计系统服务
   */
  static async serveSystem(workspaceDir: string) {
    return CliBridge.serveDesignSystem(workspaceDir);
  }

  static async stopSystem(workspaceDir: string) {
    return CliBridge.stopDesignSystem(workspaceDir);
  }

  /**
   * 触发设计系统代码审查
   */
  static async audit(targetDir: string) {
    return CliBridge.auditDesignSystem(targetDir);
  }

  /**
   * Token 变更 diff / changelog（演进治理）：
   * baseline 为基线 tokens.json 对象（调用方保证；客户端透传路径一律拒绝——
   * 安全线约束同 ctx 解析纪律）；当前 tokens.json 由服务端按会话沙箱读取。
   * 影响面：扫描 project/*.dc.html 正文对变更 token 名的引用（字符串级）。
   */
  static async tokenDiff(workspaceDir: string, baseline: Record<string, unknown>) {
    let current: unknown;
    try {
      current = JSON.parse(
        await fs.readFile(path.join(workspaceDir, "project", "tokens.json"), "utf-8"),
      );
    } catch {
      throw new Error("当前工作区不存在可解析的 project/tokens.json，无法对比");
    }
    const diff = diffTokens(baseline, current);
    // 影响面：变更 token 名（删除/值变更/语义变更）在画板文件中的字符串引用；
    // 纯新增（无变更名）时跳过扫描（O4：零命中不读文件）
    const changedNames = new Set(
      [...diff.removed, ...diff.valueChanged, ...diff.semanticChanged].map((c) => c.name),
    );
    const boards: string[] = [];
    if (changedNames.size > 0) {
      try {
        const projectDir = path.join(workspaceDir, "project");
        for (const entry of await fs.readdir(projectDir)) {
          if (!entry.endsWith(".dc.html")) continue;
          const content = await fs.readFile(path.join(projectDir, entry), "utf-8");
          for (const name of changedNames) {
            if (content.includes(name)) {
              boards.push(`project/${entry}`);
              break;
            }
          }
        }
      } catch {
        // 无画板产物时影响面为空，不阻塞 diff
      }
    }
    return {
      diff,
      changelog: buildChangelog(diff, "Design Tokens", { boards }),
    };
  }
}
