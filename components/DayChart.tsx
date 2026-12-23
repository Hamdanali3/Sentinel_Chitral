"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Level } from "@/lib/valleys";
import { RAREST } from "@/lib/text";
import { LEVEL_HEX } from "./Level";

export type ChartDay = { date: string; label: string; chance: number; chanceText: string; level: Level; rain: number; temp: number; usual: number };

const INK = "#10252b", SOFT = "#49626a", GRID = "#dfe7e6", RIVER = "#2f7f9e";
const short = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const tick = { fill: SOFT, fontSize: 13 };

const NOTE: Record<Kind, (d: ChartDay) => string> = {
  chance: (d) => `${d.level}, ${d.chanceText}`,
  rain: (d) => `${d.rain.toFixed(1)} mm`,
  temp: (d) => `${d.temp.toFixed(1)} °C, usually ${d.usual.toFixed(1)} °C`,
};
type Kind = "chance" | "rain" | "temp";

/** One measure over the past two weeks and the days ahead. The table under the charts carries the same numbers. */
export default function DayChart({ kind, days, today, thresholds }: { kind: Kind; days: ChartDay[]; today: string; thresholds?: Record<string, number> }) {
  const top = Math.ceil(Math.max(4, ...days.map((d) => d.rain)) / 4) * 4;
  if (kind === "rain" && days.every((d) => d.rain < 0.05)) return <p className="mt-3 text-soft">No rain was measured, and none is forecast.</p>;
  return (
    <div className={kind === "chance" ? "h-72" : "h-52"} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={days} margin={{ top: 18, right: kind === "chance" ? 64 : 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="date" tickFormatter={short} tick={tick} tickLine={false} axisLine={{ stroke: SOFT }} minTickGap={34} padding={{ left: 14, right: 14 }} />
          {kind === "chance" ? (
            <YAxis scale="log" domain={[RAREST, 0.1]} allowDataOverflow ticks={[1e-4, 1e-3, 1e-2, 1e-1]} width={88} tick={tick} tickLine={false} axisLine={false}
              tickFormatter={(v: number) => `1 in ${Math.round(1 / v).toLocaleString("en-GB")}`} />
          ) : (
            <YAxis width={48} tick={tick} tickLine={false} axisLine={false} allowDecimals={false} domain={kind === "rain" ? [0, top] : ["auto", "auto"]} ticks={kind === "rain" ? [0, top / 4, top / 2, (top * 3) / 4, top] : undefined} unit={kind === "temp" ? "°" : ""} />
          )}
          <Tooltip cursor={{ stroke: SOFT, strokeWidth: 1, fill: "transparent" }} isAnimationActive={false}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload as ChartDay | undefined;
              return active && d ? <div className="rounded-md border border-line bg-white px-3 py-2 text-base shadow-md"><p className="font-semibold">{d.label}</p><p>{NOTE[kind](d)}</p></div> : null;
            }} />
          {thresholds && Object.entries(thresholds).map(([level, value]) => (
            <ReferenceLine key={level} y={value} stroke={LEVEL_HEX[level as Level]} strokeWidth={1.5} label={{ value: level, position: "right", fill: INK, fontSize: 13 }} />
          ))}
          <ReferenceLine x={today} stroke={INK} strokeDasharray="3 3" label={{ value: "Today", position: "top", fill: INK, fontSize: 13 }} />
          {kind === "rain" && <Bar dataKey="rain" fill={RIVER} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />}
          {kind === "temp" && <Line dataKey="usual" stroke={SOFT} strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />}
          {kind === "temp" && <Line dataKey="temp" stroke={RIVER} strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />}
          {kind === "chance" && (
            <Line dataKey={(d: ChartDay) => Math.max(d.chance, RAREST)} stroke={SOFT} strokeWidth={1.5} isAnimationActive={false} activeDot={{ r: 6, fill: INK }}
              dot={({ cx, cy, payload, index }) => <circle key={index} cx={cx} cy={cy} r={4.5} fill={LEVEL_HEX[(payload as ChartDay).level]} stroke="#fff" strokeWidth={1.5} />} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
