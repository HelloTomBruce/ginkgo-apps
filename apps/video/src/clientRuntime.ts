/**
 * 客户端组件入口（npm 安装形态，app-ppt clientRuntime 同构）。
 *
 * 宿主经 GET /api/apps/video/client-entry 下发本文件（构建为 IIFE，全局名
 * __GINKGO_PLUGIN__），浏览器加载后从全局注册表取回插槽组件。
 *
 * uiSpecLibrary（videoLibrary：Root + StorylineCard + StyleBoardCard）与
 * WorkspaceComponent（VideoWorkspace）是运行时对象/组件，无法经 /api/apps
 * 的 JSON 投影下发——必须随客户端 bundle 送达。
 */
import { StyleTemplateModal } from "./client/StyleTemplateModal";
import { TimelineToolCard } from "./client/TimelineToolCard";
import type { AppSidebarQuickActionSpec, AppToolRendererSpec } from "@ginkgolab/app-sdk";

export { VideoWorkspace as WorkspaceComponent } from "./client/VideoWorkspace";
export { videoLibrary as uiSpecLibrary } from "./client/videoLibrary";

/**
 * 侧边栏底部快捷入口（T2）：视频风格模板库预览与规范消息一键带入。
 * 与 uiSpecLibrary 同通道（运行时回调对象，随客户端 bundle 送达）。
 */
export const sidebarQuickActions: AppSidebarQuickActionSpec[] = [
  {
    key: "style-templates",
    // 基础语言 label（zh）；en 经契约 messages["en-US"].sidebarQuickActions
    // 按 key 覆盖（宿主 localizeClientContract 随语言切换重解析）
    label: "风格模板",
    icon: "Palette",
    Component: StyleTemplateModal,
  },
];

/**
 * T5 走查「时间线只有 JSON」修复：video_timeline 工具结果的对话面渲染卡
 * （轨道色块可视化，解析失败回落原始输出折叠）。
 */
export const toolRenderers: AppToolRendererSpec[] = [
  {
    toolName: "video_timeline",
    renderer: TimelineToolCard,
    defaultOpen: true,
    title: "工程时间线",
  },
];
