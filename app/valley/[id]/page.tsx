import { ArrowDown, ArrowUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DayChart, { type ChartDay } from "@/components/DayChart";
import { LevelBadge } from "@/components/Level";
import ReliefMap from "@/components/ReliefMap";
import ReplayForm from "@/components/ReplayForm";
import { getCatchments, getEvents, getLakes, getModel, getWeather } from "@/lib/data";
import { dayOfYear } from "@/lib/engine";
import { getOutlook } from "@/lib/live";
import { getRelief } from "@/lib/relief";
import { comparedToAverage, eventDate, LEVEL_ADVICE, LEVEL_MEANING, longDate, chanceText, pakistanTime, reasons, shortDate } from "@/lib/text";
import { PLACES, VALLEYS, type Level, type Valley } from "@/lib/valleys";

export const revalidate = 1800;
export const generateStaticParams = () => VALLEYS.map((v) => ({ id: v.toLowerCase() }));

type Props = { params: Promise<{ id: string }> };
const find = async (params: Props["params"]) => {
  const { id } = await params;
  return VALLEYS.find((v) => v.toLowerCase() === decodeURIComponent(id).toLowerCase());
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const valley = await find(params);
  return valley ? { title: `${valley} flood risk`, description: `Flood risk in ${valley}, Chitral, for today and the coming days, with the reasons and past floods.` } : {};
}

export default async function ValleyPage({ params }: Props) {
  const valley = await find(params);
  if (!valley) notFound();
  const [outlook, model, map, catchments, events, lakes, weather] = await Promise.all([
    getOutlook(), getModel(), getRelief(), getCatchments(), getEvents(), getLakes(), getWeather(valley),
  ]);
  const { width, height, shapes } = map;
  const now = outlook?.valleys.find((v) => v.id === valley);
  const land = catchments.features.find((f) => f.id === valley)!.properties;
  const floods = events.filter((e) => e.valley === valley).toReversed();
  const above = lakes.lakes.filter((l) => l.valley === valley);
  const usual = model.normals[valley].temp_by_day;
  const days: ChartDay[] = now?.days.map((d) => ({
    date: d.date, label: longDate(d.date), chance: d.chance, chanceText: chanceText(d.chance), level: d.level, rain: d.rain, temp: d.temp,
    usual: usual[Math.min(dayOfYear(d.date), 365) - 1],
  })) ?? [];
  const why = now ? reasons(now.today) : [];

  return (
    <div className="wrap pt-6">
      <p><Link href="/" className="link text-base">All valleys</Link></p>
      <div className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          <h1>{valley}</h1>
          <p className="mt-2 text-soft">{PLACES[valley].covers}</p>
          {now && outlook ? (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                <LevelBadge level={now.today.level} large />
                <p className="text-xl">today, {longDate(outlook.today)}</p>
              </div>
              <p className="mt-3 text-lg">{LEVEL_MEANING[now.today.level]}</p>
              <p className="mt-2">The chance of a flood today is {chanceText(now.today.chance)}. That is {comparedToAverage(now.today.timesUsual)}.</p>
              {now.peak.level !== now.today.level && <p className="mt-2 font-semibold">It rises to {now.peak.level} on {longDate(now.peak.date)}.</p>}
              {why.length > 0 && (
                <>
                  <h2 className="mt-8">Why</h2>
                  <ul className="mt-3 space-y-2">
                    {why.map((r) => (
                      <li key={r.text} className="flex gap-3">
                        {r.raises ? <ArrowUp className="mt-1 size-5 shrink-0 text-danger" aria-label="Raises the risk:" /> : <ArrowDown className="mt-1 size-5 shrink-0 text-low" aria-label="Lowers the risk:" />}
                        {r.text}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <h2 className="mt-8">What to do</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5">{LEVEL_ADVICE[now.today.level].map((a) => <li key={a}>{a}</li>)}</ul>
            </>
          ) : (
            <p className="mt-6 text-lg">No weather forecast covers today, so no level is shown. Watch the stream and follow PDMA announcements on 1700.</p>
          )}
        </div>
        <div>
          <ReliefMap width={width} height={height} shapes={shapes} focus={valley} levels={now && ({ [valley]: now.today.level } as Record<Valley, Level>)} />
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-base">
            {[
              ["Land draining here", `${land.areaKm2.toLocaleString("en-GB")} km²`],
              ["Highest point", `${land.maxElevation.toLocaleString("en-GB")} m`],
              ["Mouth of the valley", `${land.mouthElevation.toLocaleString("en-GB")} m`],
              ["Above 4,000 m", `${land.above4000Pct}% of the land`],
            ].map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
        </div>
      </div>

      {now && outlook && (
        <section className="mt-14">
          <h2>The past two weeks and the days ahead</h2>
          <p className="mt-2 text-base text-soft">Measured weather up to {shortDate(outlook.observedUntil)}, then the ECMWF forecast{outlook.source === "live" ? "" : ` from ${pakistanTime(outlook.updated)}`}.</p>
          <h3 className="mt-6">Chance of a flood each day</h3>
          <DayChart kind="chance" days={days} today={outlook.today} thresholds={model.thresholds} />
          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <div><h3>Rain, mm a day</h3><DayChart kind="rain" days={days} today={outlook.today} /></div>
            <div><h3>Mean temperature, with the usual value dashed</h3><DayChart kind="temp" days={days} today={outlook.today} /></div>
          </div>
          <details className="mt-4">
            <summary className="link cursor-pointer">Show the numbers as a table</summary>
            <div className="mt-3 overflow-x-auto">
              <table className="table">
                <thead><tr><th>Day</th><th>Level</th><th>Chance</th><th>Rain</th><th>Mean temperature</th></tr></thead>
                <tbody>{days.map((d) => <tr key={d.date}><td>{shortDate(d.date)}</td><td>{d.level}</td><td>{d.chanceText}</td><td>{d.rain.toFixed(1)} mm</td><td>{d.temp.toFixed(1)} °C</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </section>
      )}

      <section className="mt-14 grid gap-12 md:grid-cols-2">
        <div>
          <h2>Floods on record</h2>
          {floods.length ? (
            <ul className="mt-4 space-y-4">
              {floods.map((e) => (
                <li key={`${e.date}${e.summary}`}>
                  <p className="font-semibold">{eventDate(e.date)}</p>
                  <p>{e.summary}. {e.url ? <a className="link text-base" href={e.url} rel="noreferrer" target="_blank">{e.source}</a> : <span className="text-base text-soft">{e.source}</span>}</p>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3">No flood in this valley was found in the reports this site uses.</p>}
        </div>
        <div className="space-y-12">
          <div>
            <h2>Check a past day</h2>
            <p className="mb-4 mt-2">See what the model says for any day since 2000, from the weather measured then.</p>
            <ReplayForm valley={valley} first={weather[29].date} last={weather.at(-1)!.date} start={floods.find((f) => f.usedForModel)?.date ?? weather.at(-1)!.date} />
          </div>
          <div>
            <h2>High lakes above the valley</h2>
            <p className="mt-2">
              {above.length ? <>{above.length} {above.length === 1 ? "lake is" : "lakes are"} measured from satellite images each summer. <Link href="/glaciers" className="link">See how they have changed</Link></> : "No lake here is large enough to measure reliably from the satellite images used."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
