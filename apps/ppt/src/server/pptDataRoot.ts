/**
 * 演示工坊数据根（P4 模板设计流程·裁决版）：
 * 文件写入由基座完成（createSandboxTools 写原语），应用只规定**相对目录**，
 * 根目录由基座决定——CLI 运行的服务 = 用户根目录/.ginkgo（经 CLI 注入的
 * GINKGO_RESOLVED_HOME / GINKGO_HOME / GINKGO_DATA_DIR 环境解析，与基座
 * server/index 的 resolveWorkspaceRoot 同式）。
 *
 * 模板库相对目录：templates/deck-templates.d/<slug>.json（一模板一文件）。
 */

import path from "node:path";

export function resolvePptDataRoot(): string {
  const explicit = process.env.GINKGO_DATA_DIR?.trim() || process.env.GINKGO_HOME?.trim();
  if (explicit) return path.join(path.resolve(explicit), "data");
  const resolved = process.env.GINKGO_RESOLVED_HOME?.trim();
  if (resolved) return path.join(path.resolve(resolved), "data");
  return path.join(process.cwd(), "data");
}

/** 模板库相对目录（应用声明的写入位置；根由基座决定） */
export const TEMPLATE_STORE_DIR = path.join("templates", "deck-templates.d");

export function templateStoreRoot(): string {
  return path.join(resolvePptDataRoot(), TEMPLATE_STORE_DIR);
}
