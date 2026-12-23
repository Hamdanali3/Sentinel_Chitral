"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MapLibre, Marker } from "maplibre-gl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Catchments } from "@/lib/data";
import type { Level, Valley } from "@/lib/valleys";
import { LevelBadge, LEVEL_HEX } from "./Level";

export type MapValley = { id: Valley; level: Level | null; rainToday: number | null; rainAhead: number | null; ahead: string; floods: number; lastFlood: string | null; lakes: number };
export type MapLake = { id: string; valley: Valley; lon: number; lat: number; elevation: number; hectares: string };
/** The Kalash valleys are small neighbours, so their names stand beside them. */
const BESIDE: Partial<Record<Valley, { anchor: "left" | "right" | "top" | "bottom"; offset: [number, number] }>> = {
  Bumburet: { anchor: "top", offset: [0, 16] }, Rumbur: { anchor: "bottom", offset: [-16, -18] }, Birir: { anchor: "left", offset: [14, 2] },
  Reshun: { anchor: "right", offset: [-18, 0] }, Golain: { anchor: "right", offset: [-14, 0] }, Mastuj: { anchor: "left", offset: [20, -6] },
};
type Base = "terrain" | "streets" | "satellite";

const BASES: { id: Base; name: string }[] = [{ id: "terrain", name: "Terrain" }, { id: "streets", name: "Roads and villages" }, { id: "satellite", name: "Satellite" }];

export default function MapView({ catchments, valleys, lakes }: { catchments: Catchments; valleys: MapValley[]; lakes: MapLake[] }) {
  const holder = useRef<HTMLDivElement>(null), map = useRef<MapLibre | null>(null);
  const [ready, setReady] = useState(false);
  const [base, setBase] = useState<Base>("terrain");
  const [showLakes, setShowLakes] = useState(true);
  const [problem, setProblem] = useState("");
  const [chosen, setChosen] = useState<{ valley: Valley } | { lake: MapLake } | null>(null);

  useEffect(() => {
    let gone = false;
    const markers: Marker[] = [];
    (async () => {
      const gl = await import("maplibre-gl");
      if (gone || !holder.current) return;
      gl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const [west, south, east, north] = catchments.view;
      const raster = (tiles: string, attribution: string, maxzoom: number) => ({ type: "raster" as const, tiles: [tiles], tileSize: 256, maxzoom, attribution });
      const levels = new Map(valleys.map((v) => [v.id, v.level]));
      const m = new gl.Map({
        container: holder.current,
        bounds: [[west, south], [east, north]],
        maxBounds: [[west - 1.5, south - 1], [east + 1.5, north + 1]],
        maxZoom: 16,
        attributionControl: { compact: true },
        cooperativeGestures: true,
        style: {
          version: 8,
          sources: {
            terrain: { type: "image", url: "/relief.webp", coordinates: [[west, north], [east, north], [east, south], [west, south]] },
            streets: raster("https://tile.openstreetmap.org/{z}/{x}/{y}.png", "© OpenStreetMap contributors", 19),
            satellite: raster("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "Imagery © Esri, Maxar, Earthstar Geographics", 17),
            valleys: {
              type: "geojson", attribution: "Terrain: Copernicus DEM",
              data: { type: "FeatureCollection", features: catchments.features.map((f) => ({ type: "Feature", geometry: f.geometry, properties: { valley: f.id, colour: LEVEL_HEX[levels.get(f.id) ?? "Low"], strength: (levels.get(f.id) ?? "Low") === "Low" ? 0.35 : 0.6 } })) },
            },
            around: { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]], ...catchments.features.map((f) => f.geometry.coordinates[0])] } } },
            lakes: { type: "geojson", data: { type: "FeatureCollection", features: lakes.map((l) => ({ type: "Feature", geometry: { type: "Point", coordinates: [l.lon, l.lat] }, properties: { id: l.id } })) } },
          },
          layers: [
            { id: "back", type: "background", paint: { "background-color": "#dde9e8" } },
            { id: "streets", type: "raster", source: "streets", layout: { visibility: "none" } },
            { id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" } },
            { id: "terrain", type: "raster", source: "terrain", paint: { "raster-fade-duration": 0 } },
            { id: "around", type: "fill", source: "around", paint: { "fill-color": "#f6f8f7", "fill-opacity": 0.5, "fill-antialias": false } },
            { id: "valleys", type: "fill", source: "valleys", paint: { "fill-color": ["get", "colour"], "fill-opacity": ["get", "strength"] } },
            { id: "borders", type: "line", source: "valleys", paint: { "line-color": "#0f4c5c", "line-width": 1.5 } },
            { id: "chosen", type: "line", source: "valleys", filter: ["==", ["get", "valley"], ""], paint: { "line-color": "#10252b", "line-width": 4 } },
            { id: "lakes", type: "circle", source: "lakes", paint: { "circle-radius": 7, "circle-color": "#0a3641", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } },
          ],
        },
      });
      map.current = m;
      m.addControl(new gl.NavigationControl({ showCompass: false }), "top-right");
      m.addControl(new gl.ScaleControl(), "bottom-left");
      m.on("load", () => { if (!gone) setReady(true); });
      m.on("error", ({ error }) => { console.error("[map]", error); setProblem("Part of the map did not load. The terrain view works without a connection to other sites."); });
      m.on("click", ({ point }) => {
        const [lake] = m.queryRenderedFeatures([[point.x - 8, point.y - 8], [point.x + 8, point.y + 8]], { layers: ["lakes"] });
        const [area] = m.queryRenderedFeatures(point, { layers: ["valleys"] });
        setChosen(lake ? { lake: lakes.find((l) => l.id === lake.properties.id)! } : area ? { valley: area.properties.valley } : null);
      });
      for (const layer of ["valleys", "lakes"]) {
        m.on("mouseenter", layer, () => { m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", layer, () => { m.getCanvas().style.cursor = ""; });
      }
      for (const f of catchments.features) {
        const label = document.createElement("span");
        label.textContent = f.id;
        label.className = "pointer-events-none rounded bg-white/90 px-1.5 text-xs font-semibold text-ink sm:text-sm";
        const side = BESIDE[f.id];
        markers.push(new gl.Marker({ element: label, anchor: side?.anchor, offset: side?.offset }).setLngLat(f.properties.centre).addTo(m));
      }
    })().catch((error) => { console.error("[map]", error); setProblem("This browser could not draw the map. The Today page has the same levels as a list."); });
    return () => { gone = true; markers.forEach((k) => k.remove()); map.current?.remove(); map.current = null; };
  }, [catchments, valleys, lakes]);

  const valley = chosen && "valley" in chosen ? chosen.valley : null;
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    BASES.forEach(({ id }) => m.setLayoutProperty(id, "visibility", id === base ? "visible" : "none"));
    m.setLayoutProperty("around", "visibility", base === "terrain" ? "visible" : "none");
    m.setLayoutProperty("lakes", "visibility", showLakes ? "visible" : "none");
    m.setFilter("chosen", ["==", ["get", "valley"], valley ?? ""]);
  }, [ready, base, showLakes, valley]);

  function goTo(id: Valley | "") {
    if (!id) return setChosen(null);
    setChosen({ valley: id });
    const points = catchments.features.find((f) => f.id === id)!.geometry.coordinates[0];
    const lon = points.map((p) => p[0]), lat = points.map((p) => p[1]);
    map.current?.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], { padding: 40, animate: !matchMedia("(prefers-reduced-motion: reduce)").matches });
  }

  const v = valleys.find((x) => x.id === valley), lake = chosen && "lake" in chosen ? chosen.lake : null;
  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <label htmlFor="go" className="label">Go to a valley</label>
          <select id="go" className="field" value={valley ?? ""} onChange={(e) => goTo(e.target.value as Valley | "")}>
            <option value="">All valleys</option>
            {valleys.map((x) => <option key={x.id}>{x.id}</option>)}
          </select>
        </div>
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="font-semibold">Background</legend>
          {BASES.map((b) => (
            <label key={b.id} className="flex min-h-11 cursor-pointer items-center gap-2"><input type="radio" name="base" className="size-4 accent-brand" checked={base === b.id} onChange={() => { setProblem(""); setBase(b.id); }} />{b.name}</label>
          ))}
        </fieldset>
        <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-brand" checked={showLakes} onChange={(e) => setShowLakes(e.target.checked)} />Show lakes</label>
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={holder} data-ready={ready} className="aspect-[5/4] max-h-[70vh] min-h-72 w-full overflow-hidden rounded-xl border border-line bg-milk" role="region" aria-label="Map of Chitral" />
        <div aria-live="polite">
          {problem && <p className="mb-4 text-warning-ink">{problem}</p>}
          {v ? (
            <>
              <h2>{v.id}</h2>
              {v.level ? <p className="mt-3 flex items-center gap-2"><LevelBadge level={v.level} /> today</p> : <p className="mt-3">Today&apos;s level is not available.</p>}
              {v.ahead && <p className="mt-2">{v.ahead}</p>}
              <dl className="mt-4 space-y-2">
                {v.rainToday !== null && <div className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-soft">Rain today</dt><dd className="font-semibold">{v.rainToday} mm</dd></div>}
                {v.rainAhead !== null && <div className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-soft">Rain in the days ahead</dt><dd className="font-semibold">{v.rainAhead} mm</dd></div>}
                <div className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-soft">Floods on record</dt><dd className="font-semibold">{v.floods}</dd></div>
                {v.lastFlood && <div className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-soft">Latest flood</dt><dd className="text-right font-semibold">{v.lastFlood}</dd></div>}
                <div className="flex justify-between gap-4 border-b border-line pb-2"><dt className="text-soft">Lakes measured</dt><dd className="font-semibold">{v.lakes}</dd></div>
              </dl>
              <p className="mt-4"><Link href={`/valley/${v.id.toLowerCase()}`} className="link">Open {v.id}</Link></p>
            </>
          ) : lake ? (
            <>
              <h2>Lake above {lake.valley}</h2>
              <p className="mt-3">{lake.hectares} hectares at its latest measurement, at {lake.elevation.toLocaleString("en-GB")} m.</p>
              <p className="mt-4"><Link href="/glaciers" className="link">See how it has changed</Link></p>
            </>
          ) : (
            <>
              <h2>Choose a valley or a lake</h2>
              <p className="mt-3">Each coloured area is the land whose rain and meltwater runs into one valley. Dots are high lakes measured by satellite.</p>
              <ul className="mt-5 space-y-2">{(["Low", "Watch", "Warning", "Danger"] as const).map((l) => <li key={l}><LevelBadge level={l} /></li>)}</ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
