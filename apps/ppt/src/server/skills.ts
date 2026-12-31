/**
 * 技能接入（docs/skills-mechanism-plan.md，@ginkgolab/skills 能力包）：
 * 从 ~/.agents/skills/<id>/SKILL.md 统一加载用户技能库，渐进披露——
 * system prompt 只注入目录段，模型按需经 use_skill 取回组装指令。
 */
import type { Tool } from "ai";
import { createUseSkillTool, renderSkillsCatalog } from "@ginkgolab/skills";
import { createUserSkillsResolver } from "@ginkgolab/skills/resolver";

/** ppt 领域关注的内容产出型技能词表（目录可见性过滤；resolve 全量放行） */
const INCLUDE_TAGS = [
  "deck",
  "ppt",
  "演示",
  "幻灯片",
  "排版",
  "杂志",
  "swiss",
  "海报",
];

const resolver = createUserSkillsResolver({ includeTags: INCLUDE_TAGS });

/** use_skill 工具（getTools 合并面） */
export function getSkillsTools(): Record<string, Tool> {
  return { use_skill: createUseSkillTool({ resolver }) as unknown as Tool };
}

/** 技能目录段（buildSystemPrompt 追加面；空目录零开销） */
export function getSkillsCatalogSection(): string {
  return renderSkillsCatalog(resolver.list());
}
