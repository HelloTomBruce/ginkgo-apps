"use client";

import { AnalyticsChart, type AnalyticsChartProps } from "./AnalyticsChart";
import { defineComponent } from "@openuidev/react-lang";
import { ComponentSafeWrapper } from "../internal/ComponentSafeWrapper";
import { analyticsChartProps, analyticsChartDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const AnalyticsChartDef = defineComponent({
  name: "AnalyticsChart",
  description: analyticsChartDescription,
  props: analyticsChartProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    const type = (["line", "bar", "area", "pie"].includes(String(props?.type)) ? props.type : "bar") as
      "line" | "bar" | "area" | "pie";
    const title = props?.title ? String(props.title) : undefined;
    const description = props?.description ? String(props.description) : undefined;
    const xAxisKey = props?.xAxisKey ? String(props.xAxisKey) : "name";
    const height = typeof props?.height === "number" ? props.height : 280;

    return (
      <ComponentSafeWrapper name="AnalyticsChart">
        <AnalyticsChart
          type={type}
          title={title}
          description={description}
          xAxisKey={xAxisKey}
          data={props?.data as Array<Record<string, unknown>>}
          series={props?.series as Array<{ key: string; label?: string; color?: string }>}
          height={height}
          spec={props?.spec as AnalyticsChartProps["spec"]}
          table={props?.table ? String(props.table) : undefined}
        />
      </ComponentSafeWrapper>
    );
  },
});
