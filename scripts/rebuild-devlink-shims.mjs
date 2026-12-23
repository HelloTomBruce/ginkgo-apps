#!/usr/bin/env node
/**
 * rebuild-devlink-shims.mjs —— 重建 dev-link 基座包 shim（防 pnpm install 覆盖）。
 *
 * 背景：本仓（ginkgo-apps）dev-link 形态下，node_modules/@ginkgolab/* 的基座包
 * （app-sdk / datasources / sandbox / components / harness-core / llm / models /
 * diagram / app-build）被链接到基座仓（../ginkgo/packages/ginkgo-*，0.5.0）。
 * 任何 `pnpm install` 都会用 registry 0.4.3 副本覆盖这些链接——其中 datasources
 * 与 sandbox 的基座 package.json exports 指向 **src（TS 源码）**，Node 无法直接
 * 加载，dev-link 启动即报
 * "Cannot find module '.../src/config' imported from .../src/index.ts"。
 *
 * 本脚本重建其中**运行时外置**的五个包为 shim：
 *   datasources / sandbox / app-sdk / harness-core / models
 * （components 等被 tsup 内联进应用产物，不经 Node 解析，无需 shim。）
 *
 * shim 结构：package.json（exports src→dist 映射 + 缺失目标回落扁平名）+
 * dist 实体拷贝（含 .d.ts 供 typecheck；排除 *.test.*）。dist 实体化是关键——
 * symlink 会保留基座 realpath，dist 内部的裸 @ginkgolab/* 导入仍沿真实路径
 * 解析回基座 src；实体拷贝后沿本仓 node_modules 上行命中兄弟 shim。
 * 传递闭包：datasources→app-sdk、sandbox→harness-core→models（经
 * node_modules 上行命中兄弟 shim，无需私有链接）。
 *
 * 用法：node scripts/rebuild-devlink-shims.mjs
 * 环境变量：GINKGO_BASE_REPO（默认 <repo>/../ginkgo）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const baseRepo = path.resolve(repoRoot, process.env.GINKGO_BASE_REPO ?? "../ginkgo");
const nm = path.join(repoRoot, "node_modules", "@ginkgolab");

const SHIMS = [
  ["datasources", "ginkgo-datasources"],
  ["sandbox", "ginkgo-sandbox"],
  ["app-sdk", "ginkgo-app-sdk"],
  ["harness-core", "ginkgo-harness-core"],
  ["models", "ginkgo-models"],
];

if (!fs.existsSync(path.join(baseRepo, "packages"))) {
  console.error(`[shims] 基座仓不存在: ${baseRepo}（可用 GINKGO_BASE_REPO 指定）`);
  process.exit(1);
}

/** src→dist 路径转换 + 存在性回落（基座 dist 扁平化遗留：exports 声明的
 * 子目录路径可能已扁平化——如 ./sqlGuard 实际在 dist/sqlGuard.js——按 basename
 * 回落到 dist 根；仍缺失则保留转换值，宁可运行时明确报错不静默换语义） */
function convTarget(basePkgDir, v) {
  if (typeof v === "string" && v.endsWith(".ts")) {
    const cand = v.replace("/src/", "/dist/").replace("./src/", "./dist/").replace(".ts", ".js");
    if (fs.existsSync(path.join(basePkgDir, cand.replace(/^\.\//, "")))) return cand;
    const flat = `./dist/${path.basename(v, ".ts")}.js`;
    if (fs.existsSync(path.join(basePkgDir, flat.replace(/^\.\//, "")))) return flat;
    return cand;
  }
  return v;
}
function conv(basePkgDir, v) {
  if (typeof v === "string") return v.endsWith(".ts") ? convTarget(basePkgDir, v) : v;
  if (Array.isArray(v)) return v.map((x) => conv(basePkgDir, x));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, conv(basePkgDir, x)]));
  }
  return v;
}

let ok = 0;
const pathToFileURL = (await import("node:url")).pathToFileURL;
for (const [name, baseName] of SHIMS) {
  const basePkgDir = path.join(baseRepo, "packages", baseName);
  const srcPkg = JSON.parse(fs.readFileSync(path.join(basePkgDir, "package.json"), "utf-8"));
  const shim = path.join(nm, name);

  // 现状检查：已是 shim（含 dist 实体）则跳过，避免重复拷贝
  const shimPkg = path.join(shim, "package.json");
  const shimDist = path.join(shim, "dist");
  if (fs.existsSync(shimDist) && !fs.lstatSync(shimDist).isSymbolicLink()) {
    console.log(`[shims] ${name}: 已存在（跳过）`);
    ok += 1;
    continue;
  }
  fs.rmSync(shim, { recursive: true, force: true });
  fs.mkdirSync(shim, { recursive: true });

  const out = {
    name: srcPkg.name,
    version: srcPkg.version ?? "0.5.0",
    type: "module",
    main: conv(basePkgDir, srcPkg.main ?? "./src/index.ts"),
    exports: conv(basePkgDir, srcPkg.exports),
  };
  fs.writeFileSync(path.join(shim, "package.json"), JSON.stringify(out, null, 2));
  fs.cpSync(path.join(basePkgDir, "dist"), shimDist, {
    recursive: true,
    filter: (src) => !src.endsWith(".test.ts") && !src.endsWith(".test.js"),
  });

  // 完整性自检：exports 子路径目标缺失仅告警（基座 exports 存在声明早于 dist
  // 扁平化的遗留，运行时不经这些子路径）；真正的门 = 根入口 smoke import
  const missing = [];
  (function check(v) {
    if (typeof v === "string" && v.endsWith(".js")) {
      if (!fs.existsSync(path.join(shim, v.replace(/^\.\//, "")))) missing.push(v);
    } else if (Array.isArray(v)) v.forEach(check);
    else if (v && typeof v === "object") Object.values(v).forEach(check);
  })(out.exports);
  if (missing.length > 0) {
    console.warn(`[shims] ${name}: exports 子路径目标缺失（基座遗留，不阻断）: ${missing.join(", ")}`);
  }
  try {
    await import(pathToFileURL(path.join(shimDist, "index.js")).href);
  } catch (err) {
    console.error(`[shims] ${name}: 根入口 smoke import 失败——${err.message}`);
    process.exitCode = 1;
    continue;
  }
  console.log(`[shims] ${name}: 重建完成（${srcPkg.version}）`);
  ok += 1;
}

console.log(`[shims] 完成 ${ok}/${SHIMS.length}。提示：pnpm install 会覆盖本 shim，重装后请重跑本脚本。`);
if (process.exitCode) process.exit(process.exitCode);
