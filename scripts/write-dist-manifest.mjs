#!/usr/bin/env node
/**
 * 构建步收尾：把发布就绪 manifest 写进 dist/（发布形态即构建产物）。
 *
 * 为什么：npm publish/pack 都不应用 publishConfig.exports（pnpm 专属能力），
 * 而 src 形态的 exports（指向不随包分发的 src/*.ts）装上即解析失败。
 * 与其发布时改代码（反模式：发布的 manifest 在构建/测试时从未存在、产物
 * 不可复现），不如让 build 直接产出 dist/package.json——发布 = 校验 + 发布
 * dist 目录，release 管道零改动。
 *
 * 用法：在各应用 build 脚本末尾调用（cwd = 应用目录）。
 *   "build": "tsup && node ../../scripts/write-dist-manifest.mjs"
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const appDir = process.cwd();
const pkgFile = path.join(appDir, "package.json");
const distDir = path.join(appDir, "dist");
const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf-8"));

if (!fs.existsSync(path.join(distDir, "install.js"))) {
  console.error(`[dist-manifest] ${pkg.name}: dist/install.js 缺失——先跑 tsup 再收尾`);
  process.exit(1);
}

const pc = pkg.publishConfig ?? {};
if (!pc.exports) {
  console.error(`[dist-manifest] ${pkg.name}: publishConfig.exports 缺失（发布形态单一事实在源 package.json）`);
  process.exit(1);
}

// 发布就绪 manifest：exports 取 publishConfig 并把路径基准从包根改到 dist
// （dist/package.json 的包根 = dist 本身，"./dist/install.js" → "./install.js"）
const stripDist = (v) =>
  typeof v === "string" ? v.replace(/^\.\/dist\//, "./") : v;
const rewriteExports = (exports) => {
  const out = {};
  for (const [key, val] of Object.entries(exports)) {
    out[key] =
      typeof val === "string"
        ? stripDist(val)
        : Object.fromEntries(
            Object.entries(val).map(([k, v2]) => [k, stripDist(v2)])
          );
  }
  return out;
};

const distPkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  keywords: pkg.keywords,
  license: pkg.license,
  engines: pkg.engines,
  repository: pkg.repository,
  type: "module",
  exports: rewriteExports(pc.exports),
  dependencies: pkg.dependencies ?? {},
  peerDependencies: pkg.peerDependencies,
  publishConfig: { access: "public" },
};

for (const key of Object.keys(distPkg)) {
  if (distPkg[key] == null) delete distPkg[key];
}

fs.writeFileSync(path.join(distDir, "package.json"), JSON.stringify(distPkg, null, 2) + "\n");
console.log(`[dist-manifest] ${pkg.name}@${pkg.version} → dist/package.json（exports=dist 形态）`);
