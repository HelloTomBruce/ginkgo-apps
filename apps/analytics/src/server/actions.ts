/**
 * analytics 动作网关的动作名唯一事实源（Phase 2 / T2.4）：
 * dispatchAction 的 case 分发与未来调用方（宿主/客户端 fetch）共用本常量与
 * 联合类型——新增动作在此登记，两端获得编译期保护，魔法字符串归零。
 */
export const ANALYTICS_ACTIONS = {
  /** 物化预览：按查询定义试取数（模板派生/组件目录预览） */
  previewQuery: "preview_query",
  /** 模板实例化：按槽位重绑定模板并落盘新收藏 */
  createFromTemplate: "create_from_template",
} as const;

/** 动作网关支持的合法动作名联合 */
export type AnalyticsAction =
  (typeof ANALYTICS_ACTIONS)[keyof typeof ANALYTICS_ACTIONS];

/** 运行期守卫：未知动作名（网关 default 分支抛错前的类型面判断） */
export function isAnalyticsAction(action: string): action is AnalyticsAction {
  return Object.values(ANALYTICS_ACTIONS).includes(action as AnalyticsAction);
}
