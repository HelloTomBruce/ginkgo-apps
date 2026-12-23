"use client";

/**
 * 左侧栏底部「风格模板」弹层入口（sidebarQuickActions 插槽组件）。
 *
 * 用 PlainDialog（零 Radix 依赖，满足插件 IIFE 约束）：Escape / 点击遮罩 /
 * 焦点陷阱 / 初始焦点 / body 滚动锁 / 焦点归还由原语统一承担（评审 F7）。
 * 数据来自同构 STYLE_PRESETS（无活跃会话时也可立即预览并一键带入输入框）。
 * T3：新增「品牌定制」区块——品牌主色/辅色 → 从所选基底派生调色板，
 * 一键带入规范消息（prompt 规则 186 解析为 deck 级 palette）；派生档可
 * 保存复用（沙箱会话域 brand-styles.json，经 action 网关读写）。
 */
import React, { useEffect, useMemo, useState } from "react";
import { Palette, X } from "lucide-react";
import { PlainDialog } from "@ginkgolab/components/ui/dialog-plain";
import { Select } from "@ginkgolab/components/ui/select";
import type { AppQuickActionModalProps } from "@ginkgolab/app-sdk";
import { STYLE_PRESETS, STYLE_PRESET_CATEGORIES, templateSnippet } from "./styleLibrary";
import { StyleCatalogView } from "./StyleCatalogView";
import { deriveBrandStyle } from "../compose/brandStyle";
import { usePptT } from "./i18n";

/** 已存品牌风格档条目（GET brand-style-list 投影） */
interface SavedBrandStyleEntry {
  id: string;
  name: string;
  baseLabel: string;
  paletteLight: Record<string, string>;
  promptSnippet: string;
}

/** 已存个人模板条目（deck-template-list 投影；layouts 原样不展开） */
interface SavedDeckTemplateEntry {
  id: string;
  name: string;
  category: string;
  layouts: unknown[];
  /** 来源（P4/T-A 双流程） */
  source?: "extracted" | "designed";
}


/** action 网关调用（同源；网关做鉴权与沙箱归一化） */
async function postAction(action: string, payload?: Record<string, unknown>): Promise<unknown> {
  const res = await fetch("/api/apps/ppt/action", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload ? { action, payload } : { action }),
  });
  if (!res.ok) throw new Error(`action ${action} failed: ${res.status}`);
  return res.json();
}

export const StyleLibraryModal: React.FC<AppQuickActionModalProps> = ({ open, onClose, onSelectPrompt }) => {
  const t = usePptT();
  // T3 品牌定制：基底预设 + 品牌主色（辅色可缺省沿用基底 gold 槽）
  const [brandBaseKey, setBrandBaseKey] = useState(STYLE_PRESETS[0].key);
  const [brandColor, setBrandColor] = useState("#2563eb");
  const [accentColor, setAccentColor] = useState("");
  const derivedBrand = useMemo(() => {
    try {
      return deriveBrandStyle({ baseKey: brandBaseKey, brand: brandColor, accent: accentColor || undefined });
    } catch {
      return null; // 非法色值输入中 → 不派生不预览
    }
  }, [brandBaseKey, brandColor, accentColor]);

  // 已存派生档（沙箱会话域；跨会话持久化见 OQ1，随基座能力后置）
  const [savedStyles, setSavedStyles] = useState<SavedBrandStyleEntry[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);

  // T5 个人模板库：条目列表 + 来源 deck 下拉（deck_status 投影，仅已落盘 spec）
  const [savedTemplates, setSavedTemplates] = useState<SavedDeckTemplateEntry[]>([]);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [deckOptions, setDeckOptions] = useState<string[]>([]);
  const [tplDeckId, setTplDeckId] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState<string>(STYLE_PRESET_CATEGORIES[0]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSavedLoaded(false);
    postAction("brand-style-list")
      .then((body) => {
        if (!cancelled) {
          setSavedStyles((body as { styles?: SavedBrandStyleEntry[] }).styles ?? []);
          setSavedLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedStyles([]); // 网关不可达 → 降级为无已存条目
          setSavedLoaded(true);
        }
      });
    postAction("deck-template-list")
      .then((body) => {
        if (!cancelled) {
          setSavedTemplates((body as { templates?: SavedDeckTemplateEntry[] }).templates ?? []);
          setTemplatesLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedTemplates([]);
          setTemplatesLoaded(true);
        }
      });
    postAction("deck_status", {})
      .then((body) => {
        if (!cancelled) {
          const withSpec = ((body as { decks?: Array<{ deckId: string; spec: unknown }> }).decks ?? [])
            .filter((d) => d.spec)
            .map((d) => d.deckId);
          setDeckOptions(withSpec);
          setTplDeckId((prev) => prev || withSpec[0] || "");
        }
      })
      .catch(() => {
        if (!cancelled) setDeckOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const applyBrandStyle = () => {
    if (!derivedBrand || !onSelectPrompt) return;
    onSelectPrompt(derivedBrand.promptSnippet);
    onClose();
  };

  const saveDerived = () => {
    if (!derivedBrand) return;
    postAction("brand-style-save", {
      name: derivedBrand.name,
      baseKey: derivedBrand.baseKey,
      baseStyle: derivedBrand.baseStyle,
      brand: derivedBrand.paletteLight.brand,
      accent: derivedBrand.paletteLight.gold,
      paletteLight: derivedBrand.paletteLight,
      paletteDark: derivedBrand.paletteDark,
      promptSnippet: derivedBrand.promptSnippet,
    })
      .then(() => postAction("brand-style-list"))
      .then((body) => setSavedStyles((body as { styles?: SavedBrandStyleEntry[] }).styles ?? []))
      .catch(() => {
        /* 保存失败静默——下次打开弹层重试 */
      });
  };

  const removeSaved = (id: string) => {
    postAction("brand-style-delete", { id })
      .then(() => setSavedStyles((list) => list.filter((s) => s.id !== id)))
      .catch(() => {
        /* 删除失败静默——条目保留，用户可重试 */
      });
  };

  const applySaved = (snippet: string) => {
    if (!onSelectPrompt) return;
    onSelectPrompt(snippet);
    onClose();
  };

  const saveTemplate = () => {
    if (!tplDeckId || !tplName.trim()) return;
    postAction("deck-template-save", {
      deckId: tplDeckId,
      name: tplName.trim(),
      category: tplCategory,
    })
      .then(() => postAction("deck-template-list"))
      .then((body) => setSavedTemplates((body as { templates?: SavedDeckTemplateEntry[] }).templates ?? []))
      .then(() => setTplName(""))
      .catch(() => {
        /* 保存失败静默——下次打开弹层重试 */
      });
  };

  const applyTemplate = (t: SavedDeckTemplateEntry) => {
    if (!onSelectPrompt) return;
    onSelectPrompt(templateSnippet(t.name));
    onClose();
  };

  const removeTemplate = (id: string) => {
    postAction("deck-template-delete", { id })
      .then(() => setSavedTemplates((list) => list.filter((t) => t.id !== id)))
      .catch(() => {
        /* 删除失败静默——条目保留，用户可重试 */
      });
  };

  return (
    <PlainDialog
      open={open}
      onClose={onClose}
      label={t("styleLibrary.title")}
      panelClassName="gk-style-modal bg-card border border-border rounded-2xl shadow-2xl max-w-4xl w-full max-h-[86vh] flex flex-col overflow-hidden"
    >
      {/* 插件布局关键尺寸用 scoped style 兜底：宿主 Tailwind content 扫描不含
          外仓源码，本组件私有的 max-h-[86vh] 不会进入宿主 CSS（实测 0 命中
          → 弹窗无高度上限撑出视口，header/footer 被裁掉）。gk- 前缀防冲突。 */}
      <style>{`.gk-style-modal { max-height: 86vh; }`}</style>
      <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-solid flex items-center justify-center text-brand-on-solid shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground truncate">
              {t("styleLibrary.titleWithCount", { count: STYLE_PRESETS.length })}
            </h2>
            <p className="text-11 text-foreground-faint truncate">
              {t("styleLibrary.subtitle")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="p-1.5 rounded-lg text-foreground-subtle hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* T3 品牌定制区：主/辅色 → 从所选基底派生调色板，规范消息一键带入 */}
      <div
        className="border-b border-border px-5 py-3.5 space-y-2.5 shrink-0"
        data-testid="brand-custom-section"
      >
        <div className="flex items-center justify-between">
          <span className="text-11 font-medium uppercase tracking-[0.08em] text-foreground-faint">
            {t("styleLibrary.brandSection")}
          </span>
          {derivedBrand && (
            <button
              type="button"
              onClick={saveDerived}
              className="text-11 text-foreground-subtle hover:text-foreground hover:underline cursor-pointer"
            >
              {t("styleLibrary.saveAsBrand")}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap text-11">
          <Select
            value={brandBaseKey}
            onChange={setBrandBaseKey}
            ariaLabel={t("styleLibrary.brandBaseAria")}
            className="w-44"
            options={STYLE_PRESETS.map((p) => ({
              value: p.key,
              label: t("styleLibrary.baseOption", { label: p.label }),
            }))}
          />
          <label className="flex items-center gap-1 text-foreground-subtle">
            {t("styleLibrary.primaryColor")}
            <input
              type="color"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              aria-label={t("styleLibrary.brandPrimaryAria")}
              className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent"
            />
          </label>
          <label className="flex items-center gap-1 text-foreground-subtle">
            {t("styleLibrary.accentColorOptional")}
            <input
              type="color"
              value={accentColor || derivedBrand?.paletteLight.gold || "#c9a227"}
              onChange={(e) => setAccentColor(e.target.value)}
              aria-label={t("styleLibrary.brandAccentAria")}
              className="w-7 h-7 rounded border border-border cursor-pointer bg-transparent"
            />
          </label>
          {derivedBrand && (
            <button
              type="button"
              onClick={applyBrandStyle}
              className="h-7 px-3 text-11 font-medium rounded-lg bg-brand-soft text-brand-fg border border-brand-border hover:bg-muted transition-colors cursor-pointer"
            >
              {t("styleLibrary.applyBrand")}
            </button>
          )}
        </div>
        {derivedBrand && (
          <div
            className="flex items-center gap-1"
            data-testid="brand-palette-strip"
            aria-label={t("styleLibrary.palettePreviewAria")}
          >
            {(["bg", "card", "fg", "brand", "gold", "muted"] as const).map((slot) => (
              <span
                key={slot}
                title={`${slot} ${derivedBrand.paletteLight[slot]}`}
                className="w-6 h-6 rounded border border-border"
                style={{ background: derivedBrand.paletteLight[slot] }}
              />
            ))}
            <span className="text-2xs text-foreground-faint ml-1">{t("styleLibrary.derivedPreview")}</span>
          </div>
        )}
      </div>

      {/* 已存派生档（savedLoaded 门控：网关未达时不渲染空态避免闪烁） */}
      {savedLoaded && savedStyles.length > 0 && (
        <div
          className="border-b border-border px-5 py-3 space-y-1.5 shrink-0"
          data-testid="saved-brand-styles"
        >
          <div className="text-xs font-medium text-foreground">{t("styleLibrary.savedBrandTitle")}</div>
          {savedStyles.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 text-11 rounded-lg px-1.5 -mx-1.5 py-1 hover:bg-muted/60 transition-colors"
            >
              <button
                type="button"
                onClick={() => applySaved(s.promptSnippet)}
                className="truncate text-foreground-subtle hover:text-foreground hover:underline cursor-pointer"
              >
                {s.name}
              </button>
              <span className="ml-auto shrink-0" />
              <span className="flex shrink-0 gap-0.5">
                {(["brand", "gold", "bg"] as const).map((slot) => (
                  <span
                    key={slot}
                    className="w-2.5 h-2.5 rounded-sm ring-1 ring-inset ring-border"
                    style={{ background: s.paletteLight[slot] }}
                  />
                ))}
              </span>
              <button
                type="button"
                onClick={() => removeSaved(s.id)}
                aria-label={t("styleLibrary.deleteNamed", { name: s.name })}
                className="text-foreground-faint hover:text-foreground cursor-pointer"
              >
                {t("common.delete")}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* T5 我的模板：与 12 预设并存展示；抽取来源限已落盘 spec 的 deck */}
      {templatesLoaded && (
        <div
          className="border-b border-border px-5 py-3 space-y-1.5 shrink-0"
          data-testid="my-templates-section"
        >
          <div className="flex items-center justify-between">
          <span className="text-11 font-medium uppercase tracking-[0.08em] text-foreground-faint">
            {t("styleLibrary.myTemplatesTitle", { count: savedTemplates.length })}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!onSelectPrompt) return;
              onSelectPrompt(t("styleLibrary.designTemplatePrompt"));
              onClose();
            }}
            className="text-11 text-brand-fg hover:text-foreground hover:underline cursor-pointer"
          >
            {t("styleLibrary.designTemplateAction")}
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-11">
          <Select
            value={tplDeckId}
            onChange={setTplDeckId}
            ariaLabel={t("styleLibrary.templateSourceAria")}
            placeholder={t("styleLibrary.noDecksOption")}
            className="flex-1 min-w-0"
            options={deckOptions.map((d) => ({ value: d, label: d }))}
          />
          <input
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder={t("styleLibrary.templateNamePlaceholder")}
            aria-label={t("styleLibrary.templateNameAria")}
            className="h-7 px-2 rounded-lg border border-border bg-card text-foreground-subtle text-11 w-32 shrink-0"
          />
          <Select
            value={tplCategory}
            onChange={setTplCategory}
            ariaLabel={t("styleLibrary.templateCategoryAria")}
            className="w-28 shrink-0"
            options={STYLE_PRESET_CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
            <button
              type="button"
              onClick={saveTemplate}
              disabled={!tplDeckId || !tplName.trim()}
              className="h-7 px-3 text-11 font-medium rounded-lg bg-brand-soft text-brand-fg border border-brand-border hover:bg-muted transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t("styleLibrary.saveFromDeck")}
            </button>
          </div>
          {savedTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex items-center gap-2 text-11 rounded-lg px-1.5 -mx-1.5 py-1 hover:bg-muted/60 transition-colors"
            >
              <button
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="truncate text-foreground-subtle hover:text-foreground hover:underline cursor-pointer"
              >
                {tpl.name}
              </button>
              <span className="ml-auto shrink-0" />
              <span className="text-2xs px-1.5 py-0.5 rounded bg-muted text-foreground-subtle shrink-0">
                {tpl.category}
              </span>
              <span
                className={`text-2xs px-1.5 py-0.5 rounded shrink-0 ${
                  tpl.source === "designed"
                    ? "bg-brand-soft text-brand-fg"
                    : "bg-muted text-foreground-faint"
                }`}
              >
                {tpl.source === "designed"
                  ? t("styleLibrary.sourceDesigned")
                  : t("styleLibrary.sourceExtracted")}
              </span>
              <span className="text-foreground-faint shrink-0">
                {t("styleLibrary.layoutCount", { count: tpl.layouts.length })}
              </span>
              <button
                type="button"
                onClick={() => removeTemplate(tpl.id)}
                aria-label={t("styleLibrary.deleteTemplateNamed", { name: tpl.name })}
                className="text-foreground-faint hover:text-foreground cursor-pointer"
              >
                {t("common.delete")}
              </button>
            </div>
          ))}
        </div>
      )}

      <StyleCatalogView
        styles={STYLE_PRESETS}
        onSelectPrompt={onSelectPrompt}
        onApplied={onClose}
        columns={3}
      />
    </PlainDialog>
  );
};
