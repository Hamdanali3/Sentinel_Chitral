"""Current weather and the two-week forecast (ECMWF IFS), written to data/live.json.

The forecast model's grid sits at different heights from the reanalysis the flood model learned from, so its values
are first brought onto the same footing: a temperature shift and a rain ratio per site and month, measured on the
days both archives cover. The website applies the same corrections to the readings it fetches itself.

    python -m backend.pipeline.fetch_live [--recalibrate]
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

import fsspec
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

from .config import BUCKET, DATA, SITES, VALLEYS, WEATHER
from . import features
from .fetch_weather import read_sites, to_daily
from .train import label, level_table

STEP, HOURS_PER_VALUE = 0.25, 3
VARS = ["temperature_2m", "precipitation"]
KEEP_DAYS = 65  # 30 days of history before the first of the 20 past days shown, plus the forecast


def download(everything: bool) -> tuple[dict[str, pd.DataFrame], pd.Timestamp]:
    fs = fsspec.filesystem("s3", anon=True, skip_instance_cache=True)
    base = f"{BUCKET}/ecmwf_ifs025"
    meta = json.loads(fs.cat(f"{base}/static/meta.json"))
    size = meta["chunk_time_length"]
    jobs = [(v, k) for v in VARS for k in fs.ls(f"{base}/{v}", detail=False) if "chunk_" in k]
    if not everything:  # five files cover the last seven weeks and the whole forecast
        newest = max(int(k.split("chunk_")[1][:-3]) for _, k in jobs)
        jobs = [j for j in jobs if int(j[1].split("chunk_")[1][:-3]) > newest - 5]
    with ThreadPoolExecutor(24) as pool:
        arrays = list(pool.map(lambda j: read_sites(j[1], STEP), jobs))
    parts: dict[str, dict[str, list]] = {s: {v: [] for v in VARS} for s in SITES}
    for (v, k), a in zip(jobs, arrays):
        first = pd.Timestamp(0) + pd.Timedelta(hours=int(k.split("chunk_")[1][:-3]) * size * HOURS_PER_VALUE)
        times = pd.date_range(first, periods=a.shape[1], freq=f"{HOURS_PER_VALUE}h")
        for i, s in enumerate(SITES):
            parts[s][v].append(pd.Series(a[i], times))
    end = pd.Timestamp(meta["data_end_time"], unit="s")
    run = pd.Timestamp(meta["last_run_initialisation_time"], unit="s")
    return {s: pd.DataFrame({v: pd.concat(p).sort_index() for v, p in parts[s].items()}).loc[:end] for s in SITES}, run


def corrections(forecast: pd.DataFrame, reference: pd.DataFrame) -> dict:
    """Per month: degrees to add to temperature and a factor for precipitation. Neighbouring months are pooled."""
    f = to_daily(forecast, 24 // HOURS_PER_VALUE)
    both = f.join(reference, rsuffix="_ref", how="inner").dropna()
    out = {"temp_add": [], "rain_factor": []}
    for m in range(1, 13):
        near = both[both.index.month.isin([(m - 2) % 12 + 1, m, m % 12 + 1])]
        out["temp_add"].append(round(float((near["temp_mean_c_ref"] - near["temp_mean_c"]).mean()), 2))
        wet_ref, wet = ((near["rain_mm" + x] + near["snow_mm" + x]).sum() for x in ("_ref", ""))
        out["rain_factor"].append(round(float(np.clip(wet_ref / wet, 0.33, 3)), 3))
    return out


def correct(forecast: pd.DataFrame, c: dict) -> pd.DataFrame:
    """Temperature first, because it then decides how much of the precipitation fell as rain."""
    m = forecast.index.month - 1
    return to_daily(pd.DataFrame({
        "temperature_2m": forecast["temperature_2m"] + np.array(c["temp_add"])[m],
        "precipitation": forecast["precipitation"] * np.array(c["rain_factor"])[m],
    }, index=forecast.index), 24 // HOURS_PER_VALUE)


def score_rows(site: str, daily: pd.DataFrame) -> pd.DataFrame:
    """The flood chance for past days, worked out from forecast weather instead of reanalysis."""
    model = json.load(open(DATA / "model.json"))
    events = pd.read_csv(DATA / "events.csv")
    floods = pd.DatetimeIndex(events.loc[(events["site"] == site) & (events["used_for_model"] == 1), "date"])
    f = features.compute(daily, model["normals"][site]).dropna()
    y, skip = label(f.index, floods, site)
    z = model["intercept"] + ((f - model["mean"]) / model["scale"] * model["coef"]).sum(axis=1)
    return pd.DataFrame({"y": y, "p": 1 / (1 + np.exp(-z))})[~skip]


def check(fixed: dict[str, pd.DataFrame], until: pd.Timestamp) -> None:
    """How well the model does when it runs on forecast weather, as the live site does."""
    past = pd.concat([score_rows(s, d) for s, d in fixed.items()])
    past = past[past.index <= until]
    y, p = past["y"].to_numpy(), past["p"].to_numpy()
    thresholds = json.load(open(DATA / "model.json"))["thresholds"]
    result = {"from": str(past.index.min().date()), "to": str(past.index.max().date()), "floods": int(y.sum()),
              "auc": round(roc_auc_score(y, p), 3), "levels": level_table(y, p, past.index, thresholds)}
    json.dump(result, open(DATA / "live-check.json", "w"), indent=1)
    print(json.dumps(result))


def main(recalibrate: bool) -> None:
    path = DATA / "live-corrections.json"
    recalibrate = recalibrate or not path.exists()
    raw, run = download(recalibrate)
    era5 = {s: pd.read_csv(WEATHER / f"{s}.csv", index_col="date", parse_dates=True) for s in SITES}
    if recalibrate:
        json.dump({s: corrections(raw[s], era5[s]) for s in SITES}, open(path, "w"), separators=(",", ":"))
    fixes = json.load(open(path))
    fixed = {s: correct(raw[s], fixes[s]) for s in SITES}
    observed = era5["Reshun"].index[-1]
    if recalibrate:
        check(fixed, observed)
    live = {}
    cols = ["rain_mm", "temp_mean_c", "temp_max_c", "temp_min_c"]
    for s in VALLEYS:
        joined = pd.concat([era5[s][cols], fixed[s].loc[fixed[s].index > observed, cols]]).iloc[-KEEP_DAYS:].round(2)
        if len(pd.date_range(joined.index[0], joined.index[-1])) != len(joined):
            raise SystemExit(f"{s}: the forecast does not follow on from the observed weather")
        live[s] = {"dates": [str(d.date()) for d in joined.index], **{c: joined[c].tolist() for c in cols}}
    json.dump({"forecastRun": run.strftime("%Y-%m-%dT%H:%MZ"), "observedUntil": str(observed.date()), "valleys": live},
              open(DATA / "live.json", "w"), separators=(",", ":"))
    v = live["Reshun"]["dates"]
    print(f"forecast run {run}, weather {v[0]} to {v[-1]}, observed until {observed.date()}")


if __name__ == "__main__":
    main("--recalibrate" in sys.argv)
