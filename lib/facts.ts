import "server-only";
import { lakeChange } from "./lakes";
import { getCatchments, getEvents, getLakes, getLiveCheck, getMetrics, getModel, getWeather, type FloodEvent } from "./data";
import { predict } from "./engine";
import { getOutlook } from "./live";
import { comparedToAverage, EMERGENCY, eventDate, fullDate, LEVEL_ADVICE, LEVEL_MEANING, chanceText, OUTBURST_SIGNS, reasons } from "./text";
import { LEVELS, PLACES, VALLEYS, type Valley } from "./valleys";

/** Everything the assistant may state about the project, as plain JSON. The n8n agent reads it through /api/facts. */
export const TOPICS = ["outlook", "valley", "floods", "replay", "lakes", "accuracy", "safety"] as const;
export type Topic = (typeof TOPICS)[number];
export type FactQuery = { valley?: Valley; date?: string; year?: string };

export class FactError extends Error {}

const say = (p: { date: string; level: string; chance: number; timesUsual: number }) => ({
  date: p.date, level: p.level, chance: chanceText(p.chance), comparedWith: comparedToAverage(p.timesUsual),
});
const flood = (e: FloodEvent) => ({
  date: eventDate(e.date), place: e.site, kind: e.kind, what: e.summary, source: e.source, link: e.url || undefined,
  dateCertain: e.precision === "exact",
});

async function outlook() {
  const o = await getOutlook();
  if (!o) throw new FactError("No weather forecast covers today, so there is no risk level right now. Do not guess one.");
  return {
    today: o.today, forecastUpdated: o.updated, observedWeatherUntil: o.observedUntil,
    levels: LEVEL_MEANING,
    valleys: o.valleys.map((v) => ({ valley: v.id, district: PLACES[v.id].district, today: say(v.today), highestAhead: say(v.peak), lastForecastDay: v.days.at(-1)!.date })),
  };
}

async function valley(id: Valley) {
  const [o, map, events, lakes] = await Promise.all([getOutlook(), getCatchments(), getEvents(), getLakes()]);
  const now = o?.valleys.find((v) => v.id === id);
  const land = map.features.find((f) => f.id === id)!.properties;
  return {
    valley: id, covers: PLACES[id].covers, district: PLACES[id].district,
    now: now ? {
      today: { ...say(now.today), because: reasons(now.today).map((r) => r.text), advice: LEVEL_ADVICE[now.today.level] },
      comingDays: now.days.filter((d) => d.date >= o!.today).map((d) => ({ ...say(d), rainMm: Number(d.rain.toFixed(1)), meanTemperatureC: Number(d.temp.toFixed(1)) })),
      forecastUpdated: o!.updated,
    } : "No forecast covers today. Do not guess a level.",
    land: { areaKm2: land.areaKm2, highestPointM: land.maxElevation, mouthM: land.mouthElevation, above4000mPercent: land.above4000Pct },
    highLakes: lakes.lakes.filter((l) => l.valley === id).length,
    recordedFloods: events.filter((e) => e.valley === id).map(flood),
  };
}

async function floods({ valley, year }: FactQuery) {
  const found = (await getEvents()).filter((e) => (!valley || e.valley === valley) && (!year || e.date.startsWith(year)));
  return {
    count: found.length, floods: found.map(flood),
    note: "These are the floods found in published reports. Small or remote floods are often missing, more so before 2010.",
  };
}

export async function replay(id: Valley, date: string) {
  const [model, metrics, weather, events] = await Promise.all([getModel(), getMetrics(), getWeather(id), getEvents()]);
  const at = weather.findIndex((d) => d.date === date);
  const p = at < 0 ? undefined : predict(weather.slice(Math.max(0, at - 29), at + 1), model, model.normals[id]).at(-1);
  if (!p) throw new FactError(`Observed weather runs from ${fullDate(weather[29].date)} to ${fullDate(weather.at(-1)!.date)}. Choose a day in that range.`);
  const { train, test } = metrics.split;
  return {
    valley: id, ...say(p), because: reasons(p).map((r) => r.text), rainThatDayMm: weather[at].rain, meanTemperatureC: weather[at].temp,
    floodRecorded: events.filter((e) => e.valley === id && e.date === date).map(flood),
    modelHadSeenThisDay: date >= train.from && date <= train.to
      ? "Yes. This day was in the training data, so it does not show how well the model predicts."
      : date >= test.from ? "No. This day was kept back for testing." : "No. The model was trained on days from 2010 onwards.",
  };
}

async function lakes({ valley }: FactQuery) {
  const { lakes, years } = await getLakes();
  return {
    measured: `Each August and September ${years[0]} to ${years[1]}, from Sentinel-2 images`,
    lakes: lakes.filter((l) => !valley || l.valley === valley).map((l) => ({
      id: l.id, valley: l.valley, elevationM: l.elevation, latitude: l.lat, longitude: l.lon, change: lakeChange(l).text,
      areaHectaresByYear: Object.fromEntries(Object.entries(l.areaKm2).map(([y, a]) => [y, Number((a * 100).toFixed(1))])),
    })),
    note: "Change compares the first and last three summers and is named only when it is clear. Small lakes seem to vary from year to year because of ice, silt and shadow. The model does not use lake size, and size alone does not say whether it will burst.",
  };
}

async function accuracy() {
  const [m, live] = await Promise.all([getMetrics(), getLiveCheck()]);
  const levels = (r: typeof m.test.levels) => Object.fromEntries(Object.entries(r).map(([k, v]) => [`${k} or higher`, `caught ${v.floodsCaught} of ${v.floods} floods, and was shown on ${v.alertDaysSummerPct}% of June to August days without a flood`]));
  return {
    method: "Logistic regression on season, melt, rain and warmth, trained on the oldest 80% of days and tested on the newest 20%.",
    training: { from: m.split.train.from, to: m.split.train.to, floods: m.split.train.floods },
    test: {
      from: m.split.test.from, to: m.split.test.to, floods: m.split.test.floods,
      rankingScore: `${m.test.auc} (0.5 is guessing, 1 is perfect)`, likelyRange: m.test.aucRange,
      juneToAugustOnly: m.test.aucSummer, levels: levels(m.test.levels),
    },
    onForecastWeather: { rankingScore: live.auc, levels: levels(live.levels) },
    comparedWith: { seasonAlone: m.yardsticks.season.auc, rainAlone: m.yardsticks.rain.auc },
    whyNotPercentCorrect: `Always saying "no flood" would be right on ${m.plainAccuracyIfAlwaysNoFlood}% of days and would warn nobody.`,
    limits: [
      "It cannot see a glacial lake about to burst. It only knows weather, melt and season.",
      "The weather data has a grid of about 25 km, so a cloudburst over one side valley can be missed.",
      "Bumburet and Rumbur share one rain cell.",
      "It does not cover landslides, avalanches or road conditions.",
      "Within the summer it separates flood days from calm days much less well than across the whole year.",
    ],
  };
}

const safety = () => ({ emergencyNumbers: EMERGENCY, signsOfAnOutburstFlood: OUTBURST_SIGNS, adviceByLevel: LEVEL_ADVICE, levels: LEVELS });

export async function getFacts(topic: Topic, query: FactQuery) {
  const need = (): Valley => {
    if (!query.valley) throw new FactError(`Name one of the valleys: ${VALLEYS.join(", ")}.`);
    return query.valley;
  };
  switch (topic) {
    case "outlook": return outlook();
    case "valley": return valley(need());
    case "floods": return floods(query);
    case "lakes": return lakes(query);
    case "accuracy": return accuracy();
    case "safety": return safety();
    case "replay":
      if (!query.date) throw new FactError("Give a date like 2024-07-31.");
      return replay(need(), query.date);
  }
}
