/**
 * 会话工作区注册表（产物协议 P1）：
 * AppServerContract.refreshArtifact 的入参只有 artifactId（无工作区上下文），
 * 而 ppt 的 deck 产物落盘在**会话域沙箱**（含 customRootDir 外部绑定）——
 * 本模块在每次携带工作区上下文的回调（getTools / buildSystemPrompt）时登记
 * sessionId → sandboxDir，refreshArtifact 据此解析落盘位置。
 *
 * 生命周期：onSessionEnd 清理（防长驻进程 Map 无界增长）。
 */

const registry = new Map<string, string>();

export function registerSessionWorkspace(sessionId: string | undefined, sandboxDir: string): void {
  if (!sessionId || !sandboxDir) return;
  registry.set(sessionId, sandboxDir);
}

export function resolveSessionWorkspace(sessionId: string): string | null {
  return registry.get(sessionId) ?? null;
}

export function dropSessionWorkspace(sessionId: string): void {
  registry.delete(sessionId);
}

/** 测试专用：清空注册表 */
export function resetSessionWorkspaces(): void {
  registry.clear();
}
