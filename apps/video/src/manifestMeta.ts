import type { AppManifest } from "@ginkgolab/app-sdk";

/**
 * video manifest（纯元数据，服务端安全）。
 * 与 ./clientContract.ts（客户端契约纯数据）分离——发布出口 ./manifest
 * 只指向本文件（app-ppt / app-design 同款拆分）。
 */
export const videoManifest: AppManifest = {
  id: "video",
  name: "视频创作工坊",
  description:
    "对话式生成 HyperFrames 视频：方案卡定故事线与整体风格，HTML 工程搭建、多级预览逐级确认，确定性渲染 MP4 交付；工程保留在会话沙箱可继续改稿。",
  icon: "Clapperboard",
  version: "0.5.2",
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
  package: "@ginkgolab/app-video",
  category: "视频创作",
  tags: ["视频", "MP4", "动画", "HyperFrames", "动效"],
  author: "Ginkgo Team",
  /**
   * 权限申请（权限模型 v1，两段握手）：
   * - workspace.write：工程文件与渲染产物写入会话沙箱；
   * - shell.execute：经 cliBridge 调用 HyperFrames CLI（依赖直连 `node <bin>`）；
   * - network.outbound：Chrome/字体的下载与 Google Fonts 补权重（CLI 本体已随依赖安装）。
   * 配套 server.toolPermissions 成对声明（default deny）。
   */
  permissions: ["workspace.read", "workspace.write", "shell.execute", "network.outbound"],
  /**
   * 客户端组件入口（npm 安装形态）：宿主经 GET /api/apps/video/client-entry
   * 下发该 IIFE 产物（全局名 __GINKGO_PLUGIN__，react 走宿主运行时），
   * 浏览器取回后即用应用自己的 VideoWorkspace 与 videoLibrary 方案卡渲染。
   */
  clientEntry: "dist/client-runtime.global.js",
};
