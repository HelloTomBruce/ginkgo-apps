#!/usr/bin/env node
/**
 * 构建步收尾：产出发布就绪暂存目录 publish/（发布形态即构建产物）。
 *
 * 结构契约（宿主安装器期望）：tarball 解开后 = package.json + dist/ 子目录
 * （宿主从 plugins/<pkg>/dist/install.js 装载、manifest.clientEntry 指
 * dist/client-runtime.global.js）。所以 publish/ = package.json（exports
 * → ./dist/…）+ dist/（tsup 产物原样拷入），npm publish 从 publish/ 出。
 *
 * 为什么不直接 publish dist/：包根=dist 内容时装上没有 dist/ 子目录，宿主
 * 解析必失败（0.4.4 首发实测）。npm publish/pack 也不应用 publishConfig
 * （pnpm 专属）——所以 manifest 在此显式生成，release 管道零改动。
 *
 * 用法：各应用 build 脚本末尾调用（cwd = 应用目录）：
 *   "build": "tsup && node ../../scripts/write-dist-manifest.mjs"
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const appDir = process.cwd();
const pkgFile = path.join(appDir, "package.json");
const distDir = path.join(appDir, "dist");
const publishDir = path.join(appDir, "publish");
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

// 发布就绪 manifest：exports 保留 ./dist/… 形态（包根含 dist/ 子目录），
// 裁掉私有字段；dependencies 为 registry 区间（0.4.1 起）。
const distPkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  keywords: pkg.keywords,
  license: pkg.license,
  engines: pkg.engines,
  repository: pkg.repository,
  type: "module",
  exports: pc.exports,
  dependencies: pkg.dependencies ?? {},
  peerDependencies: pkg.peerDependencies,
  publishConfig: { access: "public" },
};
for (const key of Object.keys(distPkg)) {
  if (distPkg[key] == null) delete distPkg[key];
}

// publish/ 暂存：dist/ 原样拷入（每次重建，不累积）
fs.rmSync(publishDir, { recursive: true, force: true });
fs.mkdirSync(path.join(publishDir, "dist"), { recursive: true });
fs.cpSync(distDir, path.join(publishDir, "dist"), { recursive: true });
fs.writeFileSync(path.join(publishDir, "package.json"), JSON.stringify(distPkg, null, 2) + "\n");
console.log(`[dist-manifest] ${pkg.name}@${pkg.version} → publish/（package.json + dist/，发布形态就绪）`);
