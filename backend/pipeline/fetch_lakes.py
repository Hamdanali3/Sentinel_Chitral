"""High-altitude lakes in the eight valleys and their late-summer area each year since 2017, measured from Sentinel-2.

Lakes come from the JRC Global Surface Water record (Landsat, 1984-2021); each year's area is the upper value of the
clearest August-September Sentinel-2 images, counting pixels where NDWI = (green - near infrared) / (sum) > 0.05.
Needs rasterio, shapely, scikit-image, mgrs and the terrain files written by terrain.py.

    python -m backend.pipeline.fetch_lakes <folder with jrc_occurrence.tif, dem90.tif, catch.npz>
"""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import lru_cache

os.environ.update(AWS_NO_SIGN_REQUEST="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="1", VSI_CACHE="TRUE")

import fsspec
import mgrs
import numpy as np
import rasterio
from rasterio.features import geometry_mask, shapes
from rasterio.warp import transform_geom
from rasterio.windows import from_bounds
from shapely.geometry import shape
from skimage.measure import label, regionprops

from .config import DATA, VALLEYS

ROOT = "sentinel-cogs/sentinel-s2-l2a-cogs"
YEARS = range(2017, date.today().year + (date.today().month > 9))
MIN_AREA, MIN_ELEVATION, MIN_OCCURRENCE, MIN_SOLIDITY = 0.03, 3500, 60, 0.4  # the last two drop river braids
SCENES_PER_YEAR = 6
# Sun glint, silt and floating ice hide water but nothing invents it, so take a high value rather than the middle one.
YEAR_PERCENTILE = 80
# The water map mistakes some permanent mountain shadows for lakes; Sentinel-2 then finds little or no water there.
MIN_CONFIRMED, MIN_YEARS = 0.5, 8
CLOUD_CLASSES = [0, 1, 3, 8, 9, 10, 11]  # no data, saturated, cloud shadow, cloud, cirrus, snow


def find_lakes(folder: str) -> list[dict]:
    with rasterio.open(f"{folder}/jrc_occurrence.tif") as src:
        water, t = src.read(1), src.transform
    with rasterio.open(f"{folder}/dem90.tif") as src:
        height, ht = src.read(1), src.transform
    catch = np.load(f"{folder}/catch.npz")
    masks = {v: catch[v] for v in VALLEYS}
    parts = label((water >= 10) & (water <= 100), connectivity=2)
    lakes = []
    for r in regionprops(parts, intensity_image=water):
        lat = t.f + (r.centroid[0] + 0.5) * t.e
        lon = t.c + (r.centroid[1] + 0.5) * t.a
        area = r.area * (111.32 * abs(t.e)) * (111.32 * np.cos(np.radians(lat)) * t.a)
        i, j = int((lat - ht.f) / ht.e), int((lon - ht.c) / ht.a)
        if area < MIN_AREA or height[i, j] < MIN_ELEVATION or r.intensity_mean < MIN_OCCURRENCE or r.solidity < MIN_SOLIDITY:
            continue
        valley = next((v for v in VALLEYS if masks[v][i, j]), None)
        if valley:
            a, b, _, _ = r.bbox
            outline = next(shape(g) for g, v in shapes(r.image.astype("uint8"), transform=t * t.translation(b, a), connectivity=8) if v)
            lakes.append({"valley": valley, "lon": round(float(lon), 4), "lat": round(float(lat), 4),
                          "elevation": round(float(height[i, j])), "extent": float(area), "outline": outline})
    return lakes


def scenes(tile: str) -> dict[int, list[str]]:
    """The clearest late-summer images of one tile for each year."""
    fs = fsspec.filesystem("s3", anon=True, skip_instance_cache=True)
    out = {}
    for year in YEARS:
        found = []
        for month in (8, 9):
            prefix = f"{ROOT}/{tile[:2]}/{tile[2]}/{tile[3:]}/{year}/{month}"
            try:
                names = fs.ls(prefix, detail=False)
            except FileNotFoundError:
                continue
            metas = fs.cat([f"{n}/{n.split('/')[-1]}.json" for n in names], on_error="omit")
            found += [(json.loads(m)["properties"]["eo:cloud_cover"], k.rsplit("/", 1)[0]) for k, m in metas.items()]
        out[year] = [k for _, k in sorted(found)[:SCENES_PER_YEAR]]
    return out


@lru_cache(maxsize=4096)
def epsg(scene: str) -> str:
    with rasterio.open(f"/vsis3/{scene}/SCL.tif") as src:
        return src.crs.to_string()


def area_in(lake: dict, scene: str) -> float | None:
    try:
        crs = epsg(scene)
        g = shape(transform_geom("EPSG:4326", crs, lake["outline"].__geo_interface__)).buffer(60)
        bands = {}
        for band in ("SCL", "B03", "B08"):
            with rasterio.open(f"/vsis3/{scene}/{band}.tif") as src:
                w = from_bounds(*g.bounds, src.transform).round_offsets().round_lengths()
                bands[band] = src.read(1, window=w, boundless=False)
                if band == "SCL":
                    inside = geometry_mask([g], bands[band].shape, src.window_transform(w), invert=True)
                    if not inside.any() or np.isin(bands[band][inside], CLOUD_CLASSES).mean() > 0.1:
                        return None
                elif band == "B08":
                    inside = geometry_mask([g], bands[band].shape, src.window_transform(w), invert=True)
        green, nir = bands["B03"].astype("f4"), bands["B08"].astype("f4")
        ndwi = (green - nir) / np.maximum(green + nir, 1)
        return float(((ndwi > 0.05) & inside).sum() * 100 / 1e6)  # 10 m pixels to square kilometres
    except (rasterio.errors.RasterioIOError, ValueError):
        return None


def main(folder: str) -> None:
    lakes = find_lakes(folder)
    grid = mgrs.MGRS()
    for lake in lakes:
        lake["tile"] = grid.toMGRS(lake["lat"], lake["lon"], MGRSPrecision=0)
    tiles = sorted({x["tile"] for x in lakes})
    print(len(lakes), "lakes on tiles", tiles, flush=True)
    with ThreadPoolExecutor(6) as pool:
        images = dict(zip(tiles, pool.map(scenes, tiles)))
    print("images chosen", sum(len(v) for t in images.values() for v in t.values()), flush=True)
    jobs = [(i, y, s) for i, x in enumerate(lakes) for y, ss in images[x["tile"]].items() for s in ss]
    with ThreadPoolExecutor(32) as pool:
        areas = list(pool.map(lambda j: area_in(lakes[j[0]], j[2]), jobs))
    out = []
    for i, x in enumerate(lakes):
        yearly = {}
        for (k, y, _), a in zip(jobs, areas):
            if k == i and a is not None:
                yearly.setdefault(y, []).append(a)
        by_year = {y: float(np.percentile(a, YEAR_PERCENTILE)) for y, a in sorted(yearly.items())}
        if len(by_year) < MIN_YEARS or max(by_year.values()) < MIN_CONFIRMED * x["extent"]:
            print("dropped, not confirmed as a lake:", x["valley"], x["lat"], x["lon"], by_year)
            continue
        outline = x["outline"].simplify(0.0002)
        out.append({"id": f"{x['valley']}-{sum(o['valley'] == x['valley'] for o in out) + 1}",
                    **{k: x[k] for k in ("valley", "lon", "lat", "elevation")},
                    "areaKm2": {str(y): round(a, 4) for y, a in by_year.items()},
                    "images": {str(y): len(a) for y, a in sorted(yearly.items())},
                    "outline": [[round(p[0], 4), round(p[1], 4)] for p in outline.exterior.coords]})
    json.dump({"years": [YEARS[0], YEARS[-1]], "lakes": out}, open(DATA / "lakes.json", "w"), separators=(",", ":"))
    print(len(out), "lakes written;", sum(len(o["areaKm2"]) for o in out), "lake-years measured")


if __name__ == "__main__":
    main(sys.argv[1])
