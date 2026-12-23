import "server-only";
import { cache } from "react";
import { getCorrections, getLiveFile, getModel, type Corrections } from "./data";
import { addDays, HISTORY_DAYS, predict, type Day, type Prediction } from "./engine";
import { LEVELS, VALLEYS, type Level, type Valley } from "./valleys";

/** The points the model was trained on (backend/pipeline/config.py), as longitude and latitude. */
const POINTS: Record<Valley, [number, number]> = {
  Bumburet: [71.62, 35.7], Rumbur: [71.62, 35.83], Birir: [71.68, 35.62], Reshun: [72.193, 36.127],
  Mastuj: [72.388, 35.995], Yarkhun: [73.08, 36.654], Torkhow: [72.303, 36.527], Golain: [72.128, 35.946],
};
const RAIN_ABOVE_C = 1;
const PAKISTAN = 5 * 3_600_000;
const PAST_DAYS = 14;

export type OutlookDay = Prediction & { rain: number; temp: number; observed: boolean };
export type ValleyOutlook = { id: Valley; today: OutlookDay; days: OutlookDay[]; peak: OutlookDay };
export type Outlook = {
  today: string;
  /** Where the days after the last observation come from. */
  source: "live" | "bundled";
  /** When the live forecast was read, or when the bundled one was made, ISO time. */
  updated: string;
  observedUntil: string;
  valleys: ValleyOutlook[];
};

export const pakistanToday = () => new Date(Date.now() + PAKISTAN).toISOString().slice(0, 10);
export const higher = (a: Level, b: Level) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);

type Hourly = { time: number[]; temperature_2m: (number | null)[]; precipitation: (number | null)[] };

/** Hourly forecast to Pakistan days, on the same footing as the training data (see backend/pipeline/fetch_live.py). */
function toDays(hourly: Hourly, fix: Corrections[string]): Day[] {
  const byDay = new Map<string, { rain: number; temp: number; hours: number }>();
  hourly.time.forEach((seconds, i) => {
    const t = hourly.temperature_2m[i], p = hourly.precipitation[i];
    if (t === null || p === null) return;
    const month = new Date(seconds * 1000).getUTCMonth();
    const temp = t + fix.temp_add[month];
    const date = new Date(seconds * 1000 + PAKISTAN).toISOString().slice(0, 10);
    const day = byDay.get(date) ?? { rain: 0, temp: 0, hours: 0 };
    if (temp > RAIN_ABOVE_C) day.rain += Math.max(p, 0) * fix.rain_factor[month];
    day.temp += temp;
    day.hours++;
    byDay.set(date, day);
  });
  return [...byDay].filter(([, d]) => d.hours === 24).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, d]) => ({ date, rain: d.rain, temp: d.temp / d.hours }));
}

/** The newest ECMWF forecast from Open-Meteo, or null when it cannot be reached. */
async function fetchForecast(): Promise<{ read: string; days: Record<Valley, Day[]> } | null> {
  const list = (pick: 0 | 1) => VALLEYS.map((v) => POINTS[v][pick]).join(",");
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${list(1)}&longitude=${list(0)}` +
    `&elevation=${VALLEYS.map(() => "nan").join(",")}&hourly=temperature_2m,precipitation&models=ecmwf_ifs025` +
    `&cell_selection=nearest&past_days=60&forecast_days=14&timeformat=unixtime&timezone=GMT`;
  try {
    const response = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
    const places = (await response.json()) as { hourly: Hourly }[];
    const fixes = await getCorrections();
    // the reply may come from the cache, so its own date says when it was read
    const read = new Date(response.headers.get("date") ?? Date.now()).toISOString();
    return { read, days: Object.fromEntries(VALLEYS.map((v, i) => [v, toDays(places[i].hourly, fixes[v])])) as Record<Valley, Day[]> };
  } catch (error) {
    console.warn("[live] forecast not reachable, using the bundled one:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** Current level and outlook for every valley, or null when no forecast covers today. Never a made-up value. */
export const getOutlook = cache(async (): Promise<Outlook | null> => {
  const [model, file, forecast] = await Promise.all([getModel(), getLiveFile(), fetchForecast()]);
  const today = pakistanToday();
  const build = (days: Day[], valley: Valley): ValleyOutlook | null => {
    const weather = new Map(days.map((d) => [d.date, d]));
    const all = predict(days, model, model.normals[valley])
      .filter((p) => p.date >= addDays(today, -PAST_DAYS))
      .map((p) => ({ ...p, rain: weather.get(p.date)!.rain, temp: weather.get(p.date)!.temp, observed: p.date <= file.observedUntil }));
    const now = all.find((p) => p.date === today);
    if (!now) return null;
    const ahead = all.filter((p) => p.date >= today);
    return { id: valley, today: now, days: all, peak: ahead.reduce((a, b) => (b.chance > a.chance ? b : a)) };
  };
  const collect = (daysOf: (v: Valley) => Day[], source: Outlook["source"], updated: string): Outlook | null => {
    const valleys = VALLEYS.map((v) => build(daysOf(v), v));
    return valleys.every((v) => v !== null) ? { today, source, updated, observedUntil: file.observedUntil, valleys } : null;
  };
  const bundled = (v: Valley): Day[] =>
    file.valleys[v].dates.map((date, i) => ({ date, rain: file.valleys[v].rain_mm[i], temp: file.valleys[v].temp_mean_c[i] }));

  if (forecast) {
    const joined = (v: Valley) => {
      const observed = bundled(v).filter((d) => d.date <= file.observedUntil);
      const later = forecast.days[v].filter((d) => d.date > file.observedUntil);
      // an old bundle leaves a gap before the forecast begins; the forecast archive then covers the history itself
      const follows = later[0]?.date === addDays(file.observedUntil, 1) && observed.length >= HISTORY_DAYS;
      return follows ? [...observed, ...later] : forecast.days[v];
    };
    const live = collect(joined, "live", forecast.read);
    if (live) return live;
  }
  return collect(bundled, "bundled", file.forecastRun);
});
