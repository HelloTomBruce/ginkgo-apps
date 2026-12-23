/**
 * ppt 动作名唯一事实源（产物协议 P1，对齐 analytics actions.ts 模式）：
 * dispatchPptAction 的分发与客户端调用方共用本常量与联合类型——新增动作在
 * 此登记，两端获得编译期保护，魔法字符串归零。
 */
export const PPT_ACTIONS = {
  /** 三件套分组与「spec 已修改未编译」标记 */
  deckStatus: "deck_status",
  /** 派生品牌风格档保存（沙箱会话域） */
  brandStyleSave: "brand-style-save",
  brandStyleList: "brand-style-list",
  brandStyleDelete: "brand-style-delete",
  /** 模板设计流程落盘（模型产 JSON → 用户点击保存 → 应用级全局库） */
  deckTemplateDesignedSave: "deck-template-designed-save",
  deckTemplateList: "deck-template-list",
  deckTemplateDelete: "deck-template-delete",
  /** deck 规格使用遥测投影（键计数，无内容） */
  usageStats: "usage_stats",
  /** T4 页级重生成（沙箱锁三段式） */
  pageRegenStart: "page_regen_start",
  pageRegenVerify: "page_regen_verify",
  pageRegenCancel: "page_regen_cancel",
} as const;

/** 合法动作名联合 */
export type PptAction = (typeof PPT_ACTIONS)[keyof typeof PPT_ACTIONS];

/** 运行期守卫：未知动作名判定 */
export function isPptAction(action: string): action is PptAction {
  return Object.values(PPT_ACTIONS).includes(action as PptAction);
}
