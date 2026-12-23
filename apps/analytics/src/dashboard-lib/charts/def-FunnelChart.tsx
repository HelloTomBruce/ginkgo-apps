"use client";

import React from "react";
import { FunnelChart } from "./FunnelChart";
import { defineComponent } from "@openuidev/react-lang";
import { ComponentSafeWrapper } from "../internal/ComponentSafeWrapper";
import { funnelChartProps, funnelChartDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const FunnelChartDef = defineComponent({
  name: "FunnelChart",
  description: funnelChartDescription,
  props: funnelChartProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    return (
      <ComponentSafeWrapper name="FunnelChart">
        <FunnelChart
          title={props?.title ? String(props.title) : undefined}
          description={props?.description ? String(props.description) : undefined}
          stages={props?.stages as React.ComponentProps<typeof FunnelChart>["stages"]}
          unit={props?.unit ? String(props.unit) : undefined}
        />
      </ComponentSafeWrapper>
    );
  },
});
