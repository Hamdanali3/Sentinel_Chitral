import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { parseCsv } from "./csv";
import type { Day, Model } from "./engine";
import { isValley, type Level, type Valley } from "./valleys";

/** Real data files made by backend/pipeline. next.config.ts makes sure they are deployed with the server code. */
const read = (...parts: string[]) => readFile(path.join(process.cwd(), "data", ...parts), "utf8");
const json = async <T>(name: string) => JSON.parse(await read(name)) as T;

const once = <T>(load: () => Promise<T>) => {
  let value: Promise<T> | undefined;
  return () => (value ??= load().catch((error) => { value = undefined; throw error; }));
};

export type LevelResult = {
  floodsCaught: number; floods: number; alertDaysPct: number; alertDaysSummerPct: number; timesMoreLikely: number | null;
};
type Period = { from: string; to: string; siteDays: number; floods: number };
type Scores = { auc: number; aucSummer: number; averagePrecision: number };
export type Metrics = {
  split: { rule: string; testStart: string; train: Period; test: Period };
  crossValidation: { auc: number; levels: Record<string, LevelResult> };
  forwardCheck: { from: string; to: string; floods: number; auc: number; aucSummer: number; seasonAuc: number; seasonAucSummer: number };
  test: Scores & { aucRange: [number, number]; brier: number; levels: Record<string, LevelResult> };
  yardsticks: { season: Scores; rain: Scores };
  plainAccuracyIfAlwaysNoFlood: number;
  reliability: { predicted: string; days: number; meanPredictedPct: number; observedPct: number }[];
  testFloods: { date: string; site: string; chance: number; level: Level }[];
  firstVersion: Scores;
};
export type LiveCheck = { from: string; to: string; floods: number; auc: number; levels: Record<string, LevelResult> };
export type Lake = {
  id: string; valley: Valley; lon: number; lat: number; elevation: number;
  areaKm2: Record<string, number>; images: Record<string, number>; outline: [number, number][];
};
export type CatchmentInfo = {
  id: Valley; areaKm2: number; meanElevation: number; maxElevation: number; mouthElevation: number;
  above4000Pct: number; meanSlope: number; mouth: [number, number]; centre: [number, number];
};
export type Catchments = {
  type: "FeatureCollection";
  view: [number, number, number, number];
  features: { type: "Feature"; id: Valley; properties: CatchmentInfo; geometry: { type: "Polygon"; coordinates: [number, number][][] } }[];
};
export type FloodEvent = {
  date: string; site: string; valley: Valley | null; kind: string; precision: "exact" | "derived" | "approx";
  usedForModel: boolean; summary: string; source: string; url: string;
};
export type LiveFile = {
  forecastRun: string; observedUntil: string;
  valleys: Record<Valley, { dates: string[]; rain_mm: number[]; temp_mean_c: number[]; temp_max_c: number[]; temp_min_c: number[] }>;
};
export type Corrections = Record<string, { temp_add: number[]; rain_factor: number[] }>;

export const getModel = once(() => json<Model>("model.json"));
export const getMetrics = once(() => json<Metrics>("metrics.json"));
export const getLiveCheck = once(() => json<LiveCheck>("live-check.json"));
export const getLakes = once(() => json<{ years: [number, number]; lakes: Lake[] }>("lakes.json"));
export const getCatchments = once(() => json<Catchments>("catchments.json"));
export const getLiveFile = once(() => json<LiveFile>("live.json"));
export const getCorrections = once(() => json<Corrections>("live-corrections.json"));

export const getEvents = once(async (): Promise<FloodEvent[]> =>
  parseCsv(await read("events.csv")).map((r) => ({
    date: r.date, site: r.site, valley: isValley(r.site) ? r.site : null, kind: r.kind,
    precision: r.date_precision as FloodEvent["precision"], usedForModel: r.used_for_model === "1",
    summary: r.summary, source: r.source, url: r.source_url,
  })),
);

export type WeatherDay = Day & { max: number; min: number };

/** Observed daily weather since 2 January 2000 for one valley. */
export const getWeather = cache(async (valley: Valley): Promise<WeatherDay[]> =>
  parseCsv(await read("weather", `${valley}.csv`)).map((r) => ({
    date: r.date, rain: Number(r.rain_mm), temp: Number(r.temp_mean_c), max: Number(r.temp_max_c), min: Number(r.temp_min_c),
  })),
);
