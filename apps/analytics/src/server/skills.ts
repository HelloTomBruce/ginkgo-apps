/**
 * 技能接入（docs/skills-mechanism-plan.md，@ginkgolab/skills 能力包）：
 * 从 ~/.agents/skills/<id>/SKILL.md 统一加载用户技能库（与主流 agent 技能库
 * 同源同格式），渐进披露——system prompt 只注入目录段（renderSkillsCatalog），
 * 模型按需经 use_skill 取回组装指令。词表过滤目录可见性（应用自治声明）。
 */
import type { Tool } from "ai";
import { createUseSkillTool, renderSkillsCatalog } from "@ginkgolab/skills";
import { createUserSkillsResolver } from "@ginkgolab/skills/resolver";

/** analytics 领域关注的内容产出型技能词表（目录可见性过滤；resolve 全量放行） */
const INCLUDE_TAGS = [
  "报告",
  "数据",
  "图表",
  "dashboard",
  "分析",
  "指标",
  "表格",
];

const resolver = createUserSkillsResolver({ includeTags: INCLUDE_TAGS });

/** use_skill 工具（getTools 合并面；类型对齐 composition buildTools 的 Tool 面） */
export function getSkillsTools(): Record<string, Tool> {
  return { use_skill: createUseSkillTool({ resolver }) as unknown as Tool };
}

/** 技能目录段（buildSystemPrompt 追加面；空目录零开销） */
export function getSkillsCatalogSection(): string {
  return renderSkillsCatalog(resolver.list());
}
