"""Train on the oldest 80% of days, test once on the newest 20%, and write data/model.json and data/metrics.json.

The split is by date, not at random: neighbouring days and valleys share the same weather, so a random split would
let the model see its own test answers and report a score it could never reach in real use.

    python -m backend.pipeline.train
"""
import json

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from . import features
from .config import DATA, SITES, WEATHER

LABEL_START = "2010-01-01"  # before this, floods were rarely recorded to the day, so "no flood" cannot be trusted
TRAIN_SHARE = 0.8
# The test years were looked at three times. The first look showed too many alerts in the very hot summers of 2025-26,
# so WARM_CAP was added; then rain and snow were split the same way as in the live forecast. Both changes were accepted
# on forward_check, which uses training years only, and neither raised the test score.
FIRST_TEST = {"auc": 0.912, "aucSummer": 0.720, "watchSummerPct": 67.6, "warningSummerPct": 31.2, "dangerSummerPct": 12.5}
ALPHA = 5.0  # chosen with the inputs in features.py by cross-validation on the training years only
FOLDS = [[2010, 2015, 2020], [2011, 2016, 2021], [2012, 2017, 2022], [2013, 2018, 2023], [2014, 2019]]
LEVELS = {"Watch": 0.75, "Warning": 0.50, "Danger": 0.20}  # share of training floods each level must catch
# Floods came "almost continuously" to these valleys (Dawn 1210844); the quiet days in between cannot be told apart.
UNCLEAR = [("Bumburet", "2015-07-13", "2015-08-05"), ("Rumbur", "2015-07-13", "2015-08-05")]


def load(site: str) -> pd.DataFrame:
    return pd.read_csv(WEATHER / f"{site}.csv", index_col="date", parse_dates=True)


def label(index: pd.DatetimeIndex, floods: pd.DatetimeIndex, site: str) -> tuple[np.ndarray, np.ndarray]:
    """Flood days, and days to leave out: within two days of a flood the reported date itself may be off."""
    y = index.isin(floods)
    skip = np.zeros(len(index), bool)
    for f in floods:
        skip |= np.abs((index - f).days) <= 2
    for s, a, b in UNCLEAR:
        if s == site:
            skip |= (index >= a) & (index <= b)
    return y, skip & ~y


def new_model():
    return make_pipeline(StandardScaler(), LogisticRegression(C=1 / ALPHA, max_iter=1000))


def level_table(y, p, dates, thresholds) -> dict:
    """What each alert level would have caught, and what it would have cost in alerts on days with no known flood."""
    summer = pd.DatetimeIndex(dates).month.isin([6, 7, 8]) & ~y
    return {name: {
        "floodsCaught": int((p[y] >= t).sum()), "floods": int(y.sum()),
        "alertDaysPct": round(100 * float((p[~y] >= t).mean()), 1),
        "alertDaysSummerPct": round(100 * float((p[summer] >= t).mean()), 1),
        "timesMoreLikely": round(float(y[p >= t].mean() / y.mean()), 1) if (p >= t).any() else None,
    } for name, t in thresholds.items()}


def auc_range(y, p, dates, n=400) -> list[float]:
    """95% range from resampling whole days, since valleys on the same day are not independent."""
    rng, days = np.random.default_rng(0), pd.factorize(dates)[0]
    order = np.argsort(days, kind="stable")
    groups = np.split(order, np.flatnonzero(np.diff(days[order])) + 1)
    flood_days = [g for g in groups if y[g].any()]
    calm = p[~y]
    calm_sorted = np.sort(calm)
    rank = lambda v: (np.searchsorted(calm_sorted, v) + np.searchsorted(calm_sorted, v, "right")) / 2 / len(calm)
    per_day = [rank(p[g][y[g]]) for g in flood_days]
    draws = [np.concatenate([per_day[i] for i in rng.integers(0, len(per_day), len(per_day))]).mean() for _ in range(n)]
    return [round(float(v), 3) for v in np.percentile(draws, [2.5, 97.5])]


def dataset(weather, usable, normal_until, start, end) -> tuple[pd.DataFrame, dict]:
    """One row per site and day, with 'usual' weather measured only on days before normal_until."""
    normal, frames = {}, []
    for site, daily in weather.items():
        normal[site] = features.normals(daily[daily.index < normal_until])
        f = features.compute(daily, normal[site]).loc[start:]
        f = f[f.index < end]
        floods = pd.DatetimeIndex(usable.loc[usable["site"] == site, "date"])
        floods = floods[floods < end]
        missing = floods.difference(f.index)
        if len(missing):
            raise SystemExit(f"{site}: no weather for flood dates {missing.date}")
        y, skip = label(f.index, floods, site)
        f["y"], f["site"] = y, site
        frames.append(f[~skip])
    return pd.concat(frames), normal


def forward_check(weather, usable, split) -> dict:
    """Training years only: predict each two-year block with a model that has seen nothing but earlier years."""
    rows, season = [], ["season_sin", "season_cos"]
    for a, b in ((2016, 2018), (2018, 2020), (2020, 2022), (2022, 2024)):
        d, _ = dataset(weather, usable, pd.Timestamp(f"{a}-01-01"), LABEL_START, split)
        past, block = d[d.index.year < a], d[(d.index.year >= a) & (d.index.year < b)]
        rows.append(pd.DataFrame({
            "y": block["y"], "season": new_model().fit(past[season], past["y"]).predict_proba(block[season])[:, 1],
            "model": new_model().fit(past[features.NAMES], past["y"]).predict_proba(block[features.NAMES])[:, 1]}))
    r = pd.concat(rows)
    s = r[r.index.month.isin([6, 7, 8])]
    auc = lambda x, c: round(roc_auc_score(x["y"], x[c]), 3)
    return {"from": "2016-01-01", "to": str(r.index.max().date()), "floods": int(r["y"].sum()),
            "auc": auc(r, "model"), "aucSummer": auc(s, "model"),
            "seasonAuc": auc(r, "season"), "seasonAucSummer": auc(s, "season")}


def main() -> None:
    events = pd.read_csv(DATA / "events.csv")
    usable = events[events["used_for_model"] == 1]
    weather = {s: load(s) for s in SITES}
    days = weather["Reshun"].loc[LABEL_START:].index
    split = days[int(TRAIN_SHARE * len(days))]

    d, normal = dataset(weather, usable, split, LABEL_START, days[-1] + pd.Timedelta(days=1))
    train, test = d[d.index < split], d[d.index >= split]
    names = features.NAMES

    # cross-validation inside the training years sets the alert levels; the test years play no part in them
    oof, years = np.zeros(len(train)), train.index.year
    for fold in FOLDS:
        v = years.isin(fold)
        oof[v] = new_model().fit(train.loc[~v, names], train.loc[~v, "y"]).predict_proba(train.loc[v, names])[:, 1]
    ty = train["y"].to_numpy()
    thresholds = {k: float(np.quantile(oof[ty], 1 - share)) for k, share in LEVELS.items()}

    model = new_model().fit(train[names], ty)
    p, y = model.predict_proba(test[names])[:, 1], test["y"].to_numpy()
    summer = test.index.month.isin([6, 7, 8])

    # yardsticks: is the model better than just knowing the season, or just looking at rain?
    season = new_model().fit(train[["season_sin", "season_cos"]], ty)
    ps = season.predict_proba(test[["season_sin", "season_cos"]])[:, 1]
    pr = test["rain_2d"].to_numpy()
    scores = lambda q: {"auc": round(roc_auc_score(y, q), 3), "aucSummer": round(roc_auc_score(y[summer], q[summer]), 3),
                        "averagePrecision": round(average_precision_score(y, q), 4)}

    scaler, lr = model.steps[0][1], model.steps[1][1]
    base = float(ty.mean())
    json.dump({
        "features": names, "mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
        "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0]), "thresholds": thresholds,
        "averageDay": base, "warmCap": features.WARM_CAP, "normals": {s: normal[s] for s in SITES},
        "trainedOn": [str(train.index.min().date()), str(train.index.max().date())],
    }, open(DATA / "model.json", "w"), indent=1)

    rank = pd.DataFrame({"p": p, "y": y, "site": test["site"].to_numpy(), "date": test.index})
    level = lambda q: next((k for k in ("Danger", "Warning", "Watch") if q >= thresholds[k]), "Low")
    bins = pd.cut(p, [0, .0005, .002, .005, .01, 1], labels=["under 0.05%", "0.05-0.2%", "0.2-0.5%", "0.5-1%", "over 1%"])
    reliability = [{"predicted": str(k), "days": int(len(g)), "meanPredictedPct": round(100 * float(g["p"].mean()), 3),
                    "observedPct": round(100 * float(g["y"].mean()), 3)} for k, g in rank.groupby(bins, observed=True)]
    metrics = {
        "split": {"rule": "oldest 80% of days for training, newest 20% for testing", "testStart": str(split.date()),
                  "train": {"from": str(train.index.min().date()), "to": str(train.index.max().date()),
                            "siteDays": len(train), "floods": int(ty.sum())},
                  "test": {"from": str(test.index.min().date()), "to": str(test.index.max().date()),
                           "siteDays": len(test), "floods": int(y.sum())}},
        "crossValidation": {"auc": round(roc_auc_score(ty, oof), 3), "levels": level_table(ty, oof, train.index, thresholds)},
        "forwardCheck": forward_check(weather, usable, split),
        "test": {**scores(p), "aucRange": auc_range(y, p, test.index), "brier": round(brier_score_loss(y, p), 5),
                 "levels": level_table(y, p, test.index, thresholds)},
        "firstVersion": {**FIRST_TEST, "note": "First version on the same test years, before two changes chosen on the training years."},
        "yardsticks": {"season": scores(ps), "rain": scores(pr)},
        "plainAccuracyIfAlwaysNoFlood": round(100 * float((~y).mean()), 2),
        "reliability": reliability,
        "testFloods": [{"date": str(r.date.date()), "site": r.site, "chance": round(r.p, 5), "level": level(r.p)}
                       for r in rank[rank["y"]].sort_values("date").itertuples()],
    }
    json.dump(metrics, open(DATA / "metrics.json", "w"), indent=1)
    print(json.dumps({k: v for k, v in metrics.items() if k != "testFloods"}, indent=1))
    print("coef", dict(zip(names, lr.coef_[0].round(2))), "thresholds", thresholds)
    print(pd.DataFrame(metrics["testFloods"]).to_string())


if __name__ == "__main__":
    main()
