import type { Metadata } from "next";
import FloodTable from "@/components/FloodTable";
import { getEvents, getMetrics } from "@/lib/data";
import { eventDate } from "@/lib/text";
import { siteName } from "@/lib/valleys";

export const metadata: Metadata = { title: "Past floods", description: "Every flood in Chitral since 2000 found in published reports, with its source and the model's level for that day." };

export default async function HistoryPage() {
  const [events, metrics] = await Promise.all([getEvents(), getMetrics()]);
  const level = new Map(metrics.testFloods.map((f) => [f.date + f.site, f.level]));
  const rows = events.toReversed().map((e) => ({
    key: e.date + e.site + e.summary, year: e.date.slice(0, 4), when: eventDate(e.date), about: e.precision !== "exact" && e.date.length === 10,
    place: siteName(e.site), kind: e.kind[0].toUpperCase() + e.kind.slice(1), what: e.summary, source: e.source, url: e.url, level: level.get(e.date + e.site) ?? null,
  }));
  const count = new Map<string, number>();
  rows.forEach((r) => count.set(r.year, (count.get(r.year) ?? 0) + 1));
  const years = Array.from({ length: Number(rows[0].year) - 2000 + 1 }, (_, i) => String(2000 + i));
  const most = Math.max(...count.values());

  return (
    <div className="wrap pt-8">
      <h1 className="max-w-3xl">Floods in Chitral since 2000</h1>
      <p className="mt-4 max-w-2xl text-lg">
        {rows.length} entries found in scientific inventories, government and UN reports, and newspapers. One storm that hit three valleys counts as three entries.
      </p>
      <figure className="mt-8">
        <div className="flex h-44 items-end gap-1 border-b border-soft/50" aria-hidden="true">
          {years.map((y) => {
            const n = count.get(y) ?? 0;
            return (
              <div key={y} className="flex h-full flex-1 flex-col items-center justify-end" title={`${y}: ${n}`}>
                {n > 0 && <span className="text-xs text-soft">{n}</span>}
                <div className="w-full max-w-7 rounded-t bg-river" style={{ height: `${(n / most) * 82}%` }} />
              </div>
            );
          })}
        </div>
        <div className="flex gap-1 text-xs text-soft" aria-hidden="true">{years.map((y, i) => <span key={y} className="flex-1 pt-1 text-center">{i % 5 === 0 ? y : ""}</span>)}</div>
        <figcaption className="mt-3 max-w-2xl text-base text-soft">Entries per year. Few reports from before 2010 are online, so the early years look calmer than they were. Read the rise as better reporting, not only as more floods.</figcaption>
      </figure>
      <section className="mt-12">
        <h2>All entries</h2>
        <p className="mb-5 mt-2 max-w-2xl">The last column shows the level the model gives for floods after July 2023. It never saw those during training.</p>
        <FloodTable rows={rows} />
      </section>
    </div>
  );
}
