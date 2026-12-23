"use client";

import Link from "next/link";
import { useState } from "react";
import type { Shape } from "@/lib/relief";
import { LEVEL_MEANING } from "@/lib/text";
import { LEVELS, type Level, type Valley } from "@/lib/valleys";
import { LevelBadge, LevelStrip } from "./Level";
import ReliefMap from "./ReliefMap";

export type BoardRow = { id: Valley; district: string; level: Level; chance: string; days: { date: string; level: Level }[]; ahead: string };

/** The eight valleys as a list and on the terrain. Pointing at one marks it in the other. */
export default function TodayBoard({ rows, map, children }: { rows: BoardRow[]; map: { width: number; height: number; shapes: Shape[] }; children: React.ReactNode }) {
  const [active, setActive] = useState<Valley | null>(null);
  const levels = Object.fromEntries(rows.map((r) => [r.id, r.level])) as Record<Valley, Level>;
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
      <div>{children}</div>
      <div className="lg:row-span-2">
        <figure>
          <ReliefMap {...map} levels={levels} active={active} onActive={setActive} />
          <figcaption className="mt-2 text-sm text-soft">The land that drains into each valley, on the terrain of Chitral. Choose a valley to open it.</figcaption>
        </figure>
        <dl className="mt-6 hidden gap-3 lg:grid">
          {LEVELS.map((l) => <div key={l} className="grid grid-cols-[7rem_1fr] items-baseline gap-3"><dt><LevelBadge level={l} /></dt><dd className="text-base">{LEVEL_MEANING[l]}</dd></div>)}
        </dl>
      </div>
      <div>
        <ul className="border-t border-line">
          {rows.map((r) => (
            <li key={r.id} className="border-b border-line">
              <Link
                href={`/valley/${r.id.toLowerCase()}`}
                onMouseEnter={() => setActive(r.id)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(r.id)} onBlur={() => setActive(null)}
                className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-2 py-2 ${active === r.id ? "bg-milk/70" : ""}`}
              >
                <span>
                  <span className="block font-semibold">{r.id}</span>
                  <span className="block text-sm text-soft">{r.district}</span>
                </span>
                <LevelStrip days={r.days} />
                <span className="w-24"><LevelBadge level={r.level} /></span>
                <span className="sr-only">{r.ahead}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-soft">Each bar is one day, starting today. Taller bars mean a higher level.</p>
      </div>
    </div>
  );
}
