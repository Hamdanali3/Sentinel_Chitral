"""Download real daily weather for every site since 2000 (ERA5 / ERA5-Land reanalysis).

First run downloads everything (about 3 minutes). Later runs refresh only the last 100 days, because ERA5 is
published five days behind and its first version is replaced by a final one within three months.

    python -m backend.pipeline.fetch_weather [--full]
"""
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import fsspec
import numpy as np
import omfiles
import pandas as pd

from .config import BUCKET, ERA5, RAIN_ABOVE_C, SITES, UTC_OFFSET_HOURS, WEATHER, cell

CHUNK_HOURS = 504
START = pd.Timestamp("2000-01-01")
_local = threading.local()


def _fs():
    if not hasattr(_local, "fs"):
        _local.fs = fsspec.filesystem("s3", anon=True, skip_instance_cache=True)
    return _local.fs


def read_sites(path: str, step: float) -> np.ndarray:
    """Read one file's time series at every site, retrying because the archive drops a connection now and then."""
    for attempt in range(4):
        try:
            reader = omfiles.OmFileReader.from_fsspec(_fs(), path)
            rows = []
            for lon, lat in SITES.values():
                y, x = cell(lon, lat, step)
                row = y * round(360 / step) + x  # older files keep the grid as one long row
                where = (slice(y, y + 1), slice(x, x + 1)) if len(reader.shape) == 3 else (slice(row, row + 1),)
                rows.append(reader.read_array((*where, slice(0, reader.shape[-1]))).reshape(-1))
            reader.close()
            return np.array(rows, "f4")
        except Exception:
            if attempt == 3:
                raise
            time.sleep(1 + attempt)
    raise RuntimeError(path)


def list_files(since: pd.Timestamp):
    fs = fsspec.filesystem("s3", anon=True, skip_instance_cache=True)
    for var, (dataset, step) in ERA5.items():
        names = [k.split("/")[-1] for k in fs.ls(f"{BUCKET}/{dataset}/{var}", detail=False)]
        years = [int(n[5:9]) for n in names if n.startswith("year_")]
        for year in years:
            if year >= START.year and pd.Timestamp(f"{year}-12-31 23:00") >= since:
                yield var, step, f"{BUCKET}/{dataset}/{var}/year_{year}.om", pd.Timestamp(f"{year}-01-01")
        for n in names:
            if n.startswith("chunk_"):
                t = pd.Timestamp(0) + pd.Timedelta(hours=int(n[6:-3]) * CHUNK_HOURS)
                if t + pd.Timedelta(hours=CHUNK_HOURS) > max(since, pd.Timestamp(f"{max(years) + 1}-01-01")):
                    yield var, step, f"{BUCKET}/{dataset}/{var}/{n}", t


def to_daily(hourly: pd.DataFrame, per_day: int = 24) -> pd.DataFrame:
    """UTC values to Pakistan calendar days. A day is kept only when all its values are present."""
    h = hourly.copy()
    h.index = h.index + pd.Timedelta(hours=UTC_OFFSET_HOURS)
    wet = h["precipitation"].clip(lower=0)
    h["rain"] = wet.where(h["temperature_2m"] > RAIN_ABOVE_C, 0).where(wet.notna())
    h["snow"] = wet - h["rain"]
    g = h.resample("D")
    out = pd.DataFrame({
        "rain_mm": g["rain"].sum(), "snow_mm": g["snow"].sum(),
        "temp_mean_c": g["temperature_2m"].mean(), "temp_max_c": g["temperature_2m"].max(),
        "temp_min_c": g["temperature_2m"].min(),
    })
    full = g[["rain", "temperature_2m"]].count().min(axis=1) == per_day
    return out[full].round({"rain_mm": 2, "snow_mm": 2, "temp_mean_c": 2, "temp_max_c": 1, "temp_min_c": 1})


def main(full: bool) -> None:
    WEATHER.mkdir(parents=True, exist_ok=True)
    old = {s: pd.read_csv(WEATHER / f"{s}.csv", index_col="date", parse_dates=True)
           for s in SITES if (WEATHER / f"{s}.csv").exists()}
    full = full or len(old) < len(SITES)
    since = START if full else min(d.index[-1] for d in old.values()) - pd.Timedelta(days=100)
    jobs = list(list_files(since))
    print(f"{len(jobs)} files since {since.date()}", flush=True)
    with ThreadPoolExecutor(24) as pool:
        arrays = list(pool.map(lambda j: read_sites(j[2], j[1]), jobs))
    hours = pd.date_range(START, periods=int((pd.Timestamp.now() + pd.Timedelta(days=40) - START).total_seconds() // 3600), freq="h")
    data = {v: np.full((len(SITES), len(hours)), np.nan, "f4") for v in ERA5}
    for (var, _, _, t), a in zip(jobs, arrays):
        o = int((t - START).total_seconds() // 3600)
        lo, hi = max(0, -o), min(a.shape[1], len(hours) - o)
        part, target = a[:, lo:hi], data[var][:, o + lo:o + hi]
        target[~np.isnan(part)] = part[~np.isnan(part)]
    for i, site in enumerate(SITES):
        daily = to_daily(pd.DataFrame({v: data[v][i] for v in ERA5}, index=hours))
        if not full:
            daily = daily[daily.index > since + pd.Timedelta(days=1)]
            daily = pd.concat([old[site][old[site].index < daily.index[0]], daily])
        gaps = pd.date_range(daily.index[0], daily.index[-1]).difference(daily.index)
        if len(gaps):
            raise SystemExit(f"{site}: {len(gaps)} missing days, first {gaps[0].date()}")
        daily.to_csv(WEATHER / f"{site}.csv", index_label="date", date_format="%Y-%m-%d")
    print(f"{len(SITES)} sites, {daily.index[0].date()} to {daily.index[-1].date()}, {len(daily)} days each, no gaps")


if __name__ == "__main__":
    main("--full" in sys.argv)
