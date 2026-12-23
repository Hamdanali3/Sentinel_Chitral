import { parseCsv } from "./csv";
import { addDays, HISTORY_DAYS, predict, type Day, type Model } from "./engine";
import { isValley, LEVELS, VALLEYS, type Level, type Valley } from "./valleys";

/** Runs the model on a file someone supplies, and scores it when the file says on which days it flooded. */
export const MAX_ROWS = 20_000;

const COLUMNS = {
  date: ["date", "day"],
  valley: ["valley", "site", "location"],
  rain: ["rain_mm", "rain", "rainfall_mm", "rainfall", "precipitation_mm", "precipitation"],
  temp: ["temp_mean_c", "temp_c", "temperature_c", "temperature", "temp", "mean_temp"],
  flood: ["flood", "flooded", "event", "label"],
} as const;

export type ResultRow = { date: string; valley: Valley; chance: number; level: Level; timesUsual: number; flood: boolean | null };
export type Report = {
  rows: ResultRow[];
  problems: string[];
  /** Days completed with archive weather because the file starts without 30 days of history. */
  filledFromArchive: number;
  score: null | {
    floods: number; calmDays: number;
    /** How often a flood day ranks above a calm day; 0.5 is guessing. Null when the file has only one kind of day. */
    auc: number | null;
    levels: { level: Exclude<Level, "Low">; caught: number; falseAlarms: number }[];
  };
};

const YES = new Set(["1", "yes", "true", "y"]), NO = new Set(["0", "no", "false", "n"]);
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

export function auc(rows: { flood: boolean | null; chance: number }[]): number | null {
  const floods = rows.filter((r) => r.flood === true), calm = rows.filter((r) => r.flood === false).map((r) => r.chance).sort((a, b) => a - b);
  if (!floods.length || !calm.length) return null;
  const below = (v: number, inclusive: boolean) => {
    let lo = 0, hi = calm.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (calm[mid] < v || (inclusive && calm[mid] === v)) lo = mid + 1; else hi = mid;
    }
    return lo;
  };
  return floods.reduce((t, r) => t + (below(r.chance, false) + below(r.chance, true)) / 2, 0) / floods.length / calm.length;
}

export async function evaluate(text: string, model: Model, archive: (valley: Valley) => Promise<Day[]>): Promise<Report> {
  const raw = parseCsv(text);
  if (!raw.length) throw new Error("The file has no rows. It needs a heading line and at least one day.");
  if (raw.length > MAX_ROWS) throw new Error(`The file has ${raw.length} rows. The limit is ${MAX_ROWS}.`);
  const find = (names: readonly string[]) => names.find((n) => n in raw[0]);
  const column = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, find(names)])) as Record<keyof typeof COLUMNS, string | undefined>;
  const missing = (["date", "valley", "rain", "temp"] as const).filter((k) => !column[k]).map((k) => COLUMNS[k][0]);
  if (missing.length) throw new Error(`The file is missing ${missing.length === 1 ? "this column" : "these columns"}: ${missing.join(", ")}.`);

  const problems: string[] = [];
  const byValley = new Map<Valley, Map<string, Day & { flood: boolean | null }>>();
  let skipped = 0;
  const skip = (line: number, why: string) => { if (++skipped <= 5) problems.push(`Line ${line} was left out: ${why}.`); };
  raw.forEach((r, i) => {
    const line = i + 2, date = r[column.date!], name = r[column.valley!], rain = Number(r[column.rain!]), temp = Number(r[column.temp!]);
    const valley = VALLEYS.find((v) => v.toLowerCase() === name?.toLowerCase());
    if (!validDate(date)) return skip(line, `"${date}" is not a date like 2024-07-31`);
    if (!isValley(valley)) return skip(line, `"${name}" is not one of the eight valleys`);
    if (r[column.rain!] === "" || !(rain >= 0 && rain <= 1000)) return skip(line, "rain must be a number from 0 to 1000 mm");
    if (r[column.temp!] === "" || !(temp >= -70 && temp <= 60)) return skip(line, "temperature must be a number from -70 to 60 degrees");
    const mark = column.flood ? r[column.flood].toLowerCase() : "";
    const flood = YES.has(mark) ? true : NO.has(mark) ? false : null;
    const days = byValley.get(valley) ?? new Map();
    if (days.has(date)) return skip(line, `${valley} already has a row for ${date}`);
    days.set(date, { date, rain, temp, flood });
    byValley.set(valley, days);
  });
  if (skipped > 5) problems.push(`${skipped - 5} more lines were left out for similar reasons.`);

  const rows: ResultRow[] = [];
  let filledFromArchive = 0, tooShort = 0;
  for (const [valley, given] of byValley) {
    const known = new Map((await archive(valley)).map((d) => [d.date, d]));
    const at = (date: string): Day | undefined => given.get(date) ?? known.get(date);
    const used = new Set<string>(), ready = new Map<string, ResultRow>();
    for (const date of [...given.keys()].sort()) {
      if (ready.has(date)) continue;
      // run forward from this day for as long as the weather is unbroken, starting 29 days earlier
      const run: Day[] = [];
      for (let d = addDays(date, 1 - HISTORY_DAYS); at(d); d = addDays(d, 1)) {
        run.push(at(d)!);
        if (d > date && !given.has(d) && !given.has(addDays(d, HISTORY_DAYS - 1))) break;
      }
      if (run.length < HISTORY_DAYS) { tooShort++; continue; }
      const last = run.findLast((d) => given.has(d.date))!.date;
      run.forEach((d) => { if (d.date < last && !given.has(d.date)) used.add(d.date); });
      for (const p of predict(run, model, model.normals[valley])) {
        const own = given.get(p.date);
        if (own && !ready.has(p.date)) ready.set(p.date, { date: p.date, valley, chance: p.chance, level: p.level, timesUsual: p.timesUsual, flood: own.flood });
      }
    }
    filledFromArchive += used.size;
    rows.push(...ready.values());
  }
  if (tooShort) problems.push(`${tooShort} ${tooShort === 1 ? "day has" : "days have"} no result: the model needs the 30 days of weather before a day, and neither the file nor the archive has them.`);
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.valley.localeCompare(b.valley));

  const labelled = rows.filter((r) => r.flood !== null);
  const score = labelled.some((r) => r.flood) ? {
    floods: labelled.filter((r) => r.flood).length,
    calmDays: labelled.filter((r) => !r.flood).length,
    auc: auc(labelled),
    levels: (["Watch", "Warning", "Danger"] as const).map((level) => {
      const flagged = labelled.filter((r) => LEVELS.indexOf(r.level) >= LEVELS.indexOf(level));
      return { level, caught: flagged.filter((r) => r.flood).length, falseAlarms: flagged.filter((r) => !r.flood).length };
    }),
  } : null;
  return { rows, problems, filledFromArchive, score };
}
