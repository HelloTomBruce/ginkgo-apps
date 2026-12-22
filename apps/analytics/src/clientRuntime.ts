/**
 * 客户端组件入口（npm 安装形态）。
 *
 * 宿主经 GET /api/apps/analytics/client-entry 下发本文件（构建为 IIFE，全局名
 * __GINKGO_PLUGIN__），浏览器加载后从全局取回这些插槽与运行期导出，
 * 与 /api/apps 的纯数据投影（install 定义的 clientContract）按 key 合并
 * （clientRuntimeMerge：runtime 覆盖 base）。
 *
 * 与 workspace 形态（src/index.ts / manifest.ts）的差异：这里只导出
 * **客户端插槽组件与运行期导出**（AppClientRuntimeExports 面），不含
 * manifest / server 契约——那些走服务端定义。
 *
 * uiSpecLibrary：宿主 UiSpec 渲染引擎消费的组件库实例
 * （analyticsLibrary，含 24 个数据分析图表/布局/指标组件）。它是运行时对象
 * （含函数），无法经 JSON 投影下发——必须随客户端 bundle 一起送达
 * （app-ppt 同通道已验证）。
 */
import { setPreviewQueryUrl } from "./dashboard-lib/charts/chartServices";
import { analyticsManifest } from "./manifestMeta";
import { analyticsClientData } from "./clientContract";
import { MethodologyModal } from "./client/MethodologyModal";
import { ComponentCatalogModal } from "./client/ComponentCatalogModal";
import { CrossSourceSettings } from "./client/CrossSourceSettings";
import { DashboardsTab } from "./client/DashboardsTab";

export { AnalysisCanvas as WorkspaceComponent } from "./client/AnalysisCanvas";
export { SourcePicker as InputAccessoryComponent } from "./client/SourcePicker";
export { analyticsLibrary as uiSpecLibrary } from "./dashboard-lib/index";
export { DashboardBlockExtension as MessageBlockExtension } from "./client/DashboardBlockExtension";

/**
 * 侧栏扩展 Tab（AppSidebarTabSpec）：dashboards tab 的收藏面板组件由本 IIFE
 * 供给（组件不可 JSON 序列化）；纯数据（label/icon/描述与 en 覆盖层）在
 * clientContract（安装定义投影），宿主按 key 合并后 localize 覆盖层仍生效。
 */
export const sidebarTabs = (analyticsClientData.sidebarTabs ?? []).map((tab) =>
  tab.key === "dashboards" ? { ...tab, Component: DashboardsTab } : tab
);

/**
 * 图表服务端点注入（本 IIFE 自带一份 @ginkgolab/components 实例，与宿主那份
 * 不共享模块状态）：看板 REST 宿主 = 本应用自身，端点由自身 manifest.id 拼装
 * （应用认识自己的 id 是合法的；组件包不内置任何宿主路由）。
 */
setPreviewQueryUrl(`/api/apps/${analyticsManifest.id}/dashboards/preview-query`);
export { resolveMethodologyPresets as resolvePresetQueries } from "./client/methodologyPresets";

// 快捷动作弹层与设置分区（组件由本 IIFE 供给；key/label/icon 纯数据在
// install 定义的 clientContract 投影里缺省，合并时以 runtime 侧整条覆盖）
export const sidebarQuickActions = [
  {
    key: "methodology",
    label: "分析方法论",
    icon: "BookOpen",
    Component: MethodologyModal,
  },
  {
    key: "components",
    label: "可视化组件",
    icon: "LayoutGrid",
    Component: ComponentCatalogModal,
  },
];

export const settingsSections = [
  {
    key: "cross-source",
    label: "跨源映射",
    icon: "Link2",
    Component: CrossSourceSettings,
  },
];
