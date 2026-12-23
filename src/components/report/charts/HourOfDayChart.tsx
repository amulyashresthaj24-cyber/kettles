"use client";

import { useAnalog } from "@/lib/use-analog";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { TimeBucket } from "@/lib/report/data";
import { TICK_STYLE, GRID_STROKE, CURSOR_FILL, SEGMENTS, hoursTick, DurationTooltip } from "./chart-theme";

interface HourOfDayChartProps {
  data: TimeBucket[]; // 24 buckets, midnight → 11pm
  height?: number;
}

/** "When you work" — tracked time by session start hour. */
export function HourOfDayChart({ data, height = 180 }: HourOfDayChartProps) {
  const analog = useAnalog();
  const chartData = data.map((b) => ({ label: b.label, Tracked: b.seconds }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -16 }} barCategoryGap="18%">
        <CartesianGrid stroke={GRID_STROKE} vertical={false} />
        <XAxis
          dataKey="label"
          tick={TICK_STYLE}
          tickLine={false}
          axisLine={{ stroke: GRID_STROKE }}
          interval={2}
        />
        <YAxis
          tick={TICK_STYLE}
          tickLine={false}
          axisLine={false}
          tickFormatter={hoursTick}
          width={48}
        />
        <Tooltip content={<DurationTooltip analog={analog} />} cursor={CURSOR_FILL} />
        <Bar dataKey="Tracked" fill={analog ? SEGMENTS : "var(--accent)"} radius={analog ? 0 : [3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
