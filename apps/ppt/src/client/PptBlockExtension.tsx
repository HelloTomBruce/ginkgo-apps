"use client";

/**
 * 消息内容块扩展（MessageBlockExtension 槽位，ppt 自持实现）：
 * ` ```ginkgo ` 围栏块的操作条——复制 previewDsl（版式预览 DSL 需用户原样
 * 粘贴回对话确认，复制按钮消除手选全文的摩擦）。
 *
 * 与 analytics DashboardBlockExtension 同构：宿主只提供领域中立的通用槽位，
 * 扩展按块类型自行决定挂载什么（text 块与其它 language 不渲染）。
 */
import React from "react";
import { CopyButton } from "@ginkgolab/components/ui/copy-button";
import type { MessageBlockExtensionProps } from "@ginkgolab/app-sdk";
import { usePptT } from "./i18n";

export function PptBlockExtension(props: MessageBlockExtensionProps) {
  if (props.kind !== "fenced" || props.language !== "ginkgo") return null;
  // 评审 R3：流式中的半成品禁复制；ginkgo 围栏含 previewDsl 与 plan 草稿 DSL
  // 两种形态，提示文案中性化（不说"原样粘贴回确认"）
  if (props.isStreaming) return null;
  return <PreviewDslToolbar raw={props.raw} />;
}

function PreviewDslToolbar({ raw }: { raw: string }) {
  const t = usePptT();
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 border-x border-b border-border bg-muted/30 rounded-b-lg">
      <span className="text-2xs text-muted-foreground truncate">
        {t("fence.dslHint")}
      </span>
      <span className="flex-1" />
      <CopyButton text={raw} label={t("fence.copyDsl")} variant="compact" />
    </div>
  );
}
