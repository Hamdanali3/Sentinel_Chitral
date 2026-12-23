"""Catchments of every valley, traced from the Copernicus 90 m elevation model, and the relief picture for the maps.

Writes data/catchments.json and public/relief.webp, plus catch.npz in the working folder for fetch_lakes.py.
Needs rasterio, numba, shapely, matplotlib and pillow, and dem90.tif (71-74E, 35-37N) in the working folder.

    python -m backend.pipeline.terrain <folder with dem90.tif>
"""
import heapq
import json
import sys

import numpy as np
import rasterio
from numba import njit
from PIL import Image
from rasterio.features import shapes
from rasterio.warp import Resampling, reproject, transform_bounds
from scipy.ndimage import gaussian_filter, maximum_filter
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

from .config import DATA, ROOT, VALLEYS

# river mouth of each valley: approximate (longitude, latitude), search radius in km, plausible catchment area in km2
MOUTHS = {
    "Bumburet": (71.7267, 35.7383, 0.25, 150, 200), "Rumbur": (71.7267, 35.74, 0.25, 260, 300),
    "Birir": (71.75, 35.67, 1.2, 80, 115), "Golain": (71.985, 35.935, 3, 350, 700),
    "Reshun": (72.10, 36.155, 2.5, 20, 250), "Torkhow": (72.17, 36.24, 5, 1500, 4000),
    "Yarkhun": (72.545, 36.30, 3, 2500, 5000), "Mastuj": (72.51, 36.275, 4, 1000, 2400),
}
VIEW = (71.15, 35.3, 73.9, 36.95)  # west, south, east, north of the relief picture
PICTURE_WIDTH = 1400


@njit
def drain(z):
    """Priority flood: every cell drains to the neighbour it was reached from, so hollows cannot trap the flow."""
    h, w = z.shape
    done, parent, order = np.zeros(h * w, np.uint8), np.full(h * w, -1, np.int64), np.empty(h * w, np.int64)
    n, heap = 0, [(0.0, np.int64(-1))]
    heap.pop()
    for i in range(h):
        for j in range(w):
            if i in (0, h - 1) or j in (0, w - 1):
                heapq.heappush(heap, (z[i, j], np.int64(i * w + j)))
                done[i * w + j] = 1
    while heap:
        e, k = heapq.heappop(heap)
        order[n] = k
        n += 1
        for a in range(-1, 2):
            for b in range(-1, 2):
                x, y = k // w + a, k % w + b
                if x < 0 or y < 0 or x >= h or y >= w or done[x * w + y]:
                    continue
                q = np.int64(x * w + y)
                done[q], parent[q] = 1, k
                heapq.heappush(heap, (max(z[x, y], e + 1e-6), q))
    return parent, order


@njit
def flow(parent, order, area):
    total = area.copy()
    for n in range(len(order) - 1, -1, -1):
        if parent[order[n]] >= 0:
            total[parent[order[n]]] += total[order[n]]
    return total


@njit
def upstream(parent, order, outlet):
    inside = np.zeros(len(parent), np.uint8)
    inside[outlet] = 1
    for k in order:
        if parent[k] >= 0 and inside[parent[k]]:
            inside[k] = 1
    return inside


def relief(z, rivers, t) -> None:
    west, south, east, north = transform_bounds("EPSG:4326", "EPSG:3857", *VIEW)
    height = round(PICTURE_WIDTH * (north - south) / (east - west))
    target = rasterio.transform.from_bounds(west, south, east, north, PICTURE_WIDTH, height)

    def project(a, how):
        out = np.zeros((height, PICTURE_WIDTH), "f4")
        reproject(a.astype("f4"), out, src_transform=t, src_crs="EPSG:4326", dst_transform=target, dst_crs="EPSG:3857", resampling=how)
        return out

    e = project(z, Resampling.average)
    gy, gx = np.gradient(gaussian_filter(e, 0.7), (north - south) / height * 0.81)
    slope, aspect = np.arctan(1.5 * np.hypot(gx, gy)), np.arctan2(-gx, gy)
    light = lambda deg: np.clip(np.sin(np.radians(42)) * np.cos(slope) + np.cos(np.radians(42)) * np.sin(slope) * np.cos(np.radians(deg) - aspect), 0, 1)
    shade = 0.7 * light(315) + 0.3 * light(20)
    # valley floor to summit: brand teal, silt green, bare rock, ice
    stops = [1000, 2000, 3200, 4300, 5000, 7600]
    tint = np.array([[23, 82, 94], [74, 122, 122], [142, 166, 158], [196, 205, 198], [238, 244, 243], [255, 255, 255]], "f4")
    rgb = np.stack([np.interp(e, stops, tint[:, c]) for c in range(3)], -1) * (0.45 + 0.75 * shade)[..., None]
    river = np.clip(project(rivers, Resampling.max), 0, 1)[..., None] * 0.85
    rgb = rgb * (1 - river) + np.array([34, 104, 138]) * river
    Image.fromarray(np.clip(rgb, 0, 255).astype("uint8")).save(ROOT / "public" / "relief.webp", quality=62, method=6)


def main(folder: str) -> None:
    with rasterio.open(f"{folder}/dem90.tif") as src:
        z, t = src.read(1).astype("f8"), src.transform
    h, w = z.shape
    parent, order = drain(z)
    lat = t.f + t.e * (np.arange(h) + 0.5)
    area = flow(parent, order, np.repeat(111.32 * abs(t.e) * 111.32 * np.cos(np.radians(lat)) * t.a, w)).reshape(h, w)
    gy, gx = np.gradient(z, 92.6, 75.0)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    features, masks = [], {}
    for name, (lon, la, radius, low, high) in MOUTHS.items():
        i, j, r = int((la - t.f) / t.e), int((lon - t.c) / t.a), int(radius / 0.0925)
        near = area[i - r:i + r + 1, j - r:j + r + 1]
        a, b = np.unravel_index(np.where((near >= low) & (near <= high), near, 0).argmax(), near.shape)
        i, j = i - r + a, j - r + b
        m = masks[name] = upstream(parent, order, i * w + j).reshape(h, w).astype(bool)
        ii, jj = np.nonzero(m)
        outline = unary_union([shape(p) for p, _ in shapes(m.astype("uint8"), mask=m, transform=t)]).simplify(0.0012)
        if outline.geom_type != "Polygon":
            outline = max(outline.geoms, key=lambda g: g.area)
        features.append({"type": "Feature", "id": name, "properties": {
            "id": name, "areaKm2": round(float(area[i, j])), "meanElevation": round(float(z[m].mean())),
            "maxElevation": round(float(z[m].max())), "mouthElevation": round(float(z[i, j])),
            "above4000Pct": round(100 * float((z[m] > 4000).mean())), "meanSlope": round(float(slope[m].mean())),
            "mouth": [round(float(t.c + (j + 0.5) * t.a), 4), round(float(t.f + (i + 0.5) * t.e), 4)],
            "centre": [round(float(t.c + (jj.mean() + 0.5) * t.a), 3), round(float(t.f + (ii.mean() + 0.5) * t.e), 3)],
        }, "geometry": {"type": "Polygon", "coordinates": [[[round(x, 4), round(y, 4)] for x, y in outline.exterior.coords]]}})
        print(name, features[-1]["properties"])
    features.sort(key=lambda f: VALLEYS.index(f["id"]))
    np.savez_compressed(f"{folder}/catch.npz", **masks)
    json.dump({"type": "FeatureCollection", "view": VIEW, "features": features}, open(DATA / "catchments.json", "w"), separators=(",", ":"))
    rivers = np.maximum(maximum_filter(area > 1500, 2), (area > 60) * 0.7)
    relief(z, rivers, t)


if __name__ == "__main__":
    main(sys.argv[1])
