// @vitest-environment node
// 渲染失败归因层（T5）：分类映射表逐类验证 + 优先级 + 信号透传 + 文件提取。
import { describe, it, expect } from "vitest";
import { classifyRenderFailure, extractAffectedFiles } from "./renderFailureAtlas";

describe("classifyRenderFailure（归因分类映射表）", () => {
  it("引擎类：hyperframes not found / 启动失败 → engine（优先于素材类的 ENOENT）", () => {
    const a = classifyRenderFailure("渲染进程启动失败：ENOENT: hyperframes not found");
    expect(a?.category).toBe("engine");
    expect(a?.label).toBe("渲染引擎不可用");
    // 优先级实证：素材类的 ENOENT 不抢引擎类的归因
    expect(a?.advice).toContain("hyperframes 依赖安装");
  });

  it("脚本类：SyntaxError / is not defined → script", () => {
    expect(classifyRenderFailure("TypeError: gsap is not defined")?.category).toBe("script");
    expect(classifyRenderFailure("SyntaxError: Unexpected token in scene.js")?.category).toBe("script");
  });

  it("字体类：font/字体 → font", () => {
    expect(classifyRenderFailure("font family 'EB Garamond' not available")?.category).toBe("font");
    expect(classifyRenderFailure("中文字体渲染失败")?.category).toBe("font");
  });

  it("素材类：ENOENT + 文件扩展名 → asset-missing 且提取涉及文件", () => {
    const a = classifyRenderFailure("ENOENT: no such file or directory, open 'assets/img/cover.png'");
    expect(a?.category).toBe("asset-missing");
    expect(a?.affectedFiles).toContain("assets/img/cover.png");
  });

  it("外网类：net::ERR / CDN → network", () => {
    expect(
      classifyRenderFailure("net::ERR_INTERNET_DISCONNECTED at https://cdn.example.com/gsap.js")?.category,
    ).toBe("network");
  });

  it("超时类 → timeout；内存类 → memory", () => {
    expect(classifyRenderFailure("render timed out after 120s")?.category).toBe("timeout");
    expect(classifyRenderFailure("FATAL: out of memory — heap exhausted")?.category).toBe("memory");
  });
});

describe("透传纪律（不吞不编）", () => {
  it("信号终止/会话释放 → null（取消不是真实失败，不进归因）", () => {
    expect(classifyRenderFailure("render 被信号 SIGKILL 终止")).toBeNull();
    expect(classifyRenderFailure("会话结束，渲染已终止")).toBeNull();
  });

  it("未知错误（无任何类别命中）→ null（调用方原文透传）", () => {
    expect(classifyRenderFailure("某种前所未见的神秘失败")).toBeNull();
    expect(classifyRenderFailure("")).toBeNull();
  });
});

describe("extractAffectedFiles（线索提取）", () => {
  it("提取 ≤5 条去重文件路径", () => {
    const files = extractAffectedFiles(
      "failed at scenes/intro.html then scenes/intro.html and assets/a.png assets/b.png assets/c.png assets/d.png assets/e.png assets/f.png",
    );
    expect(files).toHaveLength(5);
    expect(files[0]).toBe("scenes/intro.html");
    expect(files.filter((f) => f === "scenes/intro.html")).toHaveLength(1);
  });

  it("无文件线索 → 空数组", () => {
    expect(extractAffectedFiles("完全没有路径信息的错误")).toEqual([]);
  });
});
