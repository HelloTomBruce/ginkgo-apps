import { describe, it, expect } from "vitest";
import { videoAppPackage } from "./index";
import { videoClientData } from "./clientContract";
import { sidebarQuickActions, toolRenderers } from "./clientRuntime";

describe("app-video 客户端工作台契约", () => {
  it("hasWorkspace 随纯数据契约暴露（dev 源码通道不丢工作台入口）", () => {
    expect(videoClientData.hasWorkspace).toBe(true);
    expect(videoAppPackage.client.hasWorkspace).toBe(true);
  });

  it("dev index 定义自带 WorkspaceComponent 与 uiSpecLibrary", () => {
    expect(videoAppPackage.client.WorkspaceComponent).toBeTruthy();
    expect(videoAppPackage.client.uiSpecLibrary).toBeTruthy();
  });

  it("en overlay keys 与 runtime spec keys 一致（localizeClient 按 key 静默匹配，防漂移）", () => {
    const overlay = videoClientData.messages?.["en-US"];
    const quick = overlay?.sidebarQuickActions ?? {};
    const trOverlay = overlay?.toolRenderers ?? {};

    // 正向：overlay 每个键都必须命中 spec（拼错 → 宿主静默忽略）
    for (const key of Object.keys(quick)) {
      expect(
        sidebarQuickActions.some((a) => a.key === key),
        `未知 quick action key: ${key}`,
      ).toBe(true);
    }
    for (const toolName of Object.keys(trOverlay)) {
      const spec = toolRenderers.find((r) => r.toolName === toolName);
      expect(spec, `未知 toolRenderer: ${toolName}`).toBeTruthy();
      // localizeClient 仅覆盖已声明 title 的 spec（!== undefined 守卫）
      expect(spec?.title, `toolRenderer ${toolName} 未声明 title，overlay 不生效`).toBeTruthy();
    }

    // 反向：声明了 label/title 的 spec 都应有 en 覆盖（防新增遗漏）
    for (const action of sidebarQuickActions) {
      expect(quick[action.key], `quick action ${action.key} 缺 en label 覆盖`).toBeDefined();
    }
    for (const r of toolRenderers) {
      if (r.title) {
        expect(trOverlay[r.toolName], `toolRenderer ${r.toolName} 缺 en title 覆盖`).toBeDefined();
      }
    }
  });
});
