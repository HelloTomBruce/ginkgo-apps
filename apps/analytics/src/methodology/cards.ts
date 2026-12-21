import cardsData from "./cards.data.json";
import { METHOD_ID_RE, type MethodCard } from "./types";

/**
 * 内置 10 张方法卡（通用分析思维，全部映射既有 UiSpec 组件）。
 *
 * T5 卡定义数据化外置：卡内容在 cards.data.json（纯数据文件），本模块只做
 * **严格校验加载**。配对组件名与 @ginkgolab/components 的 serverLibrary 键
 * 一一对应，一致性由 llm 包 promptExamples.test.ts 传入组件名集合校验（本包零依赖）。
 *
 * 容错语义刻意区分（与 registry.filterCardShape 的用户卡宽容跳过相对）：
 * 内置卡是第一方资产，缺字段/坏 id/重复 id 必须**启动期显式报错**（fail-fast），
 * 绝不静默消失——否则「新增卡只加数据文件」的生态化会变成静默丢卡的陷阱。
 */

/** 内置卡严格加载器：坏卡显式报错（消息带 cards.data.json[i] 定位 + 原因） */
export function loadBuiltinCards(data: unknown): MethodCard[] {
  if (!Array.isArray(data)) {
    throw new Error("内置方法卡数据必须是数组（cards.data.json 顶层形态）");
  }
  const seen = new Set<string>();
  const cards: MethodCard[] = [];
  for (let i = 0; i < data.length; i++) {
    const raw = data[i] as Record<string, unknown>;
    const where = `cards.data.json[${i}]`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`${where}: 卡定义必须是对象`);
    }
    for (const field of ["id", "name", "when", "steps", "chartPairing", "executeGuidance"] as const) {
      if (raw[field] === undefined) throw new Error(`${where}: 缺必填字段 ${field}`);
    }
    if (typeof raw.id !== "string" || !METHOD_ID_RE.test(raw.id)) {
      throw new Error(`${where}: id 不合规（须匹配 ${METHOD_ID_RE.source}）`);
    }
    if (seen.has(raw.id)) throw new Error(`${where}: 重复 id "${raw.id}"`);
    if (typeof raw.name !== "string" || typeof raw.when !== "string") {
      throw new Error(`${where}: name/when 必须为字符串`);
    }
    if (typeof raw.executeGuidance !== "string" || raw.executeGuidance.length === 0) {
      throw new Error(`${where}: executeGuidance 必须为非空字符串`);
    }
    if (!Array.isArray(raw.steps) || !raw.steps.every((s) => typeof s === "string")) {
      throw new Error(`${where}: steps 必须为字符串数组`);
    }
    if (
      !Array.isArray(raw.chartPairing) ||
      raw.chartPairing.length === 0 ||
      !raw.chartPairing.every((s) => typeof s === "string")
    ) {
      throw new Error(`${where}: chartPairing 必须为非空字符串数组`);
    }
    if (raw.presetQuery !== undefined && typeof raw.presetQuery !== "string") {
      throw new Error(`${where}: presetQuery 可选但必须为字符串`);
    }
    seen.add(raw.id);
    cards.push({
      id: raw.id,
      name: raw.name,
      when: raw.when,
      ...(raw.presetQuery !== undefined ? { presetQuery: raw.presetQuery } : {}),
      steps: raw.steps as string[],
      chartPairing: raw.chartPairing as string[],
      executeGuidance: raw.executeGuidance,
    });
  }
  if (cards.length === 0) throw new Error("内置方法卡数据为空（至少需要一张卡）");
  return cards;
}

export const builtinMethodCards: MethodCard[] = loadBuiltinCards(cardsData);
