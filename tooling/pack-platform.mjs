#!/usr/bin/env node
/**
 * 从 Ginkgo 平台仓库 vendor 平台包 tarball（过渡态工具）。
 *
 * 背景：平台包的 publishConfig 不含 exports 改写——exports/依赖的发布形态
 * 改写发生在平台 `publish-packages.mjs`（CI 发布那一刻），因此裸 `npm pack`
 * 产出的是开发态 tarball（exports 指向未随包分发的 src/*.ts，依赖含
 * workspace:*）。本脚本复刻发布改写规则：
 *   1. npm pack 平台包；
 *   2. exports: src/*.ts → dist/*.js（补 types: dist/*.d.ts）；
 *   3. dependencies: 剥离 @ginkgolab/* 的 workspace:* 条目（由本仓 pnpm
 *      overrides 统一供给 vendored tarball）；
 *   4. 重打包到 tooling/。
 *
 * 平台正式发布新版后：npm view 确认版本 → 删除本脚本与 tooling/*.tgz →
 * apps/* 依赖改回 registry 版本范围。
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import fssync from "node:fs";
import path from "node:path";

const PLATFORM_REPO = process.argv[2] ?? "/Users/zhangbei/code/ginkgo";
const OUT_DIR = path.resolve(import.meta.dirname.replace(/tooling$/, ""), "tooling");

const PACKAGES = [
  "ginkgo-app-sdk",
  "ginkgo-models",
  "ginkgo-components",
  "ginkgo-harness-core",
  "ginkgo-sandbox",
  "ginkgo-app-build",
];

const fail = (msg) => { console.error(`[pack-platform] ${msg}`); process.exit(1); };

async function main() {
  if (!fssync.existsSync(path.join(PLATFORM_REPO, "package.json"))) {
    fail(`平台仓库不存在: ${PLATFORM_REPO}`);
  }
  await fs.mkdir(OUT_DIR, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pack-platform-"));

  for (const name of PACKAGES) {
    const pkgDir = path.join(PLATFORM_REPO, "packages", name);
    const packOut = execFileSync("npm", ["pack", "--pack-destination", tmp], {
      cwd: pkgDir, encoding: "utf8",
    }).trim().split("\n").pop();
    const srcTgz = path.isAbsolute(packOut) ? packOut : path.join(tmp, packOut);

    // 解包 → 改写 → 重打包（保持 tooling 内文件名与 npm 命名一致）
    const extractDir = path.join(tmp, name);
    await fs.mkdir(extractDir, { recursive: true });
    execFileSync("tar", ["-xzf", srcTgz, "-C", extractDir]);
    const pkgRoot = path.join(extractDir, "package");
    const manifestPath = path.join(pkgRoot, "package.json");
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));

    if (manifest.exports && typeof manifest.exports === "object") {
      for (const [key, target] of Object.entries(manifest.exports)) {
        const entry = typeof target === "string" ? { import: target } : { ...target };
        const rewritten = {};
        for (const [cond, file] of Object.entries(entry)) {
          if (cond === "types") { rewritten.types = file.replace(/^\.\/src\//, "./dist/").replace(/\.tsx?$/, ".d.ts"); continue; }
          if (cond === "import" || cond === "default" || cond === "require") {
            rewritten[cond] = file.replace(/^\.\/src\//, "./dist/").replace(/\.tsx?$/, ".js");
            continue;
          }
          rewritten[cond] = file;
        }
        if (!rewritten.types) rewritten.types = rewritten.import.replace(/\.js$/, ".d.ts");
        manifest.exports[key] = rewritten;
      }
    }
    if (manifest.main) manifest.main = manifest.main.replace(/^\.\/src\//, "./dist/").replace(/\.ts$/, ".js");
    if (manifest.dependencies) {
      for (const [dep, version] of Object.entries(manifest.dependencies)) {
        // workspace:* → "*"（保留依赖条目让包管理器为其安装实例；实际解析由
        // 本仓 pnpm-workspace overrides 统一指向 vendored tarball）
        if (dep.startsWith("@ginkgolab/") && version === "workspace:*") {
          manifest.dependencies[dep] = "*";
        }
      }
    }
    await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    const outName = manifest.name.replace(/^@/, "").replace("/", "-") + `-${manifest.version}.tgz`;
    const outPath = path.join(OUT_DIR, outName);
    execFileSync("tar", ["-czf", outPath, "-C", extractDir, "package"]);
    console.log(`✅ ${name} → tooling/${outName}（exports 改写 ${Object.keys(manifest.exports ?? {}).length} 个出口）`);
  }
  await fs.rm(tmp, { recursive: true, force: true });
}

import os from "node:os";
main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
