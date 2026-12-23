"use client";

import { useState } from "react";
import type { Level } from "@/lib/valleys";
import { LevelBadge } from "./Level";

export type FloodRow = { key: string; year: string; when: string; about: boolean; place: string; kind: string; what: string; source: string; url: string; level: Level | null };

export default function FloodTable({ rows }: { rows: FloodRow[] }) {
  const [place, setPlace] = useState(""), [kind, setKind] = useState("");
  const shown = rows.filter((r) => (!place || r.place === place) && (!kind || r.kind === kind));
  const options = (key: "place" | "kind") => [...new Set(rows.map((r) => r[key]))].sort();
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <div><label htmlFor="place" className="label">Place</label>
          <select id="place" className="field" value={place} onChange={(e) => setPlace(e.target.value)}><option value="">All places</option>{options("place").map((o) => <option key={o}>{o}</option>)}</select></div>
        <div><label htmlFor="kind" className="label">Kind of flood</label>
          <select id="kind" className="field" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All kinds</option>{options("kind").map((o) => <option key={o}>{o}</option>)}</select></div>
        <p className="py-2.5 text-soft" aria-live="polite">{shown.length} {shown.length === 1 ? "entry" : "entries"}</p>
      </div>
      {shown.length ? (
        <div className="mt-4">
          <table className="table stack">
            <thead><tr><th>Date</th><th>Place</th><th>What happened</th><th>Kind</th><th>Model level that day</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key}>
                  <td className="whitespace-nowrap">{r.about && "About "}{r.when}</td>
                  <td className="whitespace-nowrap font-semibold">{r.place}</td>
                  <td>{r.what}. {r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer">{r.source}</a> : <span className="text-soft">{r.source}</span>}</td>
                  <td data-label="Kind" className="whitespace-nowrap">{r.kind}</td>
                  <td data-label="Model level that day">{r.level ? <LevelBadge level={r.level} /> : <span className="text-soft">Not tested</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-6">No flood of this kind is on record there. <button type="button" className="link cursor-pointer" onClick={() => { setPlace(""); setKind(""); }}>Show all entries</button></p>
      )}
    </>
  );
}
