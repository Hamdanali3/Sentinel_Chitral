"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { PushError, savedAlerts, turnOff, turnOn } from "@/lib/push";
import { VALLEYS, type Valley } from "@/lib/valleys";

export default function AlertsForm() {
  const [chosen, setChosen] = useState<Valley[]>([]);
  const [on, setOn] = useState<Valley[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = savedAlerts();
    // Known only in the browser, so it is read after the first paint.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) { setOn(saved.valleys); setChosen(saved.valleys); }
  }, []);

  async function run(work: () => Promise<void>, then: Valley[] | null) {
    setBusy(true);
    setError("");
    try {
      await work();
      setOn(then);
    } catch (e) {
      console.error("[alerts]", e);
      setError(e instanceof PushError ? e.message : "The browser could not turn on alerts. Reload the page and try again.");
    }
    setBusy(false);
  }

  const all = chosen.length === VALLEYS.length;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (chosen.length) run(() => turnOn(chosen), chosen); else setError("Choose at least one valley."); }}>
      <div aria-live="polite">
        {on && <p className="mb-6 rounded-lg bg-low-tint px-4 py-3 text-low-ink">Alerts are on for {on.length === VALLEYS.length ? "all eight valleys" : on.join(", ")} on this device.</p>}
      </div>
      <fieldset>
        <legend className="label text-lg">Valleys</legend>
        <div className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {VALLEYS.map((v) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-lg">
              <input type="checkbox" className="size-5 accent-brand" checked={chosen.includes(v)} onChange={() => { setError(""); setChosen(chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v]); }} />{v}
            </label>
          ))}
        </div>
        <button type="button" className="link mt-2 min-h-11 cursor-pointer" onClick={() => { setError(""); setChosen(all ? [] : [...VALLEYS]); }}>{all ? "Clear all" : "Choose all eight"}</button>
      </fieldset>
      <p role="alert" className="mt-4 text-danger-ink empty:hidden">{error}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button className="btn" disabled={busy}><Bell className="size-5" aria-hidden="true" />{busy ? "Saving…" : on ? "Save the choice" : "Turn on alerts"}</button>
        {on && <button type="button" className="btn-quiet" disabled={busy} onClick={() => run(turnOff, null)}>Turn off alerts</button>}
      </div>
    </form>
  );
}
