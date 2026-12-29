import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AppServerContext } from "@ginkgolab/app-sdk";
import { getVideoTools, safeProjectDir } from "./tools";

async function makeCtx(mode: AppServerContext["mode"]): Promise<AppServerContext> {
  const sandboxDir = await fs.mkdtemp(path.join(os.tmpdir(), "app-video-tools-"));
  return {
    appId: "video",
    sessionId: "tools-test",
    mode,
    messages: [],
    userQuery: "",
    workspace: { appId: "video", sandboxDir },
  };
}

describe("getVideoTools 权限档装配（plan 档写工具不注册）", () => {
  it("plan 档：沙箱只读子集 + 只读 CLI 工具，无写面工具", async () => {
    const tools = await getVideoTools(await makeCtx("plan"));
    expect(Object.keys(tools)).toEqual(
      expect.arrayContaining([
        "read_file",
        "list_dir",
        "request_build_permission",
        "video_check",
        "video_timeline",
      ]),
    );
    expect(tools.write_file).toBeUndefined();
    expect(tools.edit_file).toBeUndefined();
    expect(tools.run_command).toBeUndefined();
    expect(tools.video_snapshot).toBeUndefined();
    expect(tools.video_render).toBeUndefined();
    expect(tools.video_preview_link).toBeUndefined();
  });

  it("build 档：全部装配，owned 写面工具带 mutating 标记", async () => {
    const tools = await getVideoTools(await makeCtx("build"));
    expect(tools.video_snapshot).toBeDefined();
    expect(tools.video_render).toBeDefined();
    expect(tools.video_preview_link).toBeDefined();
    expect((tools.video_snapshot as { mutating?: boolean }).mutating).toBe(true);
    expect((tools.video_render as { mutating?: boolean }).mutating).toBe(true);
    expect((tools.video_preview_link as { mutating?: boolean }).mutating).toBe(true);
    // 只读 CLI 工具不标 mutating（plan/build 均可用）
    expect((tools.video_check as { mutating?: boolean }).mutating).toBeUndefined();
    // 沙箱自带工具的标记保持不变（写文件 = mutating）
    expect((tools.write_file as { mutating?: boolean }).mutating).toBe(true);
    expect((tools.read_file as { mutating?: boolean }).mutating).toBe(false);
  });

  it("toolPermissions 覆盖全部可能装配的工具（default deny 不误伤）", async () => {
    const { videoInstallPackage } = await import("../install");
    const mapping = videoInstallPackage.server.toolPermissions ?? {};
    // 刻意例外（与 ginkgo app verify 同口径）：conformance 以 **full 档装配面**
    // 为基准做「声明 ⊆ 装配」交叉复核——readonly 档专属的 request_build_permission
    // 在 full 档不装配，声明它反而报「声明了装配不出来」。strict 下该工具在
    // plan 档会被剥离（default deny 误伤接受）：plan 档提权走宿主模式切换 UI
    // （平台主路径），不依赖模型侧工具。
    const READONLY_ONLY_TOOLS = new Set(["request_build_permission"]);
    for (const mode of ["plan", "build"] as const) {
      const tools = await getVideoTools(await makeCtx(mode));
      for (const name of Object.keys(tools)) {
        if (READONLY_ONLY_TOOLS.has(name)) continue;
        expect(mapping[name], `工具 ${name} 未登记 toolPermissions（会被 default deny 丢弃）`).toBeTruthy();
      }
    }
  });
});

describe("safeProjectDir 显式工程路径守卫", () => {
  it("显式 project 指向不存在的目录 → 结构化错误（cwd 缺失不再裸奔成 spawn ENOENT）", async () => {
    const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "app-video-safeproj-"));
    try {
      expect(() => safeProjectDir(sandbox, "kb-mcp-intro")).toThrow(/工程目录不存在/);
    } finally {
      await fs.rm(sandbox, { recursive: true, force: true });
    }
  });

  it("已存在的目录放行且不做特征校验（作者中途的裸工程可显式定位）", async () => {
    const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "app-video-safeproj-"));
    try {
      const draft = path.join(sandbox, "draft");
      await fs.mkdir(draft);
      await fs.writeFile(path.join(draft, "index.html"), "<html></html>");
      expect(safeProjectDir(sandbox, "draft")).toBe(draft);
    } finally {
      await fs.rm(sandbox, { recursive: true, force: true });
    }
  });

  it("越界拒绝与缺省回落语义不变", async () => {
    const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), "app-video-safeproj-"));
    try {
      expect(() => safeProjectDir(sandbox, "../outside")).toThrow(/越出沙箱/);
      expect(safeProjectDir(sandbox)).toBe(sandbox);
    } finally {
      await fs.rm(sandbox, { recursive: true, force: true });
    }
  });
});
