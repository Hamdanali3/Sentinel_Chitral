// MapLibre's worker imports a second file by relative path, so both are served from public/maplibre.
import { cp, mkdir } from "node:fs/promises";

const from = new URL("../node_modules/maplibre-gl/dist/", import.meta.url), to = new URL("../public/maplibre/", import.meta.url);
await mkdir(to, { recursive: true });
await Promise.all(["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"].map((name) => cp(new URL(name, from), new URL(name, to))));
