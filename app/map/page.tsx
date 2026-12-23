import type { Metadata } from "next";
import MapView from "@/components/MapView";
import { getCatchments, getEvents, getLakes } from "@/lib/data";
import { getOutlook } from "@/lib/live";
import { eventDate, longDate } from "@/lib/text";
import { VALLEYS } from "@/lib/valleys";

export const revalidate = 1800;
export const metadata: Metadata = { title: "Map", description: "Today's flood level, past floods and high lakes in eight valleys of Chitral on a map." };

const mm = (value: number) => Number(value.toFixed(1));

export default async function MapPage() {
  const [outlook, catchments, events, { lakes }] = await Promise.all([getOutlook(), getCatchments(), getEvents(), getLakes()]);
  const valleys = VALLEYS.map((id) => {
    const now = outlook?.valleys.find((v) => v.id === id);
    const floods = events.filter((e) => e.valley === id);
    return {
      id, level: now?.today.level ?? null,
      rainToday: now ? mm(now.today.rain) : null,
      rainAhead: now && outlook ? mm(now.days.filter((d) => d.date > outlook.today).reduce((sum, d) => sum + d.rain, 0)) : null,
      ahead: now && now.peak.level !== now.today.level ? `It rises to ${now.peak.level} on ${longDate(now.peak.date)}.` : "",
      floods: floods.length, lastFlood: floods.length ? eventDate(floods.at(-1)!.date) : null,
      lakes: lakes.filter((l) => l.valley === id).length,
    };
  });
  return (
    <div className="wrap pt-8">
      <h1 className="mb-6">Map of the eight valleys</h1>
      <MapView
        catchments={catchments} valleys={valleys}
        lakes={lakes.map((l) => ({ id: l.id, valley: l.valley, lon: l.lon, lat: l.lat, elevation: l.elevation, hectares: (Object.values(l.areaKm2).at(-1)! * 100).toFixed(1) }))}
      />
    </div>
  );
}
