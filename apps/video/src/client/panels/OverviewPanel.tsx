"use client";

/** 概览 Tab：工程清单 + 成片摘要（前 5 条）。展示型组件，数据由主装配注入。 */
import { useVideoT } from "../i18n";
import { formatBytes, type ProjectEntryData, type RenderItem } from "../workspaceTypes";

export function OverviewPanel({
  projects,
  renders,
}: {
  projects: ProjectEntryData[];
  renders: RenderItem[];
}) {
  const t = useVideoT();
  return (
    <>
      <div className="font-medium text-foreground">{t("workspace.projectsHeading")}</div>
      {projects.length === 0 ? (
        <div>{t("workspace.overviewNoProjects")}</div>
      ) : (
        projects.map((p) => (
          <div key={p.dir} className="py-0.5 truncate" title={p.dir}>
            📁 {p.title}
            {p.title !== p.dir && (
              <span className="ml-2 text-2xs text-foreground-faint font-mono">{p.dir}</span>
            )}
          </div>
        ))
      )}
      <div className="font-medium text-foreground pt-2">
        {t("workspace.rendersHeading", { n: renders.length })}
      </div>
      {renders.length === 0 ? (
        <div>{t("common.noRendersYet")}</div>
      ) : (
        renders.slice(0, 5).map((r) => (
          <div key={r.id} className="py-0.5">
            ▶ {r.name} · {formatBytes(r.sizeBytes)}
          </div>
        ))
      )}
    </>
  );
}
