"use client";

import { ComboChart, type ComboSeriesConfig } from "./ComboChart";
import { defineComponent } from "@openuidev/react-lang";
import { ComponentSafeWrapper } from "../internal/ComponentSafeWrapper";
import { comboChartProps, comboChartDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const ComboChartDef = defineComponent({
  name: "ComboChart",
  description: comboChartDescription,
  props: comboChartProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    const title = props?.title ? String(props.title) : undefined;
    const description = props?.description ? String(props.description) : undefined;
    const xAxisKey = props?.xAxisKey ? String(props.xAxisKey) : "name";
    const data = (props?.data as Array<Record<string, unknown>>) ?? [];
    const series = (props?.series as ComboSeriesConfig[]) ?? [];
    const height = props?.height ? Number(props.height) : 300;
    const leftAxisUnit = props?.leftAxisUnit ? String(props.leftAxisUnit) : undefined;
    const rightAxisUnit = props?.rightAxisUnit ? String(props.rightAxisUnit) : undefined;

    return (
      <ComponentSafeWrapper name="ComboChart">
        <ComboChart
          title={title}
          description={description}
          data={data}
          xAxisKey={xAxisKey}
          series={series}
          height={height}
          leftAxisUnit={leftAxisUnit}
          rightAxisUnit={rightAxisUnit}
        />
      </ComponentSafeWrapper>
    );
  },
});
