import { LEVELS, type Level } from "@/lib/valleys";

const MARK: Record<Level, string> = { Low: "fill-low", Watch: "fill-watch", Warning: "fill-warning", Danger: "fill-danger" };
export const LEVEL_HEX: Record<Level, string> = { Low: "#5e8c87", Watch: "#d9a400", Warning: "#d9630a", Danger: "#b3182a" };
const TINT: Record<Level, string> = {
  Low: "bg-low-tint text-low-ink",
  Watch: "bg-watch-tint text-watch-ink",
  Warning: "bg-warning-tint text-warning-ink",
  Danger: "bg-danger-tint text-danger-ink",
};
export const tint = (level: Level) => TINT[level];

/** Four rising bars, filled up to the level, so the level reads without colour. */
export function LevelIcon({ level, className = "size-5" }: { level: Level; className?: string }) {
  const filled = LEVELS.indexOf(level);
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden="true">
      {LEVELS.map((l, i) => (
        <rect key={l} x={1 + i * 4.75} width={3.6} y={14 - i * 4} height={5 + i * 4} rx={1} className={i <= filled ? MARK[level] : "fill-current opacity-20"} />
      ))}
    </svg>
  );
}

export function LevelBadge({ level, large = false }: { level: Level; large?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md font-semibold ${TINT[level]} ${large ? "px-3 py-1.5 text-xl" : "px-2 py-0.5 text-base"}`}>
      <LevelIcon level={level} className={large ? "size-6" : "size-4"} />
      {level}
    </span>
  );
}

/** One small bar per day. Height and colour both show the level; the first bar is today. */
export function LevelStrip({ days }: { days: { date: string; level: Level }[] }) {
  return (
    <svg viewBox={`0 0 ${days.length * 8} 24`} className="h-6 w-28 sm:w-32" preserveAspectRatio="none" aria-hidden="true">
      {days.map((d, i) => {
        const h = 6 + LEVELS.indexOf(d.level) * 6;
        return <rect key={d.date} x={i * 8} y={24 - h} width={6} height={h} rx={1.5} className={MARK[d.level]} />;
      })}
    </svg>
  );
}
