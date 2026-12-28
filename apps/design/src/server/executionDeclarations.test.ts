import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import { createDesignTools } from "./tools";
import { DESIGN_TOOL_PERMISSIONS } from "./executionDeclarations";
import { designManifest } from "../manifestMeta";

/**
 * toolPermissions 防漂移守卫（default deny 不误伤，video/tools.test.ts 同口径）：
 * strict default-deny 的失效模式恰恰是「装配面新增工具 → 声明表过期 → 运行时
 * 被静默剥离（policy-missing）」——本测试在仓内单测层拦住这类回归。
 *
 * 刻意例外：request_build_permission（readonly 档专属）不声明——conformance
 * 以 full 档装配面交叉复核，声明它反而报「声明了装配不出来」（见声明表注释）。
 */
const READONLY_ONLY_TOOLS = new Set(["request_build_permission"]);

const workspaceDir = path.join(os.tmpdir(), "design-decl-guard");

describe("DESIGN_TOOL_PERMISSIONS 防漂移（default deny 不误伤）", () => {
  const full = createDesignTools(workspaceDir, false);
  const readonly = createDesignTools(workspaceDir, true);

  it("full 档装配面 ⊆ toolPermissions 声明", () => {
    for (const name of Object.keys(full)) {
      expect(
        DESIGN_TOOL_PERMISSIONS[name],
        `工具 ${name} 未登记 toolPermissions（会被 default deny 丢弃）`,
      ).toBeTruthy();
    }
  });

  it("readonly 档装配面 ⊆ toolPermissions 声明（readonly 专属工具除外）", () => {
    for (const name of Object.keys(readonly)) {
      if (READONLY_ONLY_TOOLS.has(name)) continue;
      expect(
        DESIGN_TOOL_PERMISSIONS[name],
        `工具 ${name} 未登记 toolPermissions（会被 default deny 丢弃）`,
      ).toBeTruthy();
    }
  });

  it("声明值 ⊆ manifest.permissions（四声明成对纪律）", () => {
    const declared = new Set(designManifest.permissions ?? []);
    for (const [tool, permission] of Object.entries(DESIGN_TOOL_PERMISSIONS)) {
      expect(
        declared.has(permission),
        `toolPermissions.${tool} 所需权限 ${permission} 未在 manifest.permissions 申请`,
      ).toBe(true);
    }
  });
});
