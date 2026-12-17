#!/usr/bin/env node
/**
 * gen-docs：重写 README 的 manifest 契约区块（BEGIN/END 标记之间）。
 * 内容唯一来源 = src/manifestMeta.ts；防漂移门禁 = src/docsContract.test.ts。
 *
 * 运行：pnpm gen:docs
 * （node 22.12+ --experimental-strip-types；engines 已约束）
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  applyManifestContractSection,
  MANIFEST_CONTRACT_BEGIN,
  MANIFEST_CONTRACT_END,
  buildManifestContractSection,
} from "../src/docsContract.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const readmePath = path.join(here, "..", "README.md");

const before = readFileSync(readmePath, "utf-8");
if (!before.includes(MANIFEST_CONTRACT_BEGIN) || !before.includes(MANIFEST_CONTRACT_END)) {
  console.error(
    `README 缺少标记对：\n  ${MANIFEST_CONTRACT_BEGIN}\n  ${MANIFEST_CONTRACT_END}\n请先在 README 中手工补上标记对再运行本脚本。`,
  );
  process.exit(1);
}

const after = applyManifestContractSection(before);
if (after === before) {
  console.log("README manifest 契约区块已与常量同步，无需更新。");
} else {
  writeFileSync(readmePath, after, "utf-8");
  console.log("README manifest 契约区块已重写（源自 manifestMeta 常量）。");
}
console.log(`当前区块内容预览首行：${buildManifestContractSection().split("\n")[0]}`);
