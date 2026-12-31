import type { AppManifest } from "@ginkgolab/app-sdk";

/**
 * ppt manifest（纯元数据，服务端安全）。
 * 与 ./manifest.ts（客户端契约，含组件引用）分离——发布出口 ./manifest
 * 只指向本文件，避免客户端组件链拖入服务端消费方（app-design 同款拆分）。
 */
export const pptManifest: AppManifest = {
  id: "ppt",
  name: "演示工坊",
  description:
    "把传统演示文稿应用改造为智能体应用：一句话需求到叙事大纲与逐页设计，交付可在 PowerPoint / WPS 打开继续编辑的 .pptx，附可放映网页版幻灯片；工作台只是沙箱产物的只读投影。",
  icon: "Presentation",
  version: "0.5.2",
  /**
   * 权限声明（权限模型 v2 · strict default-deny，指南 §4.9 / RFC-2 §10.2）。
   * 与 server 面四声明成对（toolPermissions / actionPolicies；本应用无
   * httpHandlers）——所需权限必须 ⊆ 本清单：
   * - workspace.read/write：会话沙箱 deck 三件套、模板库与渲染产物读写
   *   （sandbox 原子工具 + diagram 导出 + compile_deck 交付物）；
   * - shell.execute：run_command 工具 + diagram_import 的 python3 导入增强；
   * - app.storage：模板库落盘在平台数据区 ppt-templates/（pptDataRoot），
   *   与 deck-template-* 动作、save_template 工具同源。
   * 无 network.outbound：imageGen 是本地 SVG→PNG，不出网。
   */
  permissions: ["workspace.read", "workspace.write", "shell.execute", "app.storage"],
  /** 平台版本契约（W1）：针对平台 0.3.x + 客户端 ABI 1 构建与验证 */
  engines: { platform: ">=0.3.0 <0.5.0" },
  clientAbi: 2,
  /**
   * 安装态自包含面声明（基座 R2）：manifest.bundledDeps 与产物实际内联面
   * 逐项相等（assertBundledDeps 构建期强制）。本应用 dependencies 全部为
   * 外部供给（契约包走运行时白名单 / 数据库与原生依赖 registry 下载进
   * 私有树），无内联 dependencies——空集。
   */
  bundledDeps: ["@ginkgolab/skills"], // use_skill 工具内联（server 面，node:fs 读取 ~/.agents/skills）
  /** npm 包名（宿主据此在 plugins 目录定位包与客户端入口） */
  package: "@ginkgolab/app-ppt",
  /**
   * 客户端组件入口（npm 安装形态）：宿主经 GET /api/apps/ppt/client-entry
   * 下发该 IIFE 产物（全局名 __GINKGO_PLUGIN__，react 走宿主运行时），
   * 浏览器取回后即用应用自己的 PptWorkspace 渲染工作台。
   */
  clientEntry: "dist/client-runtime.global.js",
  category: "演示创作",
  tags: ["PPT", "pptx", "幻灯片", "演示", "叙事"],
  author: "Ginkgo Team",
};
