"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { Report } from "@/lib/evaluate";
import { chanceText } from "@/lib/text";
import { LevelBadge } from "./Level";

const SHOWN = 50;
const percent = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : "none");

/** Run the model on a file of daily weather, and score it if the file says when it flooded. */
export default function EvaluateForm() {
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(text: string, from: string) {
    setName(from);
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const response = await fetch("/api/model/evaluate", { method: "POST", headers: { "Content-Type": "text/csv" }, body: text });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setReport(body);
    } catch (e) {
      setError(e instanceof TypeError ? "The site could not be reached. Try again." : (e as Error).message);
    }
    setBusy(false);
  }

  function save() {
    const lines = report!.rows.map((r) => [r.date, r.valley, r.level, r.chance.toPrecision(4), r.flood === null ? "" : Number(r.flood)].join(","));
    const url = URL.createObjectURL(new Blob([["date,valley,level,chance,flood", ...lines].join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "sentinel-chitral-results.csv" }).click();
    URL.revokeObjectURL(url);
  }

  const score = report?.score;
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" id="csv" tabIndex={-1} aria-label="CSV file"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) await run(await f.text(), f.name); e.target.value = ""; }} />
        <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}><Upload className="size-5" aria-hidden="true" />{busy ? "Checking…" : "Choose a CSV file"}</button>
        <button type="button" className="btn-quiet" disabled={busy} onClick={async () => run(await (await fetch("/sample-weather.csv")).text(), "sample-weather.csv")}>Try the sample file</button>
        <a href="/sample-weather.csv" download className="btn-quiet"><Download className="size-5" aria-hidden="true" />Download the sample</a>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-4 rounded-lg bg-danger-tint px-4 py-3 text-danger-ink">{error}</p>}
        {report && (
          <div className="mt-8">
            <h3>Results for {name}</h3>
            {score ? (
              <>
                <p className="mt-2">
                  {score.floods} flood {score.floods === 1 ? "day" : "days"} and {score.calmDays.toLocaleString("en-GB")} calm {score.calmDays === 1 ? "day" : "days"}.
                  {score.auc !== null && <> A flood day ranks above a calm day {Math.round(score.auc * 100)}% of the time; guessing gives 50%.</>}
                </p>
                <table className="table mt-3 max-w-xl">
                  <thead><tr><th>Level</th><th>Flood days caught</th><th>Calm days also marked</th></tr></thead>
                  <tbody>{score.levels.map((l) => <tr key={l.level}><td>{l.level} or higher</td><td>{l.caught} of {score.floods}</td><td>{l.falseAlarms.toLocaleString("en-GB")} ({percent(l.falseAlarms, score.calmDays)})</td></tr>)}</tbody>
                </table>
              </>
            ) : <p className="mt-2">Add a column named flood, with 1 for flood days and 0 for calm days, to get a score as well.</p>}
            {report.filledFromArchive > 0 && <p className="mt-3 text-base text-soft">The model needs 30 days of weather before each day. {report.filledFromArchive} earlier days missing from the file were taken from the measured record.</p>}
            {report.problems.length > 0 && <ul className="mt-3 list-disc pl-5 text-warning-ink">{report.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
            {report.rows.length > 0 && (
              <>
                <div className="mt-5 max-h-96 overflow-auto rounded-lg border border-line bg-white px-4">
                  <table className="table">
                    <thead><tr><th>Day</th><th>Valley</th><th>Level</th><th>Chance</th><th>Flood in the file</th></tr></thead>
                    <tbody>
                      {report.rows.toSorted((a, b) => b.chance - a.chance).slice(0, SHOWN).map((r) => (
                        <tr key={r.date + r.valley}><td className="whitespace-nowrap">{r.date}</td><td>{r.valley}</td><td><LevelBadge level={r.level} /></td><td className="whitespace-nowrap">{chanceText(r.chance)}</td><td>{r.flood === null ? "" : r.flood ? "Yes" : "No"}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  <button type="button" className="btn-quiet" onClick={save}><Download className="size-5" aria-hidden="true" />Save all {report.rows.length.toLocaleString("en-GB")} results</button>
                  {report.rows.length > SHOWN && <p className="text-base text-soft">The {SHOWN} days with the highest chance are shown.</p>}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
