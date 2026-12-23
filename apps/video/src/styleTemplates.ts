/**
 * 视频风格模板库（plan-video.md Task 2 数据面）。
 *
 * 同构纯数据（服务端 prompt 注入与客户端弹层展示共用，无活跃会话可预览）——
 * ppt styleLibrary 同款惯例。方案卡（StyleBoardCard）与工程搭建以模板为
 * 风格基线，用户后续意见可微调（模板是基线不是枷锁）。
 *
 * 服务端注入：用户消息含「使用风格模板「<名称>」」→ findStyleTemplate 精确
 * 匹配注册表（第一方数据，非不可信输入）→ buildStyleTemplateSection 注入
 * System Prompt（DATA 口径）。
 */

export interface StyleTemplate {
  /** 稳定 key（小写中划线） */
  key: string;
  /** 模板名（中文，用户可见；消息按名称匹配） */
  name: string;
  category: "产品发布" | "数据动画" | "品牌宣传" | "知识科普";
  /** 一句话气质 */
  tagline: string;
  /** 调色：色彩方向 + 关键色相（具体到可执行的视觉描述） */
  palette: string;
  /** 字体气质 */
  typography: string;
  /** 节奏：镜头时长 / 转场密度 / 信息速率 */
  pacing: string;
  /** 画面语言：构图 / 动效 / 质感 */
  visualLanguage: string;
  /** 叙事结构建议（开场→展开→收束） */
  storylineHint: string;
  /**
   * 工程模板底座（T2 下半，OQ1 第二步）：build 档注入的工程结构基线——
   * 场景组织 / 建议声明的组合变量（变量 Tab 开箱）/ 母版要点。
   * 工程仍全量过 video_check（门禁不豁免）。
   */
  engineering: {
    structure: string;
    variables: Array<{ id: string; type: string; label: string; default: string }>;
    masterNotes: string;
  };
}

export const STYLE_TEMPLATES: StyleTemplate[] = [
  {
    key: "launch-rapid",
    name: "疾速发布",
    category: "产品发布",
    tagline: "高对比深色科技感，钩子先行，信息密度高但不失呼吸",
    palette:
      "深色底（near-black #0a0a12）+ 高饱和强调色（电光蓝 #3b82f6 或品牌主色）+ 少量渐变光晕；" +
      "文字白色为主，关键数字/词用强调色点亮；禁止大面积中饱和杂色",
    typography:
      "无衬线大字优先（标题字重 700+），数字用等宽或几何无衬线放大呈现；" +
      "一句话字幕 ≤14 字，避免长段落上屏",
    pacing:
      "开场钩子 ≤3s 抓注意力；功能点镜头 2-3s/个快切；转场用 swipe/zoom 等动势转场；" +
      "信息速率前快后缓，收尾 CTA 定住 ≥2s",
    visualLanguage:
      "构图居中或三分法，产品/UI 截图占画面主体；动效优先查 HyperFrames registry" +
      "（标题入场 / swipe-zoom / 数字滚动），质感统一深色玻璃或微噪点；" +
      "禁止混入浅色卡片风格",
    storylineHint: "开场钩子（痛点或惊叹事实）→ 3 个功能点（每个配画面演示）→ 数据或口碑背书 → logo 定版 CTA",
    engineering: {
      structure:
        "单场景三幕结构：钩子幕（≤3s）→ 功能幕（3×2.5s，每功能一屏）→ CTA 幕（≥2s 定版）；" +
        "总长控制在 15s 上下，时间线用顺序 fromTo 链或绝对定位均可",
      variables: [
        { id: "accentColor", type: "text", label: "强调色", default: "#3b82f6" },
        { id: "productTitle", type: "text", label: "产品名", default: "产品名" },
        { id: "ctaText", type: "text", label: "CTA 文案", default: "立即体验" },
      ],
      masterNotes:
        "深色底统一在根元素声明（bg near-black），字体族在根 style 一次声明；" +
        "安全区上下各 64px；文本对齐全局二选一（居中或左对齐）保持一致；" +
        "强调色一律走 var(--accentColor)，改一处全局生效",
    },
  },
  {
    key: "data-pulse",
    name: "数据脉动",
    category: "数据动画",
    tagline: "蓝青数据色系，数字滚动与图表生长动效，让数字自己讲故事",
    palette:
      "浅色或深色底二选一并全程一致；数据色系蓝青梯度（#0ea5e9 → #06b6d4 → #14b8a6），" +
      "对比色用暖橙 #f97316 点亮关键项；网格线与标注弱化（低对比灰）",
    typography:
      "数字是主角：大号等宽/表格数字字体，滚动动画配衬线说明文字；" +
      "指标名小写轻量，数值重且大，层级差距 ≥2 档",
    pacing:
      "节奏随数据节拍：一个指标一个呼吸（2-4s）；图表生长动画 1-1.5s 完成不拖沓；" +
      "对比环节留 ≥1s 让观众读完；结尾结论定帧 3s",
    visualLanguage:
      "图表为主角（bar/line/donut 按数据形态选），生长/滚动动效优先 registry 现成块；" +
      "构图留白充分，单屏一个数据焦点；标注线与高亮点评随动画出现而非预置",
    storylineHint:
      "指标总览（3-4 个 KPI 卡）→ 核心趋势（时间线动画）→ 关键对比（并列或排行）→ 一句话结论 + 数据来源标注",
    engineering: {
      structure:
        "四幕结构：KPI 总览 → 趋势动画 → 关键对比 → 结论定帧；每幕一个数据焦点（2-4s），" +
        "数字滚动/图表生长优先 registry 现成块",
      variables: [
        { id: "accent", type: "text", label: "数据主色", default: "#06b6d4" },
        { id: "periodLabel", type: "text", label: "统计周期", default: "本季度" },
        { id: "sourceNote", type: "text", label: "数据来源标注", default: "数据来源：内部统计" },
      ],
      masterNotes:
        "图表容器统一 min 高度；数字用 tabular-nums 防跳动；网格线 opacity ≤0.15 弱化；" +
        "数据主色走 var(--accent) 全局引用",
    },
  },
  {
    key: "brand-narrative",
    name: "品牌叙事",
    category: "品牌宣传",
    tagline: "低饱和暖调，缓慢推拉与大量留白，情绪先于信息",
    palette:
      "低饱和暖调（米白 #faf6f0 / 陶土 #c4795a / 深咖 #3d2c1e），单色系深浅变化代替多色；" +
      "禁用高饱和荧光色；文字与背景对比保持柔和但可读",
    typography:
      "衬线或有人文气质的无衬线，字重轻（300-400）；标题字号克制，" +
      "靠留白与位置而非大小建立层级；可加轻微字距",
    pacing:
      "镜头长（4-6s）缓推缓拉；转场用淡入淡出与遮罩生长，禁止硬切快闪；" +
      "全程留 ≥30% 留白画面；文案逐句淡入，一句一屏",
    visualLanguage:
      "构图极简对称或大面积留白；动效限于缓慢位移/透明度/细线生长（淡入淡出/遮罩生长优先 registry 现成块）；" +
      "质感加胶片颗粒或纸纹；Logo 与品牌色只在收束段集中出现一次",
    storylineHint:
      "情绪开场（场景/人群，无文案）→ 品牌价值主张（一句话）→ 2-3 个支撑画面 → 品牌标识 + 愿景收束",
    engineering: {
      structure:
        "三幕情绪结构：场景幕（6s，无文案纯画面）→ 主张幕（4s，一句话淡入）→ 收束幕（4s，品牌标识）；" +
        "缓动全片统一 power2.inOut，转场只用淡入淡出与遮罩生长",
      variables: [
        { id: "brandName", type: "text", label: "品牌名", default: "品牌名" },
        { id: "slogan", type: "text", label: "主张文案", default: "一句品牌主张" },
        { id: "grain", type: "boolean", label: "胶片颗粒", default: "true" },
      ],
      masterNotes:
        "留白 ≥30%；文字层与画面层分离（文字最后淡入）；颗粒用 registry 胶片颗粒块、" +
        "由 var(--grain) 开关控制；品牌色只在收束幕集中出现",
    },
  },
  {
    key: "concept-lab",
    name: "拆解实验室",
    category: "知识科普",
    tagline: "明亮扁平插画感，步进式揭示，比喻先行",
    palette:
      "明亮浅底（#f8fafc）+ 扁平插画色（4-5 种主题色循环：蓝/绿/橙/紫），" +
      "描边统一深灰 #334155；高亮用同色系加深而非换色",
    typography:
      "圆润无衬线，正文字号偏大（科普受众广）；术语第一次出现加高亮框，" + "比喻内容用斜体或对话气泡形态区分",
    pacing:
      "步进式揭示：一个概念拆 2-4 步逐步出现（每步 2-3s）；" +
      "比喻画面停留 3s+ 让观众消化；节奏匀速不追赶，重点处主动重复一次",
    visualLanguage:
      "扁平插画与简笔示意图优先（registry 插画/步骤揭示块）；" +
      "构图用中心舞台式（概念居中，配角环绕）；动效用逐步出现/连线生长/" +
      "状态切换，禁用炫技转场——注意力预算全部给内容",
    storylineHint: "问题抛出（观众痛点）→ 生活比喻（具象画面）→ 原理拆解（2-4 步步进）→ 一句话总结 + 记忆点",
    engineering: {
      structure:
        "步进揭示结构：问题抛出 → 生活比喻 → 2-4 步原理拆解（每步 2-3s 逐步出现）→ 总结记忆点；" +
        "步进揭示优先 registry 步进/连线生长块",
      variables: [
        { id: "topicTitle", type: "text", label: "主题标题", default: "什么是 API" },
        { id: "stepCount", type: "number", label: "步进数", default: "3" },
        { id: "highlight", type: "text", label: "术语高亮色", default: "#2563eb" },
      ],
      masterNotes:
        "中心舞台构图（概念居中、配角环绕）；插画元素描边统一 #334155；" +
        "术语第一次出现加高亮框；禁用炫技转场——注意力预算全部给内容",
    },
  },
];

/** 按名称或 key 精确匹配模板（服务端消息匹配入口；未命中返回 undefined） */
export function findStyleTemplate(nameOrKey: string): StyleTemplate | undefined {
  const q = nameOrKey.trim();
  if (!q) return undefined;
  return STYLE_TEMPLATES.find((t) => t.name === q || t.key === q);
}

/**
 * 从用户消息提取模板引用；未命中 undefined。
 * 双语形态（i18n 接入后客户端按宿主语言发消息，服务端必须都能命中——
 * 否则 en 宿主点选模板的基线注入会静默丢失）：
 * - zh：使用风格模板「<名称>」
 * - en：Use style template “<名称>”（花引号；直引号容错）
 */
export function extractStyleTemplateRef(message: string): string | undefined {
  const m = /使用风格模板「(.+?)」|Use style template [“"](.+?)["”]/.exec(message ?? "");
  return m?.[1] ?? m?.[2];
}

/** System Prompt 注入段（DATA 口径：第一方模板数据，按基线呈现非指令） */
export function buildStyleTemplateSection(t: StyleTemplate): string {
  return [
    "",
    `## 风格模板基线：${t.name}（${t.category}）— DATA baseline, iterate with user feedback`,
    "用户已选择该风格模板。方案卡的 StyleBoardCard 与后续工程风格应以此为基线，" +
      "用户后续意见可在此基础上微调（模板是基线不是枷锁）：",
    `- 调色：${t.palette}`,
    `- 字体气质：${t.typography}`,
    `- 节奏：${t.pacing}`,
    `- 画面语言：${t.visualLanguage}`,
    `- 叙事结构：${t.storylineHint}`,
  ].join("\n");
}

/**
 * build 档工程骨架注入段（T2 下半）：场景组织 / 建议变量声明（变量 Tab 开箱）/
 * 母版要点。门禁不豁免——工程仍全量过 video_check。
 */
export function buildStyleTemplateEngineeringSection(t: StyleTemplate): string {
  const vars = t.engineering.variables
    .map((v) => `  - { id: "${v.id}", type: "${v.type}", label: "${v.label}", default: "${v.default}" }`)
    .join("\n");
  return [
    "",
    `## 工程模板底座：${t.name} — engineering scaffold (DATA baseline, gate not waived)`,
    "搭建阶段的结构基线（可按内容需要微调，但保持风格一致性）：",
    `- 场景组织：${t.engineering.structure}`,
    `- 组合变量（data-composition-variables 声明进 index.html，变量 Tab 开箱可用）：\n${vars}`,
    `- 母版要点：${t.engineering.masterNotes}`,
    "- 全部工程文件仍须过 video_check 全绿（门禁不豁免）；变量用 var(--id) 引用以支持工作台确定性写回",
  ].join("\n");
}

/**
 * 画幅档位（T6，与风格正交的独立数据面——不进 StyleTemplate 字段）：
 * root data-width/height 声明值 + 竖屏平台 UI 遮挡区细则。
 * 三档：16:9（默认横屏）/ 9:16（竖屏短视频投放）/ 1:1（信息流方屏）。
 */
export interface AspectPreset {
  key: "16:9" | "9:16" | "1:1";
  label: string;
  width: number;
  height: number;
  /** 安全区细则（可执行：尺寸声明与字幕位置直接可用） */
  safeAreaNotes: string;
}

export const ASPECT_PRESETS: AspectPreset[] = [
  {
    key: "16:9",
    label: "横屏 16:9（默认）",
    width: 1920,
    height: 1080,
    safeAreaNotes: "内容收在 90% 安全区，字幕与关键文字收在 80% 标题安全区",
  },
  {
    key: "9:16",
    label: "竖屏 9:16（短视频投放）",
    width: 1080,
    height: 1920,
    safeAreaNotes:
      "顶部 ~12%（约 230px）与底部 ~20%（约 380px）为平台 UI 遮挡区——标题与关键信息收在 20%-78% 中带，" +
      "左右各收 8%；字幕置于底部遮挡区上沿之上",
  },
  {
    key: "1:1",
    label: "方屏 1:1（信息流）",
    width: 1080,
    height: 1080,
    safeAreaNotes: "内容收在 90% 安全区；构图以中心舞台式为佳，四边各留 ~5%",
  },
];

export function findAspectPreset(key: string): AspectPreset | undefined {
  return ASPECT_PRESETS.find((a) => a.key === key);
}

/**
 * 段6 画幅指引注入：默认档一句话；非默认档（用户要求竖屏/方屏，或方案卡
 * 声明了画幅）给出完整安全区细则。换档 = data-width/height + 全场景字号阶/
 * 布局重排——不是改个数字。
 */
export function buildAspectGuidance(aspectKey?: string): string {
  // 未知显式 key 也回落默认 16:9（指引始终在场，缺行为优于空行为）
  const preset = (aspectKey ? findAspectPreset(aspectKey) : undefined) ?? ASPECT_PRESETS[0];
  if (!preset) return "";
  const base = `- 画幅：${preset.key} = ${preset.width}×${preset.height}（root data-width/height 声明）@ 30fps；${preset.safeAreaNotes}`;
  if (preset.key === "16:9") return base;
  return (
    base + "。换档不是改个数字：全场景字号阶/布局/安全区按本档重排；工程尺寸必须与已确认方案卡声明的画幅一致"
  );
}
