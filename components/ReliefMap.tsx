"use client";

import Link from "next/link";
import type { Shape } from "@/lib/relief";
import type { Level, Valley } from "@/lib/valleys";
import { LEVEL_HEX } from "./Level";

// The Kalash valleys are small neighbours, so their names stand beside them.
const NUDGE: Partial<Record<Valley, { dx: number; dy: number; anchor: "start" | "end" }>> = {
  Bumburet: { dx: 78, dy: -8, anchor: "start" },
  Rumbur: { dx: 74, dy: -4, anchor: "start" },
  Birir: { dx: 54, dy: 30, anchor: "start" },
  Reshun: { dx: -52, dy: 8, anchor: "end" },
};

/** The terrain of Chitral with the land that drains into each valley. The list beside it carries the same facts as text. */
export default function ReliefMap({ width, height, shapes, levels, active, onActive, focus, points = [] }: {
  width: number; height: number; shapes: Shape[];
  levels?: Record<Valley, Level>;
  active?: Valley | null; onActive?: (valley: Valley | null) => void;
  /** Show only the surroundings of this valley. */
  focus?: Valley;
  points?: { id: string; x: number; y: number; r: number }[];
}) {
  let view = [0, 0, width, height];
  if (focus) {
    const [x0, y0, x1, y1] = shapes.find((s) => s.id === focus)!.box;
    const w = Math.min(width, Math.max(440, (x1 - x0) * 1.35, (y1 - y0) * 1.35 * 1.35)), h = w / 1.35;
    view = [Math.min(Math.max(0, (x0 + x1 - w) / 2), width - w), Math.min(Math.max(0, (y0 + y1 - h) / 2), height - h), w, h];
  }
  const zoom = width / view[2];
  return (
    <svg viewBox={view.join(" ")} className="block h-auto w-full rounded-xl bg-milk" aria-hidden="true">
      <image href="/relief.webp" width={width} height={height} preserveAspectRatio="none" />
      {/* everything outside the eight valleys steps back */}
      <path d={`M0 0H${width}V${height}H0Z${shapes.filter((s) => !focus || s.id === focus).map((s) => s.path).join("")}`} fillRule="evenodd" fill="#f6f8f7" fillOpacity={0.55} />
      {shapes.map((s) => {
        const level = levels?.[s.id];
        const on = active === s.id || focus === s.id;
        const dim = focus && !on;
        const shape = (
          <path
            d={s.path}
            fill={level ? LEVEL_HEX[level] : "#0f4c5c"}
            fillOpacity={dim ? 0 : level === "Low" ? (on ? 0.65 : 0.42) : level ? (on ? 0.76 : 0.68) : 0.18}
            stroke={on ? "#10252b" : "#0f4c5c"}
            strokeOpacity={dim ? 0.35 : 1}
            strokeWidth={(on ? 5 : 2.5) / zoom}
            strokeLinejoin="round"
          />
        );
        return onActive ? (
          <Link key={s.id} href={`/valley/${s.id.toLowerCase()}`} tabIndex={-1} onMouseEnter={() => onActive(s.id)} onMouseLeave={() => onActive(null)}>{shape}</Link>
        ) : <g key={s.id}>{shape}</g>;
      })}
      {points.map((p) => <circle key={p.id} cx={p.x} cy={p.y} r={p.r} fill="#0a3641" stroke="#fff" strokeWidth={2.5} />)}
      {!points.length && shapes.filter((s) => !focus || s.id === focus).map((s) => {
        const n = NUDGE[s.id];
        return (
          <text key={s.id} x={s.label[0] + (n?.dx ?? 0)} y={s.label[1] + (n?.dy ?? 10)} textAnchor={n?.anchor ?? "middle"} className="pointer-events-none"
            fontSize={34 / Math.sqrt(zoom)} fontWeight={700} fill="#10252b" stroke="#fff" strokeWidth={8 / Math.sqrt(zoom)} strokeLinejoin="round" paintOrder="stroke">
            {s.id}
          </text>
        );
      })}
    </svg>
  );
}
