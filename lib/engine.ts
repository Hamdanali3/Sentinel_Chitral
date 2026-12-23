import type { Level } from "./valleys";

/**
 * The flood model. It repeats backend/pipeline/features.py step for step, so the website, the Python API and the
 * published test results all come from the same calculation. tests/engine.test.ts checks that they agree.
 */
export type Normals = { temp_by_day: number[]; rain_2d_heavy_mm: number; rain_30d_mean_mm: number };
export type Model = {
  features: string[];
  mean: number[];
  scale: number[];
  coef: number[];
  intercept: number;
  thresholds: Record<Exclude<Level, "Low">, number>;
  averageDay: number;
  warmCap: number;
  normals: Record<string, Normals>;
  trainedOn: [string, string];
};

/** One day of weather. Dates are Pakistan calendar days, YYYY-MM-DD, with no gaps between rows. */
export type Day = { date: string; rain: number; temp: number };

export type Prediction = {
  date: string;
  /** Chance of a documented flood in this valley on this day, 0 to 1. */
  chance: number;
  level: Level;
  /** How many times the chance on an average day of the year. */
  timesUsual: number;
  rain2d: number;
  rain30d: number;
  /** How much warmer than usual the past week was, in degrees. Negative when cooler. */
  warmer: number;
  /** What moved the result, as multipliers on the odds compared with an average day. */
  effects: { season: number; rain: number; wetGround: number; warmth: number };
};

export const HISTORY_DAYS = 30;

export function dayOfYear(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function levelFor(chance: number, thresholds: Model["thresholds"]): Level {
  if (chance >= thresholds.Danger) return "Danger";
  if (chance >= thresholds.Warning) return "Warning";
  if (chance >= thresholds.Watch) return "Watch";
  return "Low";
}

/** Predict every day that has 30 days of weather behind it (itself included). */
export function predict(days: Day[], model: Model, normal: Normals): Prediction[] {
  const usual = days.map((d) => normal.temp_by_day[Math.min(dayOfYear(d.date), 365) - 1]);
  const sum = (end: number, count: number, value: (i: number) => number) => {
    let total = 0;
    for (let i = end - count + 1; i <= end; i++) total += value(i);
    return total;
  };
  const out: Prediction[] = [];
  for (let i = HISTORY_DAYS - 1; i < days.length; i++) {
    const angle = (2 * Math.PI * dayOfYear(days[i].date)) / 365.25;
    const rain2d = Math.max(0, sum(i, 2, (k) => days[k].rain));
    const rain30d = Math.max(0, sum(i, 30, (k) => days[k].rain));
    const warmer = sum(i, 7, (k) => days[k].temp - usual[k]) / 7;
    const warm = Math.min(Math.max(warmer, 0), model.warmCap);
    const rainNow = Math.log1p((5 * rain2d) / normal.rain_2d_heavy_mm);
    const inputs = [
      Math.sin(angle),
      Math.cos(angle),
      Math.log1p(sum(i, 30, (k) => Math.max(days[k].temp, 0))),
      rainNow,
      Math.log1p(rain30d / normal.rain_30d_mean_mm),
      warm,
      warm * rainNow,
    ];
    const part = inputs.map((x, k) => (model.coef[k] * (x - model.mean[k])) / model.scale[k]);
    const chance = 1 / (1 + Math.exp(-(model.intercept + part.reduce((a, b) => a + b, 0))));
    out.push({
      date: days[i].date,
      chance,
      level: levelFor(chance, model.thresholds),
      timesUsual: chance / model.averageDay,
      rain2d,
      rain30d,
      warmer,
      effects: {
        season: Math.exp(part[0] + part[1] + part[2]),
        rain: Math.exp(part[3]),
        wetGround: Math.exp(part[4]),
        warmth: Math.exp(part[5] + part[6]),
      },
    });
  }
  return out;
}

const FRESH_HOURS = 36;
/** Whether a forecast is new enough to alert people without a person checking it first. */
export const isFresh = (made: string, now = Date.now()) => Math.abs(now - Date.parse(made)) <= FRESH_HOURS * 3_600_000;
