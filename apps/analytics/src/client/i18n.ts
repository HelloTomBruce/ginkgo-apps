"use client";

/**
 * analytics 客户端自持字典（i18n-plan §4.3）：
 * 插件自绘组件的文案留在应用包内，经宿主 `window.__GINKGO_RUNTIME__.useT`
 * 读取当前界面语言并随切换重渲染；旧宿主未暴露 shim 时回落中文。
 */
const DICTS: Record<string, Record<string, string>> = {
  "zh-CN": {
    "dashboard.title": "动态看板",
    "dashboard.favorite": "收藏",
    "dashboard.favorited": "已收藏",
    "dashboard.favoriteAria": "收藏看板（消息 {id}）",
    "dashboard.favoritedAria": "已收藏，点击覆盖更新",
    "dashboard.favoriteTitle": "收藏到看板库",
    "dashboard.favoritedTitle": "已收藏，点击覆盖更新为最新看板",
    "dashboard.exportPdf": "导出 PDF",
    "dashboard.exportPdfAria": "导出 PDF（消息 {id}）",
    "dashboard.exportPdfHint": "打印看板，可在打印对话框中另存为 PDF",
    "dashboard.toast.favorited": "已收藏到看板库",
    "dashboard.toast.favoriteUpdated": "已更新收藏的看板",
    "dashboard.toast.favoriteFailed": "收藏失败",
    "dashboards.title": "收藏的看板（服务端存储）",
    "dashboards.importHint": "导入看板快照文件",
    "dashboards.importAction": "导入看板快照",
    "dashboards.empty": "还没有收藏的看板",
    "dashboards.emptyGuideA": "对话生成看板后，点击看板右上角",
    "dashboards.emptyGuideStar": "★ 收藏",
    "dashboards.emptyGuideB": "保存到这里",
    "dashboards.template": "模板",
    "dashboards.noPrompt": "（未记录原始提问）",
    "dashboards.favoritedAt": "收藏于 {time}",
    "dashboards.dataConfirmedAt": "数据确认于 {time}",
    "dashboards.data": "数据",
    "dashboards.preview": "查看看板",
    "dashboards.previewNamed": "查看看板 {name}",
    "dashboards.moreActionsNamed": "看板 {name} 更多操作",
    "dashboards.menuNamed": "看板 {name} 操作菜单",
    "dashboards.saveTemplate": "存为模板",
    "dashboards.saveTemplateNamed": "存为模板 {name}",
    "dashboards.removeTemplate": "取消模板",
    "dashboards.removeTemplateNamed": "取消模板 {name}",
    "dashboards.createFromTemplate": "用模板新建",
    "dashboards.createFromTemplateNamed": "用模板新建 {name}",
    "dashboards.export": "导出快照",
    "dashboards.exportNamed": "导出看板 {name}",
    "dashboards.renameNamed": "重命名看板 {name}",
    "dashboards.deleteFavorite": "删除收藏",
    "dashboards.deleteNamed": "删除看板 {name}",
    "dashboards.confirmDeleteNamed": "确认删除看板 {name}",
    "dashboards.confirmDelete": "确认删除",
    "dashboards.rename": "重命名",
    "dashboards.noActions": "更多操作",
    "dashboards.toast.notFound": "看板不存在或已删除",
    "dashboards.toast.templateUpdated": "模板状态已更新",
    "dashboards.toast.operationFailed": "操作失败",
    "dashboards.toast.noSources": "没有可用的数据源，请先在设置中启用",
    "dashboards.toast.pickSource": "选择目标数据源（输入序号）：",
    "dashboards.toast.invalidSource": "无效的数据源序号",
    "dashboards.toast.createFromTemplateFailed": "用模板新建失败",
    "dashboards.toast.createdFromTemplate": "已从模板创建新看板",
    "dashboards.toast.renamed": "已重命名",
    "dashboards.toast.renameFailed": "重命名失败",
    "dashboards.toast.deleted": "已删除收藏",
    "dashboards.toast.deleteFailed": "删除失败",
    "dashboards.toast.exported": "已导出快照",
    "dashboards.toast.exportFailed": "导出失败",
    "dashboards.toast.readFileFailed": "读取文件失败",
    "dashboards.toast.imported": "已导入看板库",
    "dashboards.toast.importFailed": "导入失败",
    "dashboards.toast.copied": "已复制",
    "dashboards.toast.copyFailed": "复制失败",
    "dashboards.preview.aria": "看板预览：{title}",
    "dashboards.preview.titleAria": "看板标题",
    "dashboards.preview.renameAria": "重命名看板",
    "dashboards.preview.dataTime": "数据于 {time}",
    "dashboards.preview.refreshData": "刷新数据",
    "dashboards.preview.refreshing": "刷新中…",
    "dashboards.preview.refreshHint": "重放取数查询刷新看板数据（零 LLM）",
    "dashboards.preview.refreshHintStatic": "静态快照看板，不支持刷新",
    "dashboards.preview.toastRefreshed": "看板数据已刷新",
    "dashboards.preview.toastRefreshedStale": "看板数据已刷新，{count} 个组件保留旧值",
    "dashboards.preview.toastRefreshFailed": "刷新失败",
    "dashboards.preview.staleBadge": "{count} 个组件过期",
    "dashboards.preview.staleTitle": "以下组件保留旧值：{names}",
    "dashboards.preview.downloadHint": "导出看板快照（.ginkgo.json）",
    "dashboards.preview.copyHint": "复制看板 DSL",
    "dashboards.preview.copyAria": "复制 DSL",
    "dashboards.preview.closeHint": "关闭预览",
    "dashboards.preview.closeAria": "关闭预览",
    "time.justNow": "刚刚",
    "time.minutesAgo": "{count} 分钟前",
    "time.hoursAgo": "{count} 小时前",
    "time.yesterday": "昨天",
    "time.daysAgo": "{count} 天前",
  },
  "en-US": {
    "dashboard.title": "Dynamic Dashboard",
    "dashboard.favorite": "Favorite",
    "dashboard.favorited": "Favorited",
    "dashboard.favoriteAria": "Favorite dashboard (message {id})",
    "dashboard.favoritedAria": "Favorited, click to update",
    "dashboard.favoriteTitle": "Save to dashboard library",
    "dashboard.favoritedTitle": "Favorited, click to update to latest",
    "dashboard.exportPdf": "Export PDF",
    "dashboard.exportPdfAria": "Export PDF (message {id})",
    "dashboard.exportPdfHint": "Print dashboard, save as PDF in print dialog",
    "dashboard.toast.favorited": "Saved to dashboard library",
    "dashboard.toast.favoriteUpdated": "Favorite updated",
    "dashboard.toast.favoriteFailed": "Failed to favorite",
    "dashboards.title": "Saved Dashboards (server storage)",
    "dashboards.importHint": "Import dashboard snapshot file",
    "dashboards.importAction": "Import snapshot",
    "dashboards.empty": "No saved dashboards yet",
    "dashboards.emptyGuideA": "After generating a dashboard, click",
    "dashboards.emptyGuideStar": "★ Favorite",
    "dashboards.emptyGuideB": "to save it here",
    "dashboards.template": "Template",
    "dashboards.noPrompt": "(original prompt not recorded)",
    "dashboards.favoritedAt": "Saved at {time}",
    "dashboards.dataConfirmedAt": "Data confirmed at {time}",
    "dashboards.data": "Data",
    "dashboards.preview": "View dashboard",
    "dashboards.previewNamed": "View dashboard {name}",
    "dashboards.moreActionsNamed": "More actions for dashboard {name}",
    "dashboards.menuNamed": "Dashboard {name} actions menu",
    "dashboards.saveTemplate": "Save as template",
    "dashboards.saveTemplateNamed": "Save {name} as template",
    "dashboards.removeTemplate": "Remove template",
    "dashboards.removeTemplateNamed": "Remove template {name}",
    "dashboards.createFromTemplate": "Create from template",
    "dashboards.createFromTemplateNamed": "Create from template {name}",
    "dashboards.export": "Export snapshot",
    "dashboards.exportNamed": "Export dashboard {name}",
    "dashboards.renameNamed": "Rename dashboard {name}",
    "dashboards.deleteFavorite": "Delete favorite",
    "dashboards.deleteNamed": "Delete dashboard {name}",
    "dashboards.confirmDeleteNamed": "Confirm delete dashboard {name}",
    "dashboards.confirmDelete": "Confirm delete",
    "dashboards.rename": "Rename",
    "dashboards.noActions": "More actions",
    "dashboards.toast.notFound": "Dashboard not found or deleted",
    "dashboards.toast.templateUpdated": "Template status updated",
    "dashboards.toast.operationFailed": "Operation failed",
    "dashboards.toast.noSources": "No available data sources. Enable one in settings first.",
    "dashboards.toast.pickSource": "Select target data source (enter number):",
    "dashboards.toast.invalidSource": "Invalid data source number",
    "dashboards.toast.createFromTemplateFailed": "Failed to create from template",
    "dashboards.toast.createdFromTemplate": "Created new dashboard from template",
    "dashboards.toast.renamed": "Renamed",
    "dashboards.toast.renameFailed": "Rename failed",
    "dashboards.toast.deleted": "Favorite deleted",
    "dashboards.toast.deleteFailed": "Delete failed",
    "dashboards.toast.exported": "Snapshot exported",
    "dashboards.toast.exportFailed": "Export failed",
    "dashboards.toast.readFileFailed": "Failed to read file",
    "dashboards.toast.imported": "Imported to dashboard library",
    "dashboards.toast.importFailed": "Import failed",
    "dashboards.toast.copied": "Copied",
    "dashboards.toast.copyFailed": "Copy failed",
    "dashboards.preview.aria": "Dashboard preview: {title}",
    "dashboards.preview.titleAria": "Dashboard title",
    "dashboards.preview.renameAria": "Rename dashboard",
    "dashboards.preview.dataTime": "Data at {time}",
    "dashboards.preview.refreshData": "Refresh data",
    "dashboards.preview.refreshing": "Refreshing…",
    "dashboards.preview.refreshHint": "Replay data queries to refresh (no LLM)",
    "dashboards.preview.refreshHintStatic": "Static snapshot, refresh not supported",
    "dashboards.preview.toastRefreshed": "Dashboard data refreshed",
    "dashboards.preview.toastRefreshedStale": "Dashboard data refreshed, {count} component(s) kept old data",
    "dashboards.preview.toastRefreshFailed": "Refresh failed",
    "dashboards.preview.staleBadge": "{count} stale",
    "dashboards.preview.staleTitle": "Components keeping old data: {names}",
    "dashboards.preview.downloadHint": "Export dashboard snapshot (.ginkgo.json)",
    "dashboards.preview.copyHint": "Copy dashboard DSL",
    "dashboards.preview.copyAria": "Copy DSL",
    "dashboards.preview.closeHint": "Close preview",
    "dashboards.preview.closeAria": "Close preview",
    "time.justNow": "just now",
    "time.minutesAgo": "{count}m ago",
    "time.hoursAgo": "{count}h ago",
    "time.yesterday": "yesterday",
    "time.daysAgo": "{count}d ago",
  },
};

type RuntimeI18n = {
  useT?: (dicts: Record<string, Record<string, string>>) => (key: string, vars?: Record<string, string | number>) => string;
};

function fallbackT(key: string, vars?: Record<string, string | number>): string {
  let text = DICTS["zh-CN"][key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * 插件自持翻译 hook：优先用宿主 shim 的 useT（切换语言即重渲染），
 * 旧宿主/测试环境回落中文静态字典。返回的 t 支持 {name} 变量替换。
 */
export function useAnalyticsT(): (key: string, vars?: Record<string, string | number>) => string {
  const runtime = typeof window !== "undefined" ? (window as unknown as { __GINKGO_RUNTIME__?: RuntimeI18n }).__GINKGO_RUNTIME__ : undefined;
  if (typeof runtime?.useT === "function") {
    const raw = runtime.useT(DICTS);
    return (key, vars) => {
      const template = raw(key) ?? key;
      if (!vars) return template;
      let text = template;
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
      return text;
    };
  }
  return fallbackT;
}

/** 相对时间格式化（侧栏收藏列表与预览头部共用） */
export function formatRelativeTime(timestamp: number, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const diffMs = Math.max(0, Date.now() - timestamp);
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffMinutes < 1) return t("time.justNow");
  if (diffMinutes < 60) return t("time.minutesAgo", { count: diffMinutes });
  if (diffHours < 24) return t("time.hoursAgo", { count: diffHours });
  if (diffDays === 1) return t("time.yesterday");
  if (diffDays < 7) return t("time.daysAgo", { count: diffDays });
  const date = new Date(timestamp);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}
