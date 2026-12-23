/** en-US · artifacts 域文案（P4 i18n 接入） */
export const en_US_artifacts: Record<string, string> = {
  "artifacts.emptyDecks": "No slide decks yet",
  "artifacts.needsCompile": "Needs recompile",
  "artifacts.noPptx": "No pptx yet",
  "artifacts.downloadPptx": "Download .pptx",
  "artifacts.downloadPptxTitle":
    "Download the primary deliverable {path} (open in PowerPoint / WPS to continue editing)",
  "artifacts.loadingSlides": "Loading slides...",
  "artifacts.iframeTitle": "Slide preview: {deckId}",
  "artifacts.layoutsPreviewHint":
    "Layout preview projection: after confirming the layouts, ask the agent to fill in each page and call compile_deck to generate the final artifacts.",
  "artifacts.readonlyHint":
    "Read-only projection: use the ←→ and S keys inside the preview for paging/notes; for edits, return to the chat on the left and ask the agent to revise pages and recompile.",
  "artifacts.specReadyNotCompiled": 'Spec for "{deckId}" is ready but not yet compiled',
  "artifacts.compileHint":
    "Return to the chat on the left and ask the agent to call compile_deck to generate the web and PPTX artifacts.",
  "artifacts.readyTitle": "Slide workspace ready",
  "artifacts.readyDesc":
    "Describe your presentation scenario in the chat on the left; the agent will first plan the narrative outline, then design each page and compile the .pptx and a playable web version upon confirmation. Artifacts are projected here in real time.",
};
