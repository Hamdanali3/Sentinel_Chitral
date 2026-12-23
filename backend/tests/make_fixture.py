"""Writes tests/engine-fixture.json: Python's answers for real days, which tests/engine.test.ts must reproduce."""
import json

import numpy as np
import pandas as pd

from backend.pipeline import features
from backend.pipeline.config import DATA, ROOT, VALLEYS
from backend.pipeline.train import load

DAYS = ["2000-02-29", "2010-07-28", "2015-07-16", "2016-12-31", "2020-02-29", "2022-08-19", "2024-07-31", "2025-07-08", "2026-08-03", "2026-12-15"]


def predict(site: str) -> pd.Series:
    model = json.load(open(DATA / "model.json"))
    f = features.compute(load(site), model["normals"][site])
    z = model["intercept"] + ((f - model["mean"]) / model["scale"] * model["coef"]).sum(axis=1, skipna=False)
    return 1 / (1 + np.exp(-z))


if __name__ == "__main__":
    out = [{"valley": v, "date": d, "chance": float(p[d])} for v in VALLEYS for p in [predict(v)] for d in DAYS]
    json.dump(out, open(ROOT / "tests" / "engine-fixture.json", "w"), indent=0)
    print(len(out), "predictions")
