// @vitest-environment node
/**
 * i18n 防回归门（P4）：client 生产代码的非注释部分不得出现中文——用户可见
 * 文案一律经 usePptT 字典（zh/en）；中文注释不在约束面。
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const CLIENT_DIR = __dirname;
const ALLOWED_DIR = path.join(CLIENT_DIR, "i18n");

/** 豁免文件（中文 = 产品数据非 UI 文案，逐个带理由；新增豁免需在此登记） */
const EXEMPT_FILES: Record<string, string> = {
  // 风格档/动效/装饰标签映射与版式模板规范消息——进 prompt 与 spec 数据链，
  // 是产品数据（模型消费），非用户可见 UI 文案
  "styleLibrary.ts": "风格档元数据与模板规范消息（进 prompt/spec 数据链）",
};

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

/** 粗粒度去注释（块注释 + 行注释）；字符串内的 // 误剥不影响 CJK 判定 */
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const CJK = /[一-龥]/;

describe("client i18n 防回归门（P4）", () => {
  it("生产代码非注释部分无中文（文案一律走 usePptT 字典）", () => {
    const violations: string[] = [];
    for (const file of listProductionFiles(CLIENT_DIR)) {
      if (file.startsWith(ALLOWED_DIR)) continue;
      const rel = path.relative(CLIENT_DIR, file);
      if (EXEMPT_FILES[rel]) continue;
      const code = stripComments(fs.readFileSync(file, "utf-8"));
      if (CJK.test(code)) violations.push(path.relative(CLIENT_DIR, file));
    }
    expect(
      violations,
      `以下文件存在未接入 i18n 的中文文案：${violations.join(", ")}`,
    ).toEqual([]);
  });

  it("zh/en 字典键集合一致（防漏译）", () => {
    const locales = ["zh-CN", "en-US"];
    const domains = ["workspace", "artifacts", "styleLibrary", "common"];
    for (const domain of domains) {
      // 读文件比对（字典为扁平 Record 键值对）
      const zhSrc = fs.readFileSync(path.join(ALLOWED_DIR, `zh-CN.${domain}.ts`), "utf-8");
      const enSrc = fs.readFileSync(path.join(ALLOWED_DIR, `en-US.${domain}.ts`), "utf-8");
      const zhKeys = [...zhSrc.matchAll(/"([^"]+)":/g)].map((m) => m[1]);
      const enKeys = [...enSrc.matchAll(/"([^"]+)":/g)].map((m) => m[1]);
      const onlyZh = zhKeys.filter((k) => !enKeys.includes(k));
      const onlyEn = enKeys.filter((k) => !zhKeys.includes(k));
      expect(onlyZh, `${domain} 域缺 en 翻译: ${onlyZh.join(", ")}`).toEqual([]);
      expect(onlyEn, `${domain} 域多出 en 键: ${onlyEn.join(", ")}`).toEqual([]);
    }
  });
});
