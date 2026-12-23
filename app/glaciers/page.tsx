import type { Metadata } from "next";
import ReliefMap from "@/components/ReliefMap";
import { getLakes, type Lake } from "@/lib/data";
import { hectares, lakeChange } from "@/lib/lakes";
import { getRelief } from "@/lib/relief";

export const metadata: Metadata = { title: "High lakes", description: "High lakes above eight valleys in Chitral and how their area has changed each summer since 2017, measured from Sentinel-2." };

function Spark({ lake }: { lake: Lake }) {
  const entries = Object.entries(lake.areaKm2), max = Math.max(...entries.map(([, a]) => a));
  return (
    <svg viewBox="0 0 120 32" className="h-8 w-30" role="img" aria-label={entries.map(([y, a]) => `${y}: ${hectares(a)} hectares`).join(", ")}>
      {entries.map(([y, a]) => {
        const h = Math.max(1.5, (a / max) * 30);
        return <rect key={y} x={(Number(y) - 2017) * 12} y={32 - h} width={9} height={h} rx={2} className="fill-river"><title>{`${y}: ${hectares(a)} ha`}</title></rect>;
      })}
    </svg>
  );
}

export default async function LakesPage() {
  const [{ lakes, years }, { width, height, shapes, place }] = await Promise.all([getLakes(), getRelief()]);
  const order = ["shrunk", "grown", "varies", "steady"];
  const rows = lakes.map((lake) => ({ lake, ...lakeChange(lake) })).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const of = (kind: string) => rows.filter((r) => r.kind === kind);
  const changed = [...of("shrunk"), ...of("grown")];
  const points = lakes.map((l) => {
    const [x, y] = place(l.lon, l.lat);
    return { id: l.id, x, y, r: 7 + Math.sqrt(Math.max(...Object.values(l.areaKm2))) * 12 };
  });
  const count = (n: number, one: string, many: string) => `${["No", "One", "Two", "Three", "Four", "Five"][n] ?? n} ${n === 1 ? one : many}`;

  return (
    <div className="wrap pt-8">
      <h1 className="max-w-4xl">
        {changed.length === 0 ? `None of ${lakes.length} high lakes has clearly changed size since ${years[0]}`
          : of("grown").length === 0 ? `${count(changed.length, "high lake has", "high lakes have")} shrunk sharply since ${years[0]}`
          : `${count(changed.length, "high lake has", "high lakes have")} clearly changed size since ${years[0]}`}
      </h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
        <figure>
          <ReliefMap width={width} height={height} shapes={shapes} points={points} />
          <figcaption className="mt-2 text-sm text-soft">Dots mark the lakes. Larger dots are larger lakes.</figcaption>
        </figure>
        <div className="space-y-4 text-lg">
          <p>{lakes.length} lakes above 3,500 m are measured from satellite images every August and September, up to {years[1]}.</p>
          {changed.map(({ lake, first, last, text }) => (
            <p key={lake.id}><strong>Above {lake.valley}, at {lake.elevation.toLocaleString("en-GB")} m:</strong> from {hectares(first)} to {hectares(last)} hectares. {text}.</p>
          ))}
          <p>A lake that shrinks may have drained, and that can cause a flood. A lake that grows holds more water. Size alone does not say whether a lake will burst, so the risk level does not use it.</p>
        </div>
      </div>
      <section className="mt-12">
        <h2 className="mb-4">Every lake</h2>
        <div>
          <table className="table stack">
            <thead><tr><th>Above</th><th>Height</th><th>Area each summer, {years[0]} to {years[1]}</th><th>First years</th><th>Latest years</th><th>Change</th><th>Position</th></tr></thead>
            <tbody>
              {rows.map(({ lake, first, last, text }) => (
                <tr key={lake.id}>
                  <td className="font-semibold">{lake.valley}</td>
                  <td data-label="Height" className="whitespace-nowrap">{lake.elevation.toLocaleString("en-GB")} m</td>
                  <td><Spark lake={lake} /></td>
                  <td data-label="First years" className="whitespace-nowrap">{hectares(first)} ha</td>
                  <td data-label="Latest years" className="whitespace-nowrap">{hectares(last)} ha</td>
                  <td data-label="Change">{text}</td>
                  <td data-label="Position" className="whitespace-nowrap"><a className="link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${lake.lat}&mlon=${lake.lon}#map=14/${lake.lat}/${lake.lon}`}>{lake.lat.toFixed(3)}, {lake.lon.toFixed(3)}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-2xl text-base text-soft">
          Floating ice, silt and shadow can hide part of a lake, so small lakes seem to change from year to year. A change is named only when the latest summers stand clearly apart from the earlier ones. Small ponds under ice or on glaciers are not covered. Lakes from the JRC Global Surface Water record; areas from Copernicus Sentinel-2.
        </p>
      </section>
    </div>
  );
}
