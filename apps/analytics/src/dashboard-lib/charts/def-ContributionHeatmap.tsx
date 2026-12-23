"use client";

import { ContributionHeatmap } from "./ContributionHeatmap";
import { defineComponent } from "@openuidev/react-lang";
import { ComponentSafeWrapper } from "../internal/ComponentSafeWrapper";
import { contributionHeatmapProps, contributionHeatmapDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const ContributionHeatmapDef = defineComponent({
  name: "ContributionHeatmap",
  description: contributionHeatmapDescription,
  props: contributionHeatmapProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    const color = (["green", "blue", "purple"].includes(String(props?.color)) ? props.color : "green") as
      "green" | "blue" | "purple";
    return (
      <ComponentSafeWrapper name="ContributionHeatmap">
        <ContributionHeatmap
          title={props?.title ? String(props.title) : undefined}
          description={props?.description ? String(props.description) : undefined}
          data={props?.data as React.ComponentProps<typeof ContributionHeatmap>["data"]}
          color={color}
        />
      </ComponentSafeWrapper>
    );
  },
});
