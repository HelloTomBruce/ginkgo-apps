/** en-US · workspace domain copy (workspace shell + seven panels + lightbox + lanes + hooks + parser) */
export const en_US_workspace: Record<string, string> = {
  "workspace.timelineEmpty": "(No timeline yet: set up a project in the sandbox first)",
  "workspace.checkEmpty": "(No check results yet)",
  "workspace.previewIntro":
    "L4 live preview: real-time interactive preview in HyperFrames Studio (standalone window — cross-origin embedding is restricted by its security policy). After project changes, click “Refresh link” to get the latest entry.",
  "workspace.previewStarting": "Starting…",
  "workspace.previewRefreshLink": "Refresh link",
  "workspace.previewStart": "Start preview",
  "workspace.previewStop": "Stop preview",
  "workspace.previewRunning": "Preview service running",
  "workspace.previewOpenNewWindow": "Open live preview in new window",
  "workspace.previewCopied": "Copied",
  "workspace.previewCopyLink": "Copy link",
  "workspace.previewBestInWindow":
    "The live preview works best in the standalone window (full Studio editor: drag the timeline, inspect frame by frame, edit copy with instant refresh). After project changes, return to the chat to continue, or click “Refresh link” to see the latest state.",
  "workspace.previewCompiling":
    "Preview service starting (first launch compiles the project, may take a few seconds)…",
  "workspace.previewIdleGuidance":
    "Click “Start preview” to get the HyperFrames Studio live preview link; then click “Open live preview in new window” to enter the editor",
  "workspace.projectsHeading": "Projects",
  "workspace.overviewNoProjects":
    "No HyperFrames projects in the sandbox yet — describe the video you want in the chat to get started.",
  "workspace.rendersHeading": "Renders ({n})",
  "workspace.snapshotsHeading": "Keyframes / snapshots ({n})",
  "workspace.snapshotsEmpty":
    "No keyframes yet: call video_snapshot_strip to generate storyboard keyframes (project/storyboard/), or video_snapshot for a single-frame snapshot (project/snapshots/); new frames show up here automatically.",
  "workspace.snapshotZoomHint": "Click to enlarge",
  "workspace.varsHeading": "Project variables ({n})",
  "workspace.varsHint":
    "Edit copy/colors with zero LLM round-trips: saving writes straight back to project files",
  "workspace.varsSaving": "Saving…",
  "workspace.varsSave": "Save and refresh storyboard",
  "workspace.varsLoading": "Loading project variable declarations…",
  "workspace.varsEmpty":
    "The project declares no variables yet: once the project declares them in data-composition-variables inside index.html / scene files (string / number / color / boolean / enum), an editable form appears here.",
  "workspace.compositionBadge": "Composition {id}",
  "workspace.timelineLoading": "Reading timeline (hyperframes timeline, slower on first run)…",
  "workspace.checkLoading": "Running project check (hyperframes check, slower on first run)…",
  "workspace.checkAllGreen": "✓ check all green: ready for snapshot / render",
  "workspace.checkErrors":
    "✗ {errors} error(s) · {warnings} warning(s) — fix every error before snapshot / render",
  "workspace.checkWarnings": "⚠ {warnings} warning(s) — weigh and handle as appropriate",
  "workspace.lightboxAria": "Snapshot preview: {name} ({index}/{total})",
  "workspace.lightboxPrev": "‹ Previous",
  "workspace.lightboxNext": "Next ›",
  "workspace.lightboxClose": "Close (Esc)",
  "workspace.lanesSummaryPrefix": "Total",
  "workspace.lanesSummarySuffix": " · {n} clip(s) (hover a block for start/end times)",
  "workspace.varsNoChanges": "No changes to save",
  "workspace.varsSaved": "Saved {saved} variable(s)",
  "workspace.varsResnapped": ", storyboard re-snapped {frames} frame(s)",
  "workspace.varsSaveFailed": "Save failed: {error}",
  "workspace.timelineMainClip": "Main timeline",
  "workspace.renderFailureTitle": "Last render failure",
  "workspace.renderFailureFiles": "Affected files: {files}",
  "workspace.renderDownload": "Download",
};
