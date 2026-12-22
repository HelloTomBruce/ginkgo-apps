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

  it("看板工具条契约已随 v2 归账移除（宿主零看板语义，video 404 事故形态不再可能复发）", () => {
    // v0.5 契约：dashboardToolbar 字段不复存在。video 从未声明、也无看板 REST；
    // 「声明者即宿主」解析随字段一并移除，无回潮面。
    expect("dashboardToolbar" in (install.client ?? {})).toBe(false);
    expect("dashboardToolbar" in (dev.client ?? {})).toBe(false);
  });
});
