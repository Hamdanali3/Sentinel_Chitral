"use client";

import { useState } from "react";
import type { Level } from "@/lib/valleys";
import { LevelBadge } from "./Level";

type Result = {
  level: Level; chance: string; comparedWith: string; because: string[]; rainThatDayMm: number; meanTemperatureC: number;
  floodRecorded: { what: string; source: string }[]; modelHadSeenThisDay: string;
};

/** Ask the model about any past day, using the weather that was measured. */
export default function ReplayForm({ valley, first, last, start }: { valley: string; first: string; last: string; start: string }) {
  const [date, setDate] = useState(start);
  const [result, setResult] = useState<{ date: string; found: Result } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/facts?topic=replay&valley=${valley}&date=${date}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setResult({ date, found: body });
    } catch (e) {
      setResult(null);
      setError(e instanceof TypeError ? "The site could not be reached. Try again." : (e as Error).message);
    }
    setBusy(false);
  }

  const r = result?.found;
  return (
    <div>
      <form onSubmit={run} className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="replay" className="label">Day</label>
          <input id="replay" type="date" required className="field" min={first} max={last} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button className="btn" disabled={busy}>{busy ? "Checking…" : "Check this day"}</button>
      </form>
      <div aria-live="polite" className="mt-4">
        {error && <p className="text-danger-ink">{error}</p>}
        {r && result && (
          <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-2"><LevelBadge level={r.level} /> {r.chance[0].toUpperCase() + r.chance.slice(1)}, {r.comparedWith}.</p>
            <p>{r.rainThatDayMm} mm of rain and {r.meanTemperatureC} °C on average that day. {r.because.join(" ")}</p>
            <p className="font-semibold">{r.floodRecorded.length ? `A flood is on record: ${r.floodRecorded[0].what} (${r.floodRecorded[0].source}).` : "No flood is on record for this valley that day."}</p>
            <p className="text-base text-soft">Did the model learn from this day? {r.modelHadSeenThisDay}</p>
          </div>
        )}
      </div>
    </div>
  );
}
