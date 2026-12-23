"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LEVELS, VALLEYS, type Level } from "@/lib/valleys";
import { LevelBadge } from "./Level";

const LONGEST = 500;
const TEXT: Record<string, string> = {
  Watch: "Flood risk is raised in {place}. Stay alert near streams and keep your phone charged.",
  Warning: "Flood risk is high in {place}. Move animals and belongings away from the stream and avoid crossing it.",
  Danger: "Flood risk is very high in {place}. Keep away from the stream and be ready to move up the slope now.",
};
const draft = (valley: string, level: string) => TEXT[level].replace("{place}", valley === "ALL" ? "all valleys of Chitral" : valley);

/** Write an alert, read it once more, then send it. */
export default function SendAlert({ subscribers }: { subscribers: number }) {
  const router = useRouter();
  const [valley, setValley] = useState("ALL"), [level, setLevel] = useState<Level>("Warning");
  const [message, setMessage] = useState(draft("ALL", "Warning")), [edited, setEdited] = useState(false);
  const [step, setStep] = useState<"write" | "check" | "sending">("write");
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const change = (nextValley: string, nextLevel: Level) => {
    setValley(nextValley);
    setLevel(nextLevel);
    if (!edited) setMessage(draft(nextValley, nextLevel));
  };

  async function send() {
    setStep("sending");
    try {
      const response = await fetch("/api/alerts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ valley, riskLevel: level, message }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setOutcome({ ok: true, text: `Alert sent. It reached ${body.successCount} ${body.successCount === 1 ? "device" : "devices"}${body.failureCount ? `, and ${body.failureCount} could not be reached` : ""}.` });
      setEdited(false);
      setMessage(draft(valley, level));
      router.refresh();
    } catch (e) {
      setOutcome({ ok: false, text: e instanceof TypeError ? "The site could not be reached. Look at the log below before trying again, so nobody gets it twice." : (e as Error).message });
    }
    setStep("write");
  }

  const place = valley === "ALL" ? "all eight valleys" : valley;
  return (
    <div>
      <p role="status" className={`mb-4 rounded-lg px-4 py-3 empty:hidden ${outcome?.ok ? "bg-low-tint text-low-ink" : "bg-danger-tint text-danger-ink"}`}>{outcome?.text}</p>
      {step === "write" ? (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setOutcome(null); setStep("check"); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label htmlFor="valley" className="label">Valley</label>
              <select id="valley" className="field" value={valley} onChange={(e) => change(e.target.value, level)}><option value="ALL">All eight valleys</option>{VALLEYS.map((v) => <option key={v}>{v}</option>)}</select></div>
            <div><label htmlFor="level" className="label">Level</label>
              <select id="level" className="field" value={level} onChange={(e) => change(valley, e.target.value as Level)}>{LEVELS.slice(1).map((l) => <option key={l}>{l}</option>)}</select></div>
          </div>
          <div>
            <label htmlFor="message" className="label">Message</label>
            <textarea id="message" className="field py-2" rows={3} required maxLength={LONGEST} value={message} onChange={(e) => { setEdited(true); setMessage(e.target.value); }} />
            <p className="mt-1 text-sm text-soft">{LONGEST - message.length} characters left. Phones show about the first 100.</p>
          </div>
          <button className="btn">Check the alert</button>
        </form>
      ) : (
        <div className="rounded-lg border border-line bg-white p-5">
          <h3>Send this to everyone who chose {place}?</h3>
          <p className="mt-3 flex flex-wrap items-center gap-2"><LevelBadge level={level} /> {message}</p>
          <p className="mt-3 text-base text-soft">{subscribers} {subscribers === 1 ? "device has" : "devices have"} alerts on in total. A sent alert cannot be taken back, and it stays at the top of the Today page for a day.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn" onClick={send} disabled={step === "sending"}>{step === "sending" ? "Sending…" : "Send the alert"}</button>
            <button type="button" className="btn-quiet" onClick={() => setStep("write")} disabled={step === "sending"}>Change it</button>
          </div>
        </div>
      )}
    </div>
  );
}
