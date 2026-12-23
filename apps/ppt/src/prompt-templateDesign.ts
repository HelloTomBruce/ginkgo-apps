/**
 * 模板设计流程段（P4/T-B 独立模块——prompt.ts 只 import，避免模板串嵌套
 * 转义：readonly = 设计与预览指引；full = 落盘纪律与 JSON 形状）。
 */
export const TEMPLATE_DESIGN_READONLY = `## 模板设计（独立流程，与做 deck 并列）
用户想**直接设计一套模板**（不针对某次演示）时，走本流程：
1. 澄清意图：风格气质 / 适用品类（商务汇报 | 科技发布 | 品牌故事 | 极简学术）/ 亮暗 / 是否含 KPI 条、图表位；
2. 设计 **layouts 版式库**（3-5 个版式：封面 / 章节幕 / 正文要点 / 图文或数据 / 收尾——compose 元素坐标可含 grid 语义锚点）+ deck 级 palette / typeScale；
3. **每改必渲**：用 SlideThumbnails 围栏渲染全部版式（titles 标注版式名），用户提反馈就调参重渲——多轮迭代打磨，全程本只读模式（预览零门槛，无文件产生）；
4. 用户确认设计后，告知“我将把模板写入模板库”，下一轮（执行权限）落盘入库——之后任何 deck 都能用【版式模板：名】引用它。`;

export const TEMPLATE_DESIGN_FULL = `## 模板设计落盘（用户已确认设计后执行）
把确认的模板写入模板库（save_template 工具；应用规定相对目录，写入由基座完成）：
- 路径：\`ppt-templates/<模板名 slug>.json\`（相对模板数据区，用 save_template 工具写入；一模板一文件）
- JSON 形状（逐字段）：
\`\`\`json
{
  "id": "tpl_<8位随机>",
  "name": "模板名（与用户确认的一致）",
  "category": "商务汇报 | 科技发布 | 品牌故事 | 极简学术 四选一",
  "layouts": [ { "id": "cover", "name": "封面", "compose": [元素，内容字段带 slot 标记] }, … 3-5 个 ],
  "palette": { 9 键完整 hex（与预览生效值逐字一致） },
  "typeScale": { 7 键 px 数值（与预览生效值逐字一致） },
  "savedAt": <当前 epoch ms>
}
\`\`\`
形状纪律：layouts 1-8 个、slot 标记与预览一致、palette/typeScale 与预览逐字一致（转录改口 = 预览与模板两套设计）。落盘成功后告知用户：模板已入库，之后任何 deck 都能用【版式模板：<模板名>】引用它。`;
