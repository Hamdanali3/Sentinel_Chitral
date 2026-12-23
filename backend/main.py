"""The flood model as a web service, for programs that want predictions for their own weather data.

The website does not need this service: it runs the same model itself (lib/engine.ts). Start it from the project's
top folder:

    uvicorn backend.main:app --port 8000
"""
import json
from datetime import date
from typing import Literal

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from backend.pipeline import features
from backend.pipeline.config import DATA, VALLEYS

MODEL = json.loads((DATA / "model.json").read_text())
LEVELS = ["Danger", "Warning", "Watch"]
Level = Literal["Low", "Watch", "Warning", "Danger"]

app = FastAPI(title="Sentinel Chitral flood model", version="3.0.0")


class Day(BaseModel):
    date: date
    rain_mm: float = Field(ge=0, le=1000)
    temp_mean_c: float = Field(ge=-70, le=60)


class Request(BaseModel):
    valley: str
    days: list[Day] = Field(min_length=features.MIN_HISTORY, max_length=20_000)


class Prediction(BaseModel):
    date: date
    chance: float
    level: Level


def predict(valley: str, daily: pd.DataFrame) -> list[Prediction]:
    inputs = features.compute(daily, MODEL["normals"][valley]).dropna()
    score = MODEL["intercept"] + ((inputs - MODEL["mean"]) / MODEL["scale"] * MODEL["coef"]).sum(axis=1)
    chance = 1 / (1 + np.exp(-score))
    level = lambda c: next((name for name in LEVELS if c >= MODEL["thresholds"][name]), "Low")
    return [Prediction(date=day.date(), chance=float(c), level=level(c)) for day, c in chance.items()]


@app.get("/health")
def health() -> dict:
    return {"ok": True, "trainedOn": MODEL["trainedOn"], "valleys": VALLEYS}


@app.post("/predict")
def post_predict(body: Request) -> list[Prediction]:
    """One result for every day that has 30 days of weather behind it. The same input always gives the same result."""
    valley = next((v for v in VALLEYS if v.lower() == body.valley.lower()), None)
    if valley is None:
        raise HTTPException(404, f"Unknown valley. Use one of: {', '.join(VALLEYS)}.")
    daily = pd.DataFrame([d.model_dump() for d in body.days]).set_index("date").sort_index()
    daily.index = pd.DatetimeIndex(daily.index)
    if daily.index.has_duplicates or len(daily) != (daily.index[-1] - daily.index[0]).days + 1:
        raise HTTPException(422, "The days must follow each other with no gap and no repeats.")
    return predict(valley, daily)
