/**
 * 设计维度清单（数据驱动单一事实源）：
 * LLM 设计 deck / 模板时的十个决策维度——每个维度 = 设计要回答的问题
 * （抓手）+ 决策落点（spec 的具体字段）。prompt 的设计方法论、模板设计
 * 流程与 plan 八要素都引用本清单，杜绝三处口径漂移。
 */

export interface DesignDimension {
  /** 维度名 */
  name: string;
  /** 决策落点：spec 的具体字段（设计结论写到哪） */
  specField: string;
  /** 设计抓手：该维度要回答的问题 / 可选值 */
  handles: string[];
}

export const DESIGN_DIMENSIONS: DesignDimension[] = [
  {
    name: "风格基调",
    specField: "style（classic / swiss / editorial / dark-tech 四选一）+ theme（auto / light / dark）",
    handles: [
      "受众与场合的气质匹配：汇报求稳（classic）、发布求锐利（swiss）、叙事求优雅（editorial）、科技求深邃（dark-tech）",
      "亮暗：放映环境暗 → dark；打印/亮场 → light；不确定 → auto",
    ],
  },
  {
    name: "配色",
    specField:
      "deck 级 palette（9 键：bg / card / fg / brand / gold / border / muted / subtle / brandSoft，完整 hex）",
    handles: [
      "brand = 结构色（标题/图表主色），gold = 点缀色（强调/数据高亮），两者定整份 deck 的视觉识别",
      "bg/card 定页面与卡片的底色层次（暗主题下 bg 深、card 略浅）",
      "对比度自查：fg 与 bg 的明度差要足够正文可读",
      "不声明 = 沿用风格档缺省（可在预览确认后再微调）",
    ],
  },
  {
    name: "字体与字阶",
    specField: "deck 级 typeScale（7 键：hero / display / title / heading / body / small / tiny，px 数值）",
    handles: [
      "字阶是全稿排版节奏的骨架：hero 大字页冲击力、display 章节幕、body 正文可读性",
      "数值拉开层级（相邻键 ≥1.4 倍），层级递减不可逆",
      "每页至多 1 个 hero/display——大字是稀缺资源，滥用即贬值",
    ],
  },
  {
    name: "构图与版式",
    specField: "每页 layout（13 种）+ compose 元素（grid 语义锚点 / 像素坐标）+ deck.layouts 版式库",
    handles: [
      "相邻页换构图节奏：大字页 → 图表页 → compose 构图 → 引用页交替，连续同版式 ≤2 页",
      "compose 用在值得独特构图的页面（主张句全幅、非对称双栏、留白构图）",
      "语义锚点优先：grid: { col, span, row, spanY } 描述结构，渲染器换算像素",
      "重复出现的构图沉淀为 deck.layouts 版式模板（一次设计全稿复用）",
    ],
  },
  {
    name: "卡片与边框",
    specField: "compose card 元素（fill / opacity / radius / border / borderColor）",
    handles: [
      "卡片是内容分组器：玻璃拟态 = 低 opacity card + 圆角 16-24 + 描边",
      "card 是背景层，必须排在所依附文字元素之前（DOM 顺序即 z 序）",
      "不用卡片贴图模拟——PPTX 端渲染为可编辑矢量",
    ],
  },
  {
    name: "装饰与形状",
    specField:
      "chip（徽标/标签）/ divider（分割线）/ card 描边圆角 / background 色块与 scrim / 风格档 decor 页眉装饰 / generate_image 图标素材",
    handles: [
      "装饰是页面性格的来源：斜向色带（card 旋转叠压）、chip 串（标签组）、几何色块、金色点缀线都是可用的装饰语言",
      "chip 串：一排小徽标（关键词/标签/状态），比 bullets 更轻的密度表达",
      "divider 分割线做信息分区；card 描边（border + borderColor）替代重底色做轻量分组",
      "风格档自带 decor 页眉装饰（随 style 生效，无需逐页声明）",
      "图标走 generate_image 矢量素材（SVG 转 PNG），或 chip 短标签替代——deck 渲染无 icon 字体原语",
      "克制度：装饰服务层级与情绪，每页 1-2 处装饰焦点即可，多则变噪音",
    ],
  },
  {
    name: "背景",
    specField: "每页 background（src 图片 / color 纯色 + scrim 遮罩 0-1）",
    handles: [
      "封面/章节幕可用图片背景（编译自动裁 16:9 cover）+ scrim 遮罩保文字可读（≥0.3 自动切白字）",
      "纯色背景 = background.color（内容页常用，弱化存在感）",
      "背景是独立层，与正文共存不打乱布局——严禁用 image 版式凑背景",
    ],
  },
  {
    name: "间距与对齐",
    specField: "compose 坐标（边距 ≥64px / 8px 网格对齐）+ 版式缺省栅格",
    handles: [
      "安全边距 ≥64px（画布 1280×720，grid 语义锚点自带边距）",
      "对齐到 8px 网格；相关元素共享同一边距线（视觉成组）",
      "留白是设计元素：构图不必填满，密度交替制造呼吸点",
    ],
  },
  {
    name: "动效",
    specField:
      "deck 级 transition（fade / push / wipe / none）+ 页级 animations（target / effect / trigger / delayMs / durationMs）",
    handles: [
      "风格档自带动效性格（未编排时编译器按风格缺省生成）——方案中说明选用的动效气质即可",
      "封面与章节幕可用强动效，内容页与数据页克制；动效服务叙事，多则喧宾夺主",
      "页面 animations 显式声明编排（≤8 条 / 页）；[] 显式关闭该页",
    ],
  },
  {
    name: "配图与图表",
    specField: "image 版式 / generate_image 配图 / chart（11 型）/ diagram 布局（54 图型）",
    handles: [
      "选择判据：架构/流程/时序/关系 → diagram；数值 → chart；照片/位图 → image；独特构图 → compose",
      "配图跟随风格档气质与色板（imagery 色板表），没有合适图片宁缺毋滥",
      "数据优先 chart 11 型而非手摆数字——编译器保证双端一致",
    ],
  },
  {
    name: "信息密度与节奏",
    specField: "bullets（每页 ≤5 条 ≤2 行）/ 页数-时长匹配 / 每页 notes",
    handles: [
      "一页只讲一件事；big-number / section 是节奏呼吸点，穿插在内容页之间",
      "页数与总时长匹配（每页 20-60 秒）",
      "每页 notes 写演讲口径（讲什么/怎么讲/多久）——交付前补齐",
    ],
  },
];

/** 渲染为 prompt 注入的维度清单（markdown：维度 + spec 落点 + 抓手逐条） */
export function renderDesignDimensions(): string {
  return DESIGN_DIMENSIONS.map((d) => {
    const handles = d.handles.map((h) => `  - ${h}`).join("\n");
    return `- **${d.name}**（落点：\`${d.specField}\`）\n${handles}`;
  }).join("\n");
}
