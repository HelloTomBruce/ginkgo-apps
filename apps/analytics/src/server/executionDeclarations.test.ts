import { describe, expect, it } from "vitest";
import { ANALYTICS_TOOL_PERMISSIONS } from "./executionDeclarations";
import { analyticsManifest } from "../manifestMeta";

/**
 * toolPermissions 静态面守卫（default deny 不误伤，video/ppt 同口径）：
 * analytics 的工具装配面含**动态数据源工具族**（<sourceId>_*，随配置源集合
 * 变化，静态不可穷举——F3.2 缺口见 declaration 注释）与静态沙箱/跨源面。
 * 本测试锁定静态面：声明键必须是已知可装配名，声明值必须 ⊆ manifest.permissions。
 * 动态族与 cross_source_link（配置条件装配）的运行时保全由 dev-link 豁免 +
 * F3.2 宿主消费（TASK-136）承接。
 */
const KNOWN_STATIC_ASSEMBLABLE = new Set([
  // sandbox 原子族（readonly 档只装配其中只读子集）
  "read_file",
  "list_dir",
  "write_file",
  "edit_file",
  "run_command",
  "checkpoint",
  "request_build_permission", // readonly 档专属——刻意不声明（见声明表注释），此处仅标记已知名
  // 跨源联合映射（配置条件装配）
  "cross_source_link",
  // 技能取用（@ginkgolab/skills，getSkillsTools 无条件装配）
  "use_skill",
]);

describe("ANALYTICS_TOOL_PERMISSIONS 静态面守卫", () => {
  it("声明键 ⊆ 已知静态可装配名（防御拼写漂移/幽灵声明）", () => {
    for (const name of Object.keys(ANALYTICS_TOOL_PERMISSIONS)) {
      expect(
        KNOWN_STATIC_ASSEMBLABLE.has(name) || name.startsWith("analytics."),
        `toolPermissions.${name} 不是已知静态装配面工具名`,
      ).toBe(true);
    }
    // request_build_permission 刻意不声明（readonly 专属，同 ppt/video 口径）
    expect(ANALYTICS_TOOL_PERMISSIONS["request_build_permission"]).toBeUndefined();
  });

  it("声明值 ⊆ manifest.permissions（四声明成对纪律）且 ∈ 平台权限词表", () => {
    const declared = new Set(analyticsManifest.permissions ?? []);
    for (const [tool, permission] of Object.entries(ANALYTICS_TOOL_PERMISSIONS)) {
      expect(
        declared.has(permission),
        `toolPermissions.${tool} 所需权限 ${permission} 未在 manifest.permissions 申请`,
      ).toBe(true);
    }
  });
});
