import type { Metadata } from "next";
import EvaluateForm from "@/components/EvaluateForm";
import { LevelBadge } from "@/components/Level";
import { getLiveCheck, getMetrics } from "@/lib/data";
import { fullDate } from "@/lib/text";
import { LEVELS, siteName } from "@/lib/valleys";

export const metadata: Metadata = { title: "How accurate it is", description: "How the flood model was trained on the oldest 80% of days and tested on the newest 20%, what it caught and what it missed." };

export default async function ModelPage() {
  const [m, live] = await Promise.all([getMetrics(), getLiveCheck()]);
  const { train, test } = m.split;
  const missed = m.testFloods.filter((f) => f.level === "Low");
  const top = m.reliability.at(-1)!;
  const bars = [
    { name: "This model", score: m.test.auc, summer: m.test.aucSummer },
    { name: "Time of year alone", score: m.yardsticks.season.auc, summer: m.yardsticks.season.aucSummer },
    { name: "Rain alone", score: m.yardsticks.rain.auc, summer: m.yardsticks.rain.aucSummer },
  ];
  return (
    <div className="wrap pt-8">
      <h1 className="max-w-3xl">It marked {m.test.levels.Watch.floodsCaught} of {test.floods} floods it had never seen</h1>
      <p className="mt-4 max-w-2xl text-lg">
        The model learned from the oldest 80% of days, {fullDate(train.from)} to {fullDate(train.to)}, with {train.floods} floods. It was then tested on the newest 20%, up to {fullDate(test.to)}. No test day was used in training. To catch that many, it also marked {Math.round(m.test.levels.Watch.alertDaysSummerPct)}% of calm summer days.
      </p>

      <section className="mt-10">
        <h2>Each test flood and the level that day</h2>
        <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          {m.testFloods.toSorted((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || a.date.localeCompare(b.date)).map((f) => (
            <li key={f.date + f.site} className="border-t border-line pt-2">
              <LevelBadge level={f.level} />
              <p className="mt-1 text-base font-semibold">{siteName(f.site)}</p>
              <p className="text-base text-soft">{fullDate(f.date)}</p>
            </li>
          ))}
        </ul>
        {missed.length > 0 && <p className="mt-5 max-w-2xl">{missed.length} floods came on days the model called Low. That is why Low never means safe.</p>}
      </section>

      <section className="mt-14">
        <h2>The price is false alarms in summer</h2>
        <p className="mt-2 max-w-2xl">Floods are rare, so most marked days stay calm. This is how often each level appears on June to August days without a recorded flood.</p>
        <div className="mt-5 overflow-x-auto">
          <table className="table min-w-[40rem] max-w-4xl">
            <thead><tr><th>Level</th><th>Test floods caught</th><th>Calm summer days marked</th><th>A flood is this much more likely than on other days</th><th>Floods caught on forecast weather</th></tr></thead>
            <tbody>
              {(["Watch", "Warning", "Danger"] as const).map((l) => {
                const r = m.test.levels[l];
                return (
                  <tr key={l}>
                    <td className="whitespace-nowrap"><LevelBadge level={l} /> <span className="text-base text-soft">{l !== "Danger" && "or higher"}</span></td>
                    <td>{r.floodsCaught} of {r.floods}</td>
                    <td>{Math.round(r.alertDaysSummerPct)}%</td>
                    <td>{r.timesMoreLikely} times</td>
                    <td>{live.levels[l].floodsCaught} of {live.levels[l].floods}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-14 grid gap-12 md:grid-cols-2">
        <div>
          <h2>Compared with simpler rules</h2>
          <p className="mt-2">How often a flood day gets a higher score than a calm day. Guessing gives 50%.</p>
          <dl className="mt-5 space-y-4">
            {bars.map((b, i) => (
              <div key={b.name}>
                <dt className="flex justify-between gap-4"><span className={i ? "" : "font-semibold"}>{b.name}</span><span className="font-semibold">{(b.score * 100).toFixed(1)}%</span></dt>
                <dd>
                  <div className="mt-1 h-3 rounded bg-milk"><div className={`h-3 rounded ${i ? "bg-soft/50" : "bg-river"}`} style={{ width: `${(b.score - 0.5) * 200}%` }} /></div>
                  <p className="mt-1 text-base text-soft">{(b.summer * 100).toFixed(1)}% within June to August</p>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-base text-soft">The bars start at 50%. With {test.floods} test floods, the model&apos;s true figure is likely between {Math.round(m.test.aucRange[0] * 100)}% and {Math.round(m.test.aucRange[1] * 100)}%.</p>
        </div>
        <div>
          <h2>What it cannot do</h2>
          <ul className="mt-3 list-disc space-y-2.5 pl-5">
            <li>See a glacial lake that is about to burst. It knows the weather, the melt and the season.</li>
            <li>Pick the dangerous day within a summer with confidence. In the test summers the time of year alone did about as well. In the years {m.forwardCheck.from.slice(0, 4)} to {m.forwardCheck.to.slice(0, 4)} the model did clearly better, {Math.round(m.forwardCheck.aucSummer * 100)}% against {Math.round(m.forwardCheck.seasonAucSummer * 100)}%.</li>
            <li>Catch a cloudburst over one side valley. The weather data has cells about 25 km wide, and Bumburet and Rumbur share one.</li>
            <li>Give exact odds on the worst days. On its highest-scoring days it said {top.meanPredictedPct.toFixed(1)}% on average, and floods were recorded on {top.observedPct.toFixed(1)}%.</li>
          </ul>
        </div>
      </section>

      <section className="mt-14 max-w-3xl">
        <h2>Why there is no &ldquo;percent correct&rdquo;</h2>
        <p className="mt-3">A site that always said &ldquo;no flood&rdquo; would be right on {m.plainAccuracyIfAlwaysNoFlood}% of days and would warn nobody. Floods caught and false alarms say more. Nobody can truthfully promise a flood forecast that is always right.</p>
      </section>

      <section id="try" className="mt-14">
        <h2>Test it on your own data</h2>
        <p className="mt-2 max-w-2xl">Give it daily weather for any of the eight valleys. The same file always gives the same result, and different weather gives a different one. Nothing you upload is stored.</p>
        <p className="mb-5 mt-3 max-w-2xl">
          The first line names the columns: <strong>date</strong> (like 2024-07-31), <strong>valley</strong>, <strong>rain_mm</strong> and <strong>temp_mean_c</strong> for the day&apos;s mean temperature. Add <strong>flood</strong> with 1 or 0 to get a score. The temperature must be the mean over the whole valley up to its peaks, which is far colder than in the village.
        </p>
        <EvaluateForm />
      </section>

      <section className="mt-14 max-w-3xl">
        <h2>How it works</h2>
        <p className="mt-3">
          The model is a logistic regression with seven inputs, all worked out from daily rain and temperature: the season, melt over the past month, rain over two days, rain over the past month, how much warmer than usual the past week was, and warmth together with rain. One model serves every valley, so floods in one place teach it about the others.
        </p>
        <p className="mt-3">
          The levels were set on the training years only. A first version scored {(m.firstVersion.auc * 100).toFixed(1)}% on the same test. Two later changes were chosen on the training years and left the test score about the same. The test years were looked at three times in all.
        </p>
      </section>
    </div>
  );
}
