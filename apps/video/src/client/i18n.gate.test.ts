// @vitest-environment node
/**
 * i18n 防回归门（对齐 design/ppt/analytics P4 机制）：client 生产代码的非注释
 * 部分不得出现中文——用户可见文案一律经 useVideoT 字典（zh/en）；中文注释不在
 * 约束面。字典文件（i18n/ 目录）豁免；豁免文件逐个带理由登记。
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const CLIENT_DIR = __dirname;
const ALLOWED_DIR = path.join(CLIENT_DIR, "i18n");

/** 豁免文件（中文 = 产品数据非 UI 文案，逐个带理由；新增豁免需在此登记） */
const EXEMPT_FILES: Record<string, string> = {};

function listProductionFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    if (name.isDirectory()) {
      out.push(...listProductionFiles(full));
    } else if (/\.tsx?$/.test(name.name) && !name.name.includes(".test.")) {
      out.push(full);
    }
  }
  return out;
}

/** 粗粒度去注释（块注释 + 行注释）；已知限制：字符串内含 `//中文` 会被误剥漏检——粗粒度门禁可接受 */
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const CJK = /[一-龥]/;

describe("client i18n 防回归门（video）", () => {
  it("生产代码非注释部分无中文（文案一律走 useVideoT 字典）", () => {
    const violations: string[] = [];
    for (const file of listProductionFiles(CLIENT_DIR)) {
      if (file.startsWith(ALLOWED_DIR)) continue;
      const rel = path.relative(CLIENT_DIR, file);
      if (EXEMPT_FILES[rel]) continue;
      const code = stripComments(fs.readFileSync(file, "utf-8"));
      if (CJK.test(code)) violations.push(path.relative(CLIENT_DIR, file));
    }
    expect(violations, `以下文件存在未接入 i18n 的中文文案：${violations.join(", ")}`).toEqual([]);
  });

  it("zh/en 字典键集合一致（防漏译）", () => {
    const locales = ["zh-CN", "en-US"];
    const domains = ["common", "workspace", "cards"];
    for (const domain of domains) {
      const zhSrc = fs.readFileSync(path.join(ALLOWED_DIR, `${locales[0]}.${domain}.ts`), "utf-8");
      const enSrc = fs.readFileSync(path.join(ALLOWED_DIR, `${locales[1]}.${domain}.ts`), "utf-8");
      const zhKeys = [...zhSrc.matchAll(/"([^"]+)":/g)].map((m) => m[1]);
      const enKeys = [...enSrc.matchAll(/"([^"]+)":/g)].map((m) => m[1]);
      const onlyZh = zhKeys.filter((k) => !enKeys.includes(k));
      const onlyEn = enKeys.filter((k) => !zhKeys.includes(k));
      expect(onlyZh, `${domain} 域缺 en 翻译: ${onlyZh.join(", ")}`).toEqual([]);
      expect(onlyEn, `${domain} 域多出 en 键: ${onlyEn.join(", ")}`).toEqual([]);
    }
  });

  it("useVideoT 回落语义：zh 字典命中 / {var} 替换 / 未知键回落 key", async () => {
    const { useVideoT } = await import("./i18n");
    const t = useVideoT();
    expect(t("common.brandTitle")).toBe("视频工坊");
    expect(t("workspace.rendersHeading", { n: 3 })).toBe("成片（3）");
    expect(t("no.such.key")).toBe("no.such.key");
  });
});
