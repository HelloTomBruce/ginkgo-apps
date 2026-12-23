/**
 * 演示工坊数据根（P4 模板设计流程·裁决版）：
 * 文件写入由基座完成（createSandboxTools 写原语），应用只规定**相对目录**，
 * 根目录由基座决定——CLI 运行的服务 = 用户根目录/.ginkgo（经 CLI 注入的
 * GINKGO_RESOLVED_HOME / GINKGO_HOME / GINKGO_DATA_DIR 环境解析，与基座
 * server/index 的 resolveWorkspaceRoot 同式）。
 *
 * 模板库相对目录：ppt-templates/<slug>.json（一模板一文件；目录带应用标识，
 * 多应用共享同一基座数据根时不串位）。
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
export const TEMPLATE_STORE_DIR = "ppt-templates";

export function templateStoreRoot(): string {
  return path.join(resolvePptDataRoot(), TEMPLATE_STORE_DIR);
}

/** 模板 JSON 形状描述（save_template 工具与模板设计 prompt 共享同一份，
 * 评审 Co1——杜绝工具描述与 prompt 双处手抄漂移） */
export const TEMPLATE_JSON_SHAPE_DESC =
  "JSON 形状：{ id: tpl_<8位随机>, name, category（商务汇报|科技发布|品牌故事|极简学术）, " +
  "layouts: [3-5 个版式（含 slot 标记）], palette: 9 键 hex, typeScale: 7 键 px, savedAt: epoch ms }。" +
  "palette/typeScale 必须与已确认的预览逐字一致。";
