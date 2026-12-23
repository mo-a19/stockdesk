"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** `value` only sets the height. The exact amount is `text`, written on the server from whole cents. */
export type ChartPoint = { key: string; label: string; value: number; text: string };

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const tick = { fill: "var(--muted-foreground)", fontSize: 12 };
const margin = { top: 8, right: 8, bottom: 0, left: 0 };

type TipProps = { active?: boolean; payload?: readonly { payload?: ChartPoint }[] };

function Tip({ active, payload }: TipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 shadow-md">
      <p className="font-semibold">{point.text}</p>
      <p className="text-sm text-muted-foreground">{point.label}</p>
    </div>
  );
}

const shared = (data: ChartPoint[]) => (
  <>
    <CartesianGrid vertical={false} stroke="var(--border)" />
    <XAxis
      dataKey="key"
      tickFormatter={(key: string) => data.find((point) => point.key === key)?.label.split(/,| to /)[0] ?? ""}
      tick={tick}
      tickLine={false}
      axisLine={{ stroke: "var(--border)" }}
      minTickGap={28}
    />
    <YAxis
      tickFormatter={(value: number) => compact.format(value)}
      tick={tick}
      tickLine={false}
      axisLine={false}
      width={44}
      domain={[0, "auto"]}
    />
  </>
);

export function LineOverTime({ data, name }: { data: ChartPoint[]; name: string }) {
  return (
    <div className="h-64 w-full px-2 py-4 sm:px-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={margin} title={name}>
          {shared(data)}
          <Tooltip content={<Tip />} cursor={{ stroke: "var(--muted-foreground)" }} />
          <Area
            dataKey="value"
            name={name}
            type="linear"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.1}
            activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ColumnsOverTime({ data, name }: { data: ChartPoint[]; name: string }) {
  return (
    <div className="h-64 w-full px-2 py-4 sm:px-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={margin} title={name}>
          {shared(data)}
          <Tooltip content={<Tip />} cursor={{ fill: "var(--muted)" }} />
          <Bar
            dataKey="value"
            name={name}
            fill="var(--chart-1)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
