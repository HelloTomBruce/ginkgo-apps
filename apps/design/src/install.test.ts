import { describe, it, expect } from "vitest";
import { designInstallPackage } from "./install";
import { designAppPackage } from "./index";

/**
 * 安装形态客户端契约的**安全回归**（与 general 同款）：全局设计系统/画板
 * 覆盖审批必须以可序列化形态随定义交付，否则安装形态静默失去 HITL。
 */
describe("design install 定义", () => {
  it("client 为纯数据（无组件 / 无函数引用）", () => {
    const client = designInstallPackage.client as unknown as Record<string, unknown>;
    expect(client.WorkspaceComponent).toBeUndefined();
    expect(client.resolvePresetQueries).toBeUndefined();
  });

  it("设计系统全局文件写入审批随安装定义交付，且条件可序列化", () => {
    const rules = designInstallPackage.client.approvalRules ?? [];
    const rule = rules.find((item) => item.toolName === "write_file");
    expect(rule, "write_file 审批规则缺失").toBeDefined();
    expect(rule?.condition).toBeUndefined();
    expect(rule?.argsMatch).toEqual(
      expect.objectContaining({ field: "path", pattern: "design-system\\.json|canvas\\.json" }),
    );
  });

  it("manifest 对齐：install.manifest 除 package 外与 dev manifest 逐字相等", () => {
    const { package: _pkgField, ...installManifest } = designInstallPackage.manifest;
    const { package: _pkgDev, ...devManifest } = designAppPackage.manifest;
    expect(installManifest).toEqual(devManifest);
  });

  it("install manifest.package 门禁（client-entry 路由双字段门禁——0.4.5 缺失即 404 事故回归锁）", () => {
    expect(designInstallPackage.manifest.package).toBe("@ginkgolab/app-design");
  });

  it("server 能力字段两通道一致（needsWorkspace / requiresDataTools / requiredCapabilities）", () => {
    for (const key of ["needsWorkspace", "requiresDataTools", "requiredCapabilities"] as const) {
      expect(designInstallPackage.server?.[key], `server.${key} 两通道不一致`).toEqual(
        designAppPackage.server?.[key],
      );
    }
  });

  it("dashboardToolbar 声明纪律：启用 pin/favorite（REST 特性位）必须实现 httpHandlers", () => {
    // 「声明者即宿主」：声明 dashboardToolbar（**无论是否带特性位**）即成为
    // 看板 REST 宿主解析候选——2026-12-17 实测 title-only 声明也曾抢占路由。
    // 启用 pin/favorite 而未实现 httpHandlers 必然 404/无路由面。
    const toolbar = designInstallPackage.client?.dashboardToolbar;
    const needsRest = Boolean(toolbar && (toolbar.pin || toolbar.favorite));
    if (needsRest) {
      expect(
        designInstallPackage.server?.httpHandlers,
        "声明 pin/favorite 即看板 REST 宿主——必须实现 httpHandlers",
      ).toBeDefined();
    }
  });
});
