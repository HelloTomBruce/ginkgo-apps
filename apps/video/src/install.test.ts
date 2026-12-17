import { describe, it, expect } from "vitest";
import { videoInstallPackage } from "./install";
import { videoAppPackage } from "./index";

/**
 * install/index 双通道等价性守卫（design 同款 + manifest 对齐扩展）：
 * dev 通道（src/index.ts，宿主内置注册）与 npm 安装通道（src/install.ts）
 * 必须声明同一份事实——manifest、client 纯数据、server 能力字段（含
 * toolPermissions 单一事实源的两通道引用）任何一处漂移即红。
 */
describe("video install/index 双通道等价性", () => {
  const install = videoInstallPackage;
  const dev = videoAppPackage;

  it("install.client 为纯数据（无组件 / 无函数引用，安装形态可 JSON 序列化）", () => {
    const assertPureData = (value: unknown, trail: string): void => {
      if (typeof value === "function") {
        throw new Error(`${trail} 是函数引用——安装形态 client 必须纯数据（可 JSON 序列化）`);
      }
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) assertPureData(child, `${trail}.${key}`);
      }
    };
    expect(() => assertPureData(install.client, "client")).not.toThrow();
    expect(install.client?.WorkspaceComponent).toBeUndefined();
  });

  it("manifest 对齐：install.manifest 除 package 外与 dev manifest 逐字相等", () => {
    const { package: _pkgField, ...installManifest } = install.manifest;
    const { package: _pkgDev, ...devManifest } = dev.manifest;
    expect(installManifest).toEqual(devManifest);
  });

  it("install manifest.package 门禁（client-entry 路由双字段门禁）", () => {
    expect(install.manifest.package).toBe("@ginkgolab/app-video");
  });

  it("client.hasWorkspace 两通道一致", () => {
    expect(install.client?.hasWorkspace).toEqual(dev.client?.hasWorkspace);
  });

  it("server 能力字段两通道一致（needsWorkspace / requiresDataTools / requiredCapabilities / toolPermissions）", () => {
    for (const key of [
      "needsWorkspace",
      "requiresDataTools",
      "requiredCapabilities",
      "toolPermissions",
    ] as const) {
      expect(install.server?.[key], `server.${key} 两通道不一致`).toEqual(dev.server?.[key]);
    }
  });

  it("dashboardToolbar 声明纪律：启用 pin/favorite（REST 特性位）必须实现 httpHandlers", () => {
    // 「声明者即宿主」：声明 dashboardToolbar（**无论是否带特性位**）即成为
    // 看板 REST 宿主解析候选——2026-12-17 实测 title-only 声明也曾抢占路由。
    // 启用 pin/favorite 而未实现 httpHandlers 必然 404/无路由面。
    const toolbar = install.client?.dashboardToolbar;
    const needsRest = Boolean(toolbar && (toolbar.pin || toolbar.favorite));
    if (needsRest) {
      expect(
        install.server?.httpHandlers,
        "声明 pin/favorite 即看板 REST 宿主——必须实现 httpHandlers",
      ).toBeDefined();
    }
  });

  it("dashboardToolbar 保持未声明（看板 REST 实现前不得声明——video 404 事故回归锁）", () => {
    // 实现看板 REST 后：本断言与 clientContract 注释一起解除，恢复声明。
    expect(install.client?.dashboardToolbar).toBeUndefined();
    expect(dev.client?.dashboardToolbar).toBeUndefined();
  });
});
