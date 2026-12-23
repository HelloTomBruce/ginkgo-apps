import { describe, it, expect } from "vitest";
import { analyticsClientData } from "./clientContract";

/**
 * sidebar en overlay 与契约声明的一致性守卫：
 * 宿主 localizeClientContract 按 key 静默匹配（!== undefined），键拼错或
 * 改键都会静默失效——此处双向断言防漂移。
 */
describe("analyticsClientData en overlay 一致性", () => {
  const overlay = analyticsClientData.messages?.["en-US"];
  const quick = overlay?.sidebarQuickActions ?? {};
  const contractActions = analyticsClientData.sidebarQuickActions ?? [];

  it("sidebarQuickActions overlay ⊆ 契约 keys，且契约全覆盖", () => {
    for (const key of Object.keys(quick)) {
      expect(
        contractActions.some((a) => a.key === key),
        `未知 quick action key: ${key}`,
      ).toBe(true);
    }
    for (const action of contractActions) {
      expect(quick[action.key], `quick action ${action.key} 缺 en label 覆盖`).toBeDefined();
    }
  });
});
