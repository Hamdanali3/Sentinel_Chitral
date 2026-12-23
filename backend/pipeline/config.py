"""Shared settings: where the data lives and which point of the weather grid stands for each valley."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
WEATHER = DATA / "weather"

# (longitude, latitude) near the centre of each catchment. The first eight are shown on the site; the other six
# only add documented floods, so the model has more real examples to learn from.
SITES = {
    "Bumburet": (71.62, 35.70), "Rumbur": (71.62, 35.83), "Birir": (71.68, 35.62), "Reshun": (72.193, 36.127),
    "Mastuj": (72.388, 35.995), "Yarkhun": (73.08, 36.654), "Torkhow": (72.303, 36.527), "Golain": (72.128, 35.946),
    "Booni": (72.279, 36.204), "ShishiKoh": (71.982, 35.691), "Lotkoh": (71.59, 36.116),
    "ChitralGol": (71.70, 35.895), "Drosh": (71.80, 35.45), "BindoGol": (71.92, 36.16),
}
VALLEYS = list(SITES)[:8]
RAIN_ABOVE_C = 1.0  # precipitation counts as rain above this temperature at catchment height, as snow below it
UTC_OFFSET_HOURS = 5  # Pakistan Standard Time, no daylight saving

BUCKET = "openmeteo/data"  # Open-Meteo's public archive on AWS, no key needed
ERA5 = {  # variable: (dataset, grid step in degrees)
    "temperature_2m": ("copernicus_era5_land", 0.1),
    "precipitation": ("copernicus_era5", 0.25),
}


def cell(lon: float, lat: float, step: float) -> tuple[int, int]:
    return round((lat + 90) / step), round((lon + 180) / step)
