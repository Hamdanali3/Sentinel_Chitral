import type { Metadata } from "next";
import Link from "next/link";
import { getEvents, getLakes, getMetrics } from "@/lib/data";
import { fullDate, LEVEL_MEANING } from "@/lib/text";
import { LEVELS } from "@/lib/valleys";
import { LevelBadge } from "@/components/Level";

export const metadata: Metadata = { title: "About", description: "Why Chitral needs flood warnings, what this site does and does not do, and where its data comes from." };

const SOURCES: { what: string; from: string; url: string; note: string }[] = [
  { what: "Daily weather since 2000", from: "ERA5 and ERA5-Land, Copernicus Climate Change Service", url: "https://cds.climate.copernicus.eu/", note: "Rain and temperature for 14 places, read from the Open-Meteo archive." },
  { what: "Weather forecast", from: "ECMWF, through Open-Meteo", url: "https://open-meteo.com/", note: "Read again at least every 30 minutes, for as far ahead as it reaches. CC BY 4.0." },
  { what: "Glacial lake outburst floods", from: "HMAGLOFDB", url: "https://github.com/fidelsteiner/HMAGLOFDB", note: "Inventory of outburst floods in High Mountain Asia by Shrestha and others, 2023. CC BY 4.0." },
  { what: "Other floods", from: "PDMA KP, UN OCHA, UNDP GLOF-II, Dawn, Chitral Today and other newspapers", url: "https://reliefweb.int/country/pak", note: "Every entry in the flood history links to its report where one is online." },
  { what: "Where the lakes are", from: "JRC Global Surface Water", url: "https://global-surface-water.appspot.com/", note: "Copernicus programme and European Commission Joint Research Centre." },
  { what: "How large the lakes are", from: "Copernicus Sentinel-2", url: "https://sentinels.copernicus.eu/", note: "Clear images from August and September each year since 2017." },
  { what: "Terrain and valley boundaries", from: "Copernicus elevation model GLO-30", url: "https://dataspace.copernicus.eu/", note: "Traced by following where water flows downhill." },
];

export default async function AboutPage() {
  const [events, { lakes }, metrics] = await Promise.all([getEvents(), getLakes(), getMetrics()]);
  const bursts = events.filter((e) => e.kind === "GLOF").length;
  return (
    <div className="wrap pt-8">
      <div className="max-w-3xl">
        <h1>Chitral floods with little warning. This site watches the weather that comes before.</h1>
        <p className="mt-5 text-lg">
          In summer, melting ice and sudden rain fill steep valleys within minutes. Sometimes a lake held back by ice or loose rock breaks open and empties down the valley at once. That is a glacial lake outburst flood, or GLOF.
        </p>
        <p className="mt-3 text-lg">{bursts} of the {events.length} floods collected here were reported as outburst floods. The rest came from rain, or from rain and melt together.</p>

        <h2 className="mt-12">What the site does</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>It gives eight valleys a flood level for today and the days ahead, worked out from observed and forecast weather.</li>
          <li>It keeps a sourced record of floods since 2000 and shows how the model did on the recent ones.</li>
          <li>It measures {lakes.length} high lakes every summer, so a sudden change can be seen.</li>
          <li>It answers questions from the same data, through the button in the corner of every page.</li>
        </ul>

        <h2 className="mt-12">What it does not do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>It is not an official warning service. PDMA Khyber Pakhtunkhwa and the Pakistan Meteorological Department issue those.</li>
          <li>It has no sensors or sirens in the valleys. It cannot see water rising.</li>
          <li>It does not cover landslides, avalanches, earthquakes or road conditions.</li>
        </ul>

        <h2 className="mt-12">What the levels mean</h2>
        <dl className="mt-4 space-y-4">
          {LEVELS.map((l) => <div key={l} className="grid gap-2 sm:grid-cols-[8rem_1fr]"><dt><LevelBadge level={l} /></dt><dd>{LEVEL_MEANING[l]}</dd></div>)}
        </dl>
        <p className="mt-4">The model behind them learned from days up to {fullDate(metrics.split.train.to)} and was tested on the days after. <Link href="/model" className="link">See what it caught and missed</Link></p>
      </div>

      <section id="sources" className="mt-14">
        <h2>Where the data comes from</h2>
        <div className="mt-4">
          <table className="table stack">
            <thead><tr><th>Data</th><th>Source</th><th>Notes</th></tr></thead>
            <tbody>{SOURCES.map((s) => <tr key={s.what}><td className="font-semibold">{s.what}</td><td><a className="link" href={s.url} target="_blank" rel="noreferrer">{s.from}</a></td><td>{s.note}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-4 max-w-3xl text-base text-soft">Contains modified Copernicus Climate Change Service and Copernicus Sentinel data. Neither the European Commission nor ECMWF is responsible for any use made of it. Map backgrounds © OpenStreetMap contributors and Esri.</p>
      </section>
    </div>
  );
}
