/** en-US · methodology 域文案（Phase 4 / T4.3 自 i18n.ts 按域拆分，聚合出口不变） */
export const en_US_methodology: Record<string, string> = {
  "picker.locked": "Session started — source selection locked",
  "picker.title": "Select data sources for this session",
  "picker.count": "Sources {selected}/{total}",
  "picker.aria": "Data source selection",
  "picker.empty": "No data sources available. Enable them in Settings → Data Sources",
  "methodology.closeHint": "Close",
  "methodology.closeAria": "Close",
  "methodology.title": "Analysis Methodology",
  "methodology.desc": "Analyst toolkit: method cards are matched automatically to organize your analysis",
  "methodology.counts.user": " · {user} custom",
  "methodology.counts.overridden": " ({overridden} override built-in)",
  "methodology.loading": "Loading methodology library...",
  "methodology.loadError": "Load failed: {error}",
  "methodology.retry": "Retry",
  "methodology.skipped": "{count} custom cards skipped (bad JSON / invalid format). See server startup logs.",
  "methodology.cardSourceUser": "Custom override",
  "methodology.cardSourceBuiltin": "Built-in",
  "methodology.footer":
    "Custom method cards: place definitions in {path} (single object or array, same-id overrides built-in). Restart to apply.",
  "methodology.badResponse": "Unexpected response format",
  "catalog.closeHint": "Close",
  "catalog.closeAria": "Close",
  "catalog.title": "Visual Components",
  "catalog.desc":
    "Charts and cards in analysis results are rendered by the components below — click to preview",
  "catalog.counts": "{groups} categories · {total} components",
  "catalog.variants": "{count} chart types",
  "catalog.noPreview": "DSL root container: page-level layout only, no standalone preview",
  "catalog.footer":
    "Preview shows live rendering (real theme colors, light/dark adaptive). Catalog and rendering library are co-maintained: new components registered in {pkg} appear here automatically.",
  "profile.title": "Profile · {table}",
  "profile.rowCount": "Rows {count}",
  "profile.suggestionPrefix": "This source ",
  "profile.suggestionSuffix":
    " — consider starting with plan mode to clarify the analysis approach before building dashboards",
};
