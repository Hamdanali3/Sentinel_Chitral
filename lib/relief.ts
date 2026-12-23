import "server-only";
import { getCatchments } from "./data";
import type { Valley } from "./valleys";

/** Places geographic points on public/relief.webp, which backend/pipeline/terrain.py draws in Web Mercator. */
export const RELIEF_WIDTH = 1400;
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

export type Shape = { id: Valley; path: string; label: [number, number]; box: [number, number, number, number] };

export async function getRelief() {
  const { view: [west, south, east, north], features } = await getCatchments();
  const scale = RELIEF_WIDTH / (((east - west) * Math.PI) / 180);
  const height = Math.round((merc(north) - merc(south)) * scale);
  const place = (lon: number, lat: number): [number, number] => [
    Math.round((((lon - west) * Math.PI) / 180) * scale),
    Math.round((merc(north) - merc(lat)) * scale),
  ];
  const shapes: Shape[] = features.map((f) => {
    const points = f.geometry.coordinates[0].map(([lon, lat]) => place(lon, lat)).filter(([x, y], i, all) => !i || x !== all[i - 1][0] || y !== all[i - 1][1]);
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return {
      id: f.id,
      path: `M${points.map((p) => p.join(" ")).join("L")}Z`,
      label: place(...f.properties.centre),
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  });
  return { width: RELIEF_WIDTH, height, shapes, place };
}
