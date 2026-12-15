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
  "ginkgo-chart-spec",
  "ginkgo-components",
  "ginkgo-harness-core",
  "ginkgo-sandbox",
  "ginkgo-llm",
  "ginkgo-datasources",
  "ginkgo-app-build",
];

const fail = (msg) => { console.error(`[pack-platform] ${msg}`); process.exit(1); };

function walkFiles(dir) {
  const out = [];
  if (!fssync.existsSync(dir)) return out;
  for (const entry of fssync.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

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
      // dist 实际文件清单：tsup 把子目录入口扁平化（src/context/index.ts →
      // dist/context.js），naive 路径映射会产出不存在的文件——以探测为准
      const distFiles = new Set(
        walkFiles(path.join(pkgRoot, "dist"))
          .map((f) => path.relative(path.join(pkgRoot, "dist"), f).replace(/\\/g, "/"))
      );
      const mapSourceFile = (file, ext) => {
        // 平台包 exports 目标固定带 src/ 前缀（如 ./src/ui/button.tsx）；
        // tsup 产物扁平化子目录入口（src/context/index.ts → dist/context.js），
        // 因此映射以 dist 实际文件探测为准，多候选按优先级命中
        const rel = file.replace(/^\.\//, "").replace(/\.tsx?$/, "").replace(/^src\//, "");
        const stem = path.basename(rel);
        const dirName = path.basename(path.dirname(rel));
        const candidates = [];
        if (stem === "index") {
          // 子目录入口优先（src/context/index.ts → dist/context.js）；
          // 根入口（src/index.ts → dist/index.js）兜底
          if (dirName && dirName !== "." && dirName !== "src") candidates.push(`dist/${dirName}${ext}`);
          candidates.push(`dist/${stem}${ext}`);
        } else {
          if (dirName && dirName !== ".") candidates.push(`dist/${dirName}/${stem}${ext}`);
          candidates.push(`dist/${stem}${ext}`);
          candidates.push(`dist/${rel}${ext}`);
          // dist 条目名约定为 kebab-case（tsup entry key），dev 源文件名可为
          // 驼峰（dashboardCapture.ts → dist/dashboard-capture.js）——兜底候选
          const kebab = stem.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
          if (kebab !== stem) candidates.push(`dist/${kebab}${ext}`);
        }
        for (const candidate of candidates) {
          if (distFiles.has(candidate.replace(/^dist\//, ""))) return `./${candidate}`;
        }
        return `./${candidates[candidates.length - 1]}`;
      };
      for (const [key, target] of Object.entries(manifest.exports)) {
        // 只改写 src 形态出口（platform dev exports）；已是产物形态的出口
        // （如 app-build 的 .mjs 直出）保持原样——对空 dist 包套用映射会
        // 产出损坏路径（实测 app-build/presets → dist/presets.mjs.js）
        const targetFile = typeof target === "string" ? target : ((target.import ?? target.default ?? "") + "");
        if (!targetFile.startsWith("./src/")) { manifest.exports[key] = target; continue; }
        const entry = typeof target === "string" ? { import: target } : { ...target };
        const rewritten = {};
        for (const [cond, file] of Object.entries(entry)) {
          if (cond === "types") { rewritten.types = mapSourceFile(file, ".d.ts"); continue; }
          if (cond === "import" || cond === "default" || cond === "require") {
            rewritten[cond] = mapSourceFile(file, ".js");
            continue;
          }
          rewritten[cond] = file;
        }
        if (!rewritten.types) rewritten.types = rewritten.import.replace(/\.js$/, ".d.ts");
        manifest.exports[key] = rewritten;
      }
      // 平台内部存在跨包深路径导入（如 llm → harness-core 子出口）：
      // 追加通配出口，避免过渡态封堵
      manifest.exports["./dist/*"] = "./dist/*";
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
    // COPYFILE_DISABLE：macOS bsdtar 会把 AppleDouble（._*）元数据文件打进
// tarball 污染插件树（node 解析无碍，但 tarball 清洁度/安装器校验都受影响）
execFileSync("tar", ["-czf", outPath, "--no-xattrs", "-C", extractDir, "package"], {
  env: { ...process.env, COPYFILE_DISABLE: "1" },
});
    console.log(`✅ ${name} → tooling/${outName}（exports 改写 ${Object.keys(manifest.exports ?? {}).length} 个出口）`);
  }
  await fs.rm(tmp, { recursive: true, force: true });
}

import os from "node:os";
main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
