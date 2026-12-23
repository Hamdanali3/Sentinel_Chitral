import Link from "next/link";
import { Phone } from "lucide-react";
import OperatorNotice from "@/components/OperatorNotice";
import TodayBoard from "@/components/TodayBoard";
import { getEvents, getMetrics } from "@/lib/data";
import { getOutlook, type Outlook } from "@/lib/live";
import { getRelief } from "@/lib/relief";
import { EMERGENCY, chanceText, eventDate, LEVEL_ADVICE, longDate, OUTBURST_SIGNS, pakistanTime, shortDate } from "@/lib/text";
import { LEVELS, PLACES, siteName, VALLEYS } from "@/lib/valleys";

export const revalidate = 1800;

const list = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** The answer to the question people come with, in one or two sentences. */
function headline({ today: day, valleys }: Outlook): { today: string; ahead: string } {
  const top = LEVELS.toReversed().find((l) => valleys.some((v) => v.today.level === l))!;
  const at = valleys.filter((v) => v.today.level === top).map((v) => v.id);
  const today = top === "Low" ? "Flood risk is low in all eight valleys today"
    : at.length === VALLEYS.length ? `All eight valleys are at ${top} today` : `${top} in ${list(at)} today`;
  const next = valleys.reduce((a, b) => (b.peak.chance > a.peak.chance ? b : a));
  const last = next.days.at(-1)!.date;
  // the last day any valley is still at today's highest level
  const until = valleys.flatMap((v) => v.days.filter((d) => d.date >= day && d.level === top).map((d) => ({ id: v.id, date: d.date }))).reduce((a, b) => (b.date > a.date ? b : a));
  const rises = LEVELS.indexOf(next.peak.level) > LEVELS.indexOf(top);
  return {
    today,
    ahead: rises ? `It rises to ${next.peak.level} in ${next.id} on ${longDate(next.peak.date)}.`
      : top === "Low" ? `The forecast keeps it low until ${longDate(last)}, as far as it reaches.`
      : until.date === day ? `${LEVEL_ADVICE[top][0]} The level is forecast to fall tomorrow.`
      : `${LEVEL_ADVICE[top][0]} ${top} is forecast in ${until.id} until ${longDate(until.date)}${until.date === last ? ", as far as the forecast reaches" : ""}.`,
  };
}

export default async function Home() {
  const [outlook, { width, height, shapes }, events, metrics] = await Promise.all([getOutlook(), getRelief(), getEvents(), getMetrics()]);
  const latest = events.slice(-3).reverse();
  const watch = metrics.test.levels.Watch;
  const order = (id: string) => (PLACES[id as keyof typeof PLACES].district === "Upper Chitral" ? 0 : 1);
  const rows = outlook?.valleys
    .toSorted((a, b) => LEVELS.indexOf(b.today.level) - LEVELS.indexOf(a.today.level) || order(a.id) - order(b.id))
    .map((v) => ({
      id: v.id, district: PLACES[v.id].district, level: v.today.level, chance: chanceText(v.today.chance),
      days: v.days.filter((d) => d.date >= outlook.today).map(({ date, level }) => ({ date, level })),
      ahead: `Highest in the coming days: ${v.peak.level} on ${longDate(v.peak.date)}.`,
    }));
  const say = outlook && headline(outlook);

  return (
    <>
      <OperatorNotice />
      <section className="wrap pt-8 sm:pt-10">
        {outlook && rows && say ? (
          <TodayBoard rows={rows} map={{ width, height, shapes }}>
            <h1>{say.today}</h1>
            <p className="mt-3 text-xl">{say.ahead}</p>
            <p className="mt-2 text-base text-soft">
              {longDate(outlook.today)}.{" "}
              {outlook.source === "live" ? `Forecast read ${pakistanTime(outlook.updated)}.` : `The live forecast could not be reached, so this uses the one from ${pakistanTime(outlook.updated)}.`}{" "}
              Measured weather up to {shortDate(outlook.observedUntil)}.
            </p>
          </TodayBoard>
        ) : (
          <div className="max-w-2xl">
            <h1>Today&apos;s risk is not available</h1>
            <p className="mt-3 text-xl">No weather forecast covers today, so the site shows no level instead of guessing one. Watch the stream and follow PDMA announcements on 1700.</p>
          </div>
        )}
      </section>

      <section className="mt-14 bg-white py-12" aria-labelledby="signs">
        <div className="wrap grid gap-10 md:grid-cols-2">
          <div>
            <h2 id="signs">Leave the stream at once if you notice</h2>
            <ul className="mt-4 space-y-3 text-lg">
              {OUTBURST_SIGNS.map((s) => <li key={s} className="border-l-4 border-danger pl-4">{s}</li>)}
            </ul>
            <p className="mt-4">A glacial lake can burst on a clear day at any level. Go up the slope, not down the valley, and do not go back for belongings.</p>
          </div>
          <div>
            <h2>Call for help</h2>
            <ul className="mt-4 space-y-2">
              {EMERGENCY.map((e) => (
                <li key={e.tel}>
                  <a href={`tel:${e.tel}`} className="flex items-center gap-4 rounded-lg border border-line px-4 py-2.5 hover:border-brand">
                    <Phone className="size-5 text-brand" aria-hidden="true" />
                    <span className="flex-1">{e.name.replace(` ${e.number}`, "")}</span>
                    <span className="text-2xl font-bold text-brand">{e.number}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="wrap mt-12 grid gap-10 md:grid-cols-2">
        <div>
          <h2>How far to trust this</h2>
          <p className="mt-3">
            A model compares the weather with the days before past floods. On {metrics.split.test.floods} floods it had never seen, {watch.floodsCaught} fell on days marked Watch or higher.
            It also marks many summer days that stay calm, and it cannot see a lake that is about to burst.
          </p>
          <p className="mt-3"><Link href="/model" className="link">See the test results and try your own data</Link></p>
        </div>
        <div>
          <h2>Latest floods on record</h2>
          <ul className="mt-3 space-y-3">
            {latest.map((e) => (
              <li key={`${e.date}${e.site}`}>
                <span className="font-semibold">{siteName(e.site)}, {eventDate(e.date)}.</span> {e.summary}.
              </li>
            ))}
          </ul>
          <p className="mt-3"><Link href="/history" className="link">See all {events.length} entries since 2000</Link></p>
        </div>
      </section>
    </>
  );
}
