"""The model's inputs, computed only from daily rain and daily mean temperature.

lib/engine.ts repeats exactly this calculation for the website; backend/tests checks that both give the same numbers.
"""
import numpy as np
import pandas as pd

NAMES = ["season_sin", "season_cos", "melt_30d", "rain_2d", "rain_30d", "warm_7d", "warm_and_rain"]
MIN_HISTORY = 30
WARM_CAP = 3.0  # degrees above usual; hotter weeks count as 3, because the training years hold too few to learn from


def normals(daily: pd.DataFrame) -> dict:
    """What is usual at this site, from the training years only."""
    temp = daily["temp_mean_c"].groupby(np.minimum(daily.index.day_of_year, 365)).mean()
    smooth = pd.concat([temp] * 3).rolling(31, center=True).mean().iloc[365:730]
    two = daily["rain_mm"].rolling(2).sum()
    return {
        "temp_by_day": [round(float(v), 2) for v in smooth],
        "rain_2d_heavy_mm": round(float(two[two > 0].quantile(0.95)), 3),
        "rain_30d_mean_mm": round(float(daily["rain_mm"].rolling(30).sum().mean()), 3),
    }


def compute(daily: pd.DataFrame, normal: dict) -> pd.DataFrame:
    """Rows with fewer than 30 days of history before them come out as NaN: the model needs that history."""
    doy = daily.index.day_of_year.to_numpy()
    usual = np.array(normal["temp_by_day"])[np.minimum(doy, 365) - 1]
    temp, rain = daily["temp_mean_c"], daily["rain_mm"]
    warm = (temp - usual).rolling(7).mean().clip(0, WARM_CAP)
    # rolling sums can drift a hair below zero, so clip before the logarithm
    total = lambda s, n: s.rolling(n).sum().clip(lower=0)
    rain2 = np.log1p(5 * total(rain, 2) / normal["rain_2d_heavy_mm"])
    angle = 2 * np.pi * doy / 365.25
    return pd.DataFrame({
        "season_sin": np.sin(angle), "season_cos": np.cos(angle),
        "melt_30d": np.log1p(total(temp.clip(lower=0), 30)),
        "rain_2d": rain2,
        "rain_30d": np.log1p(total(rain, 30) / normal["rain_30d_mean_mm"]),
        "warm_7d": warm, "warm_and_rain": warm * rain2,
    }, index=daily.index)
