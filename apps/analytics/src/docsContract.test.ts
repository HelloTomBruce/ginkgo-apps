import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  MANIFEST_CONTRACT_BEGIN,
  MANIFEST_CONTRACT_END,
  buildManifestContractSection,
  applyManifestContractSection,
} from "./docsContract";

const readme = readFileSync(path.join(import.meta.dirname, "..", "README.md"), "utf-8");

function contractBlock(): string {
  const begin = readme.indexOf(MANIFEST_CONTRACT_BEGIN);
  const end = readme.indexOf(MANIFEST_CONTRACT_END);
  expect(begin, "README 缺少 BEGIN 标记").toBeGreaterThanOrEqual(0);
  expect(end, "README 缺少 END 标记").toBeGreaterThan(begin);
  return readme
    .slice(begin + MANIFEST_CONTRACT_BEGIN.length, end)
    .replace(/^\n/, "")
    .replace(/\n$/, "");
}

describe("docsContract manifest 契约单一事实源", () => {
  it("README 契约区块与 manifestMeta 派生内容逐字一致（防漂移门禁）", () => {
    expect(contractBlock()).toBe(buildManifestContractSection());
  });

  it("apply 重写幂等：生成后再次应用内容不变", () => {
    const once = applyManifestContractSection(readme);
    expect(applyManifestContractSection(once)).toBe(once);
  });

  it("缺失标记对时 apply 明确报错（不静默改写全文）", () => {
    expect(() => applyManifestContractSection("没有标记的文档")).toThrow("缺少 manifest-contract 标记对");
  });
});
