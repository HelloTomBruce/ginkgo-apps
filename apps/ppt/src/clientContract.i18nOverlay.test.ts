import { describe, it, expect } from "vitest";
import { pptClientData } from "./clientContract";
import { sidebarQuickActions } from "./clientRuntime";

/**
 * sidebar/工具卡 en overlay 与 spec 声明的一致性守卫：
 * 宿主 localizeClientContract 按 key 静默匹配（!== undefined），键拼错或
 * spec 改键都会静默失效——此处双向断言防漂移。
 */
describe("pptClientData en overlay 一致性", () => {
  const overlay = pptClientData.messages?.["en-US"];
  const quick = overlay?.sidebarQuickActions ?? {};
  const trOverlay = overlay?.toolRenderers ?? {};

  it("sidebarQuickActions overlay ⊆ runtime spec keys，且 spec 全覆盖", () => {
    for (const key of Object.keys(quick)) {
      expect(
        sidebarQuickActions.some((a) => a.key === key),
        `未知 quick action key: ${key}`,
      ).toBe(true);
    }
    for (const action of sidebarQuickActions) {
      expect(quick[action.key], `quick action ${action.key} 缺 en label 覆盖`).toBeDefined();
    }
  });

  it("toolRenderers overlay ⊆ 契约 toolName，且已声明 title 的全覆盖", () => {
    const contractRenderers = pptClientData.toolRenderers ?? [];
    for (const toolName of Object.keys(trOverlay)) {
      const spec = contractRenderers.find((r) => r.toolName === toolName);
      expect(spec, `未知 toolRenderer: ${toolName}`).toBeTruthy();
      expect(spec?.title, `toolRenderer ${toolName} 未声明 title，overlay 不生效`).toBeTruthy();
    }
    for (const r of contractRenderers) {
      if (r.title) {
        expect(trOverlay[r.toolName], `toolRenderer ${r.toolName} 缺 en title 覆盖`).toBeDefined();
      }
    }
  });
});
