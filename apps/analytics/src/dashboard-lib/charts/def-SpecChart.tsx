"use client";

import { SpecChart, type SpecChartProps } from "./SpecChart";
import { defineComponent } from "@openuidev/react-lang";
import { CHART_TYPES } from "@ginkgolab/chart-spec";
import { specChartProps, specChartDescription } from "../props/charts";

// ===== UiSpec 组件库定义 =====
export const SpecChartDef = defineComponent({
  name: "SpecChart",
  description: specChartDescription,
  props: specChartProps,
  component: ({ props }: { props: Record<string, unknown> }) => {
    const title = props?.title ? String(props.title) : undefined;
    const spec = props?.spec as SpecChartProps["spec"];
    let table = props?.table !== undefined ? props.table : undefined;
    const data = props?.data as Array<Record<string, unknown>> | undefined;
    let height = typeof props?.height === "number" ? props.height : undefined;

    // 容错：如果第三个位置 table 实际上是纯数字（LLM 误传 SpecChart(title, spec, height)）
    // 已知代价：真实表名恰好是纯数字且落在 50..2000 区间时会被误判为高度——
    // 该形态在业务库中极罕见，换取对 LLM 参数错位的健壮性。
    if (typeof table === "number" || (typeof table === "string" && /^\d+$/.test(String(table).trim()))) {
      const num = Number(table);
      if (num >= 50 && num <= 2000) {
        if (height === undefined) height = num;
        table = undefined;
      }
    }

    return (
      <SpecChart
        title={title}
        spec={spec}
        table={table ? String(table) : undefined}
        data={data}
        height={height ?? 280}
      />
    );
  },
});

// 可选子类型声明（Phase 3 / T3.4 下沉至 def 层）：目录清单据此自动派生，
// 新增多 variant 组件零 index 改动
export const SpecChartVariants = CHART_TYPES;
