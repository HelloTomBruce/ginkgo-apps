import { describe, it, expect } from "vitest";
import { analyticsInstallPackage } from "./install";
import { analyticsAppPackage } from "./index";

/**
 * install/index 双通道等价性守卫（design 同款 + manifest 对齐扩展）：
 * dev 通道（src/index.ts，宿主内置注册）与 npm 安装通道（src/install.ts）
 * 必须声明同一份事实——manifest、client 纯数据、server 能力字段三面任何
 * 一处漂移即红（历史事故：analytics clientEntry/requiredCapabilities 两
 * 通道不一致，构建期守卫与本测试双锁）。
 */
describe("analytics install/index 双通道等价性", () => {
  const install = analyticsInstallPackage;
  const dev = analyticsAppPackage;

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
    expect(install.manifest.package).toBe("@ginkgolab/app-analytics");
  });

  it("client.hasWorkspace 两通道一致", () => {
    expect(install.client?.hasWorkspace).toEqual(dev.client?.hasWorkspace);
  });

  it("server 能力字段两通道一致（needsWorkspace / requiresDataTools / requiredCapabilities）", () => {
    for (const key of ["needsWorkspace", "requiresDataTools", "requiredCapabilities"] as const) {
      expect(install.server?.[key], `server.${key} 两通道不一致`).toEqual(dev.server?.[key]);
    }
  });
});
