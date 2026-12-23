"use client";

import React from "react";

import { RadarChart } from "./RadarChart";
import { defineComponent } from "@openuidev/react-lang";
import { ComponentSafeWrapper } from "../internal/ComponentSafeWrapper";
import { radarChartProps, radarChartDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const RadarChartDef = defineComponent({
  name: "RadarChart",
  description: radarChartDescription,
  props: radarChartProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    return (
      <ComponentSafeWrapper name="RadarChart">
        <RadarChart
          title={props?.title ? String(props.title) : undefined}
          description={props?.description ? String(props.description) : undefined}
          data={props?.data as Array<Record<string, unknown>>}
          angleKey={props?.angleKey ? String(props.angleKey) : "metric"}
          series={props?.series as React.ComponentProps<typeof RadarChart>["series"]}
          height={typeof props?.height === "number" ? props.height : 300}
        />
      </ComponentSafeWrapper>
    );
  },
});
