"use client";

/**
 * 产物视图：左侧 deck 清单（三件套状态投影）+ 右侧 iframe 放映投影 + .pptx 主交付物下载。
 *
 * 纯展示组件：数据与选中态由上层（usePptWorkspaceData）注入，本组件不发请求。
 */
import React from "react";
import { Download, Loader2, MonitorPlay, Presentation } from "lucide-react";
import type { DeckStatusItem } from "./usePptWorkspaceData";
import { usePptT } from "./i18n";

interface DeckArtifactsPanelProps {
  decks: DeckStatusItem[];
  selectedDeckId: string | null;
  onSelectDeck: (deckId: string) => void;
  selectedDeck: DeckStatusItem | null;
  htmlContent: string;
  htmlLoading: boolean;
  isLayoutsPreview?: boolean;
  onDownloadPptx?: () => void;
  downloadingPptx?: boolean;
  /** 下载失败（i18n 键 + 插值参数，由本组件经字典翻译；null = 无错误） */
  downloadError?: { key: string; vars?: Record<string, string | number> } | null;
}

export const DeckArtifactsPanel: React.FC<DeckArtifactsPanelProps> = ({
  decks,
  selectedDeckId,
  onSelectDeck,
  selectedDeck,
  htmlContent,
  htmlLoading,
  isLayoutsPreview = false,
  onDownloadPptx,
  downloadingPptx = false,
  downloadError = null,
}) => {
  const t = usePptT();
  const selectedHtmlPath = selectedDeck?.html?.path ?? selectedDeck?.preview?.path ?? null;

  return (
    <>
      {/* 左侧 deck 清单（三件套状态投影） */}
      <div className="w-56 border-r border-border flex flex-col bg-muted/20 shrink-0">
        <div className="px-3 py-2 text-11 font-medium text-foreground-subtle uppercase tracking-wider border-b border-border">
          decks/
        </div>
        <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
          {decks.length === 0 ? (
            <div className="text-center py-8 text-xs text-foreground-subtle px-2">{t("artifacts.emptyDecks")}</div>
          ) : (
            decks.map((deck) => {
              const isSelected = deck.deckId === selectedDeckId;
              return (
                <div
                  key={deck.deckId}
                  onClick={() => onSelectDeck(deck.deckId)}
                  className={`px-2.5 py-2 rounded-md text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-brand-soft text-brand-fg font-medium"
                      : "hover:bg-muted text-foreground-subtle hover:text-foreground"
                  }`}
                  title={deck.deckId}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MonitorPlay className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{deck.deckId}</span>
                  </div>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    {deck.needsCompile && (
                      <span className="text-2xs font-bold px-1.5 py-0.5 rounded bg-warning-soft text-warning-fg">
                        {t("artifacts.needsCompile")}
                      </span>
                    )}
                    {deck.html && (
                      <span className="text-2xs px-1.5 py-0.5 rounded bg-success-soft text-success-fg">
                        html
                      </span>
                    )}
                    {!deck.html && deck.preview && (
                      <span className="text-2xs px-1.5 py-0.5 rounded bg-brand-soft text-brand-fg">
                        {t("common.layoutPreview")}
                      </span>
                    )}
                    {deck.pptx ? (
                      <span className="text-2xs px-1.5 py-0.5 rounded bg-success-soft text-success-fg">
                        pptx
                      </span>
                    ) : (
                      <span className="text-2xs px-1.5 py-0.5 rounded bg-muted text-foreground-subtle">
                        {t("artifacts.noPptx")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 右侧：deck 放映投影 */}
      <div className="flex-1 flex flex-col min-w-0 bg-card overflow-hidden">
        {selectedDeck && selectedHtmlPath ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 py-2 border-b border-border bg-muted/10 flex items-center justify-between gap-2 text-xs text-foreground-subtle">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-foreground font-medium truncate">{selectedHtmlPath}</span>
                {isLayoutsPreview && (
                  <span className="shrink-0 text-2xs px-1.5 py-0.5 rounded bg-brand-soft text-brand-fg font-medium">
                    {t("common.layoutPreview")}
                  </span>
                )}
              </div>
              {selectedDeck.pptx && (
                <div className="flex items-center gap-2 shrink-0">
                  {downloadError && (
                    <span className="text-11 text-danger-fg">
                      {t(downloadError.key, downloadError.vars)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onDownloadPptx?.()}
                    disabled={downloadingPptx}
                    title={t("artifacts.downloadPptxTitle", { path: selectedDeck.pptx.path })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-brand-solid text-brand-on-solid hover:bg-brand-solid-hover text-11 font-medium transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingPptx ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    <span>{t("artifacts.downloadPptx")}</span>
                  </button>
                </div>
              )}
            </div>
            <div className="flex-1 min-h-0 bg-surface-sunken">
              {htmlLoading ? (
                <div className="flex items-center justify-center h-full text-xs text-foreground-subtle">
                  {t("artifacts.loadingSlides")}
                </div>
              ) : (
                <iframe
                  key={`${selectedHtmlPath}-${htmlContent.length}`}
                  title={t("artifacts.iframeTitle", { deckId: selectedDeck.deckId })}
                  srcDoc={htmlContent}
                  sandbox="allow-scripts"
                  className="w-full h-full border-0"
                />
              )}
            </div>
            <div className="px-4 py-1.5 border-t border-border bg-muted/10 text-11 text-foreground-faint">
              {isLayoutsPreview
                ? t("artifacts.layoutsPreviewHint")
                : t("artifacts.readonlyHint")}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-foreground-subtle">
            <Presentation className="w-12 h-12 stroke-[1.2] mb-3 text-foreground-faint" />
            {selectedDeck && !selectedHtmlPath ? (
              <>
                <p className="text-sm font-medium text-foreground mb-1">
                  {t("artifacts.specReadyNotCompiled", { deckId: selectedDeck.deckId })}
                </p>
                <p className="text-xs max-w-sm text-foreground-subtle">
                  {t("artifacts.compileHint")}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-foreground mb-1">{t("artifacts.readyTitle")}</p>
                <p className="text-xs max-w-sm text-foreground-subtle">
                  {t("artifacts.readyDesc")}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};
