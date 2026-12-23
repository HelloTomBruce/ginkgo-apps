/** zh-CN · artifacts 域文案（P4 i18n 接入） */
export const zh_CN_artifacts: Record<string, string> = {
  "artifacts.emptyDecks": "暂无幻灯片产物",
  "artifacts.needsCompile": "待重编译",
  "artifacts.noPptx": "未出 pptx",
  "artifacts.downloadPptx": "下载 .pptx",
  "artifacts.downloadPptxTitle": "下载主交付物 {path}（可在 PowerPoint / WPS 打开继续编辑）",
  "artifacts.loadingSlides": "加载幻灯片中...",
  "artifacts.iframeTitle": "幻灯片预览：{deckId}",
  "artifacts.layoutsPreviewHint":
    "版式预览投影：确认版式后让 agent 逐页填充并调用 compile_deck 生成正式产物。",
  "artifacts.readonlyHint":
    "只读投影：翻页/备注在预览内用 ←→ 与 S 键；修改请回到左侧对话让 agent 页级修订并重编译。",
  "artifacts.specReadyNotCompiled": "「{deckId}」的 spec 已就绪，尚未编译",
  "artifacts.compileHint": "回到左侧对话让 agent 调用 compile_deck 生成网页版与 PPTX 产物。",
  "artifacts.readyTitle": "幻灯片工作台就绪",
  "artifacts.readyDesc":
    "在左侧对话描述你的演示场景，agent 会先规划叙事大纲，确认后逐页设计并编译出 .pptx 与可放映网页版；产物会实时投影在这里。",
};
