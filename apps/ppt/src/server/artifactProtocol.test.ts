// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  artifactIdOf,
  parseArtifactId,
  listArtifacts,
  refreshArtifact,
} from "./artifactProtocol";
import {
  registerSessionWorkspace,
  resolveSessionWorkspace,
  dropSessionWorkspace,
  resetSessionWorkspaces,
} from "./sessionWorkspaces";
import { PPT_ACTIONS as A, isPptAction } from "./actions";

const SPEC = {
  version: 1,
  deckId: "probe-deck",
  meta: { title: "探针演示", author: "Ginkgo" },
  theme: "light",
  pages: [{ layout: "title", title: "探针演示", subtitle: "产物协议", notes: "开场页" }],
};

let sandboxDir: string;
beforeEach(() => {
  sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), "ppt-artifact-"));
  fs.mkdirSync(path.join(sandboxDir, "decks"), { recursive: true });
  fs.writeFileSync(
    path.join(sandboxDir, "decks", "probe-deck.spec.json"),
    JSON.stringify(SPEC),
  );
  resetSessionWorkspaces();
});
afterEach(() => {
  fs.rmSync(sandboxDir, { recursive: true, force: true });
});

const ctx = (sessionId = "sess_probe") =>
  ({ appId: "ppt", sessionId, sandboxDir }) as Parameters<typeof listArtifacts>[0];

describe("sessionWorkspaces 注册表（P1）", () => {
  it("register/resolve/drop 生命周期", () => {
    registerSessionWorkspace("sess_x", "/tmp/a");
    expect(resolveSessionWorkspace("sess_x")).toBe("/tmp/a");
    dropSessionWorkspace("sess_x");
    expect(resolveSessionWorkspace("sess_x")).toBeNull();
  });
  it("非法入参不登记", () => {
    registerSessionWorkspace(undefined, "/tmp/a");
    registerSessionWorkspace("sess_y", "");
    expect(resolveSessionWorkspace("sess_y")).toBeNull();
  });
});

describe("artifactProtocol（P1 产物协议）", () => {
  it("artifactId 编解码往返；非法形态与路径穿越拒绝", () => {
    const id = artifactIdOf("sess_1", "probe-deck");
    expect(parseArtifactId(id)).toEqual({ sessionId: "sess_1", deckId: "probe-deck" });
    expect(parseArtifactId("no-colon")).toBeNull();
    expect(parseArtifactId(":deck")).toBeNull();
    expect(parseArtifactId("sess:..%2Fetc")).toBeNull();
    expect(parseArtifactId("sess:deck..x")).toBeNull();
  });

  it("listArtifacts：spec 真源投影（id 编码会话、name 取 meta.title）", async () => {
    const items = await listArtifacts(ctx());
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: "sess_probe:probe-deck",
      name: "探针演示",
      type: "deck",
    });
    expect(items[0].path).toContain("probe-deck.spec.json");
  });

  it("listArtifacts：无 spec 的孤立 html/pptx 不成资产", async () => {
    fs.writeFileSync(path.join(sandboxDir, "decks", "orphan.html"), "<html></html>");
    fs.writeFileSync(path.join(sandboxDir, "decks", "orphan.pptx"), "xx");
    const items = await listArtifacts(ctx());
    expect(items).toHaveLength(1); // 仍只有 probe-deck
  });

  it("refreshArtifact：compute-only 重算自包含 HTML（零落盘、payload 含页面标题）", async () => {
    registerSessionWorkspace("sess_probe", sandboxDir);
    const before = fs.readdirSync(path.join(sandboxDir, "decks")).sort();
    const verdict = await refreshArtifact({ artifactId: "sess_probe:probe-deck" });
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.payload).toContain("探针演示");
    expect(verdict.dataUpdatedAt).toBeGreaterThan(0);
    // compute-only：目录内容不变（不写 html/pptx）
    const after = fs.readdirSync(path.join(sandboxDir, "decks")).sort();
    expect(after).toEqual(before);
  });

  it("refreshArtifact：未注册会话 / deck 不存在 → not-found；非法 id → not-found", async () => {
    const unregistered = await refreshArtifact({ artifactId: "sess_unknown:probe-deck" });
    expect(unregistered).toMatchObject({ ok: false, reason: "not-found" });

    const missing = await refreshArtifact({ artifactId: "sess_probe:nope-deck" });
    expect(missing).toMatchObject({ ok: false, reason: "not-found" });

    const malformed = await refreshArtifact({ artifactId: "garbage" });
    expect(malformed).toMatchObject({ ok: false, reason: "not-found" });
  });

  it("spec 校验失败 → not-found（坏 spec 不成资产也不可刷新）", async () => {
    fs.writeFileSync(path.join(sandboxDir, "decks", "broken-deck.spec.json"), '{"pages":[]}');
    const verdict = await refreshArtifact({ artifactId: "sess_probe:broken-deck" });
    expect(verdict).toMatchObject({ ok: false, reason: "not-found" });
  });
});

describe("PPT_ACTIONS 常量表（P1）", () => {
  it("10 个动作全员登记且 isPptAction 收敛", () => {
    expect(Object.keys(A)).toHaveLength(11);
    expect(isPptAction(A.deckStatus)).toBe(true);
    expect(isPptAction("nope")).toBe(false);
  });
});
